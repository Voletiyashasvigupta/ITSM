package com.northstar.gateway.security;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Locale;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusReactiveJwtDecoder;
import org.springframework.security.oauth2.jwt.ReactiveJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.oauth2.server.resource.authentication.ReactiveJwtAuthenticationConverterAdapter;
import org.springframework.security.web.server.SecurityWebFilterChain;

/**
 * Security configuration for the API Gateway using reactive Spring Security and JWT.
 *
 * <p><b>Purpose:</b> Configures OAuth2 Resource Server capabilities, endpoint authorization rules,
 * JWT HMAC-SHA256 signature and audience verification, and role-to-authority mapping for all incoming requests.
 *
 * <p><b>Downstream / Workflow:</b> Intercepts every HTTP request entering the Gateway. Unauthenticated requests to
 * protected routes are rejected immediately (401/403). Valid requests have their authorities populated and flow
 * through to the {@link RequestIdentityFilter} before reaching downstream microservices.
 */
@Configuration
public class JwtSecurityConfiguration {

    /**
     * Defines the reactive security filter chain and endpoint access rules.
     *
     * <p><b>Purpose:</b> Configures route-level authorization (public auth/health routes, manager-admin restricted
     * admin routes, and authenticated-only business API routes) and disables CSRF for stateless REST.
     *
     * <p><b>Downstream / Workflow:</b> Spring WebFlux applies this filter chain to each incoming ServerWebExchange.
     * Authorized exchanges proceed to route matching and downstream forwarding.
     *
     * @param http The ServerHttpSecurity builder.
     * @param jwtAuthenticationConverter Converter turning decoded JWT into Spring Security Authentication.
     * @return Configured SecurityWebFilterChain.
     */
    @Bean
    SecurityWebFilterChain gatewaySecurity(ServerHttpSecurity http,
            Converter<Jwt, AbstractAuthenticationToken> jwtAuthenticationConverter) {
        return http.csrf(ServerHttpSecurity.CsrfSpec::disable)
                .authorizeExchange(exchange -> exchange
                        .pathMatchers(org.springframework.http.HttpMethod.OPTIONS, "/**").permitAll()
                        .pathMatchers("/actuator/health/**", "/api/auth/login", "/api/auth/register").permitAll()
                        .pathMatchers("/api/admin/**", "/api/auth/admin/**", "/api/integration/status")
                        .hasAnyRole("ADMIN", "MANAGER_ADMIN")
                        .pathMatchers("/api/audit/**").hasAnyRole("ADMIN", "MANAGER_ADMIN", "AUDITOR")
                        .pathMatchers("/api/auth/internal/**").denyAll()
                        .pathMatchers(org.springframework.http.HttpMethod.POST, "/api/changes", "/api/changes/**")
                        .hasAnyRole("ADMIN", "MANAGER_ADMIN", "MANAGER", "CHANGE_MANAGER")
                        .anyExchange().authenticated())
                .oauth2ResourceServer(resourceServer -> resourceServer.jwt(jwt -> jwt
                        .jwtAuthenticationConverter(new ReactiveJwtAuthenticationConverterAdapter(jwtAuthenticationConverter))))
                .build();
    }

    /**
     * Builds the reactive JWT decoder configured with HMAC-SHA256 verification, issuer check, and audience check.
     *
     * <p><b>Purpose:</b> Cryptographically verifies JWT signatures issued by the Auth Service and validates token
     * issuer and audience claims.
     *
     * <p><b>Downstream / Workflow:</b> Invoked by the OAuth2 Resource Server authentication filter whenever a Bearer
     * token is supplied in the Authorization header. Produces a validated {@link Jwt} object.
     *
     * @param secret The signing secret key (minimum 32 bytes).
     * @param issuer The required token issuer URI.
     * @param audience The required token audience identifier.
     * @return The configured ReactiveJwtDecoder.
     */
    @Bean
    ReactiveJwtDecoder jwtDecoder(
            @Value("${security.jwt.secret}") String secret,
            @Value("${security.jwt.issuer}") String issuer,
            @Value("${security.jwt.audience}") String audience) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) throw new IllegalStateException("JWT_SIGNING_SECRET must contain at least 32 bytes");
        SecretKey key = new SecretKeySpec(bytes, "HmacSHA256");
        NimbusReactiveJwtDecoder decoder = NimbusReactiveJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        OAuth2TokenValidator<Jwt> audienceValidator = jwt -> jwt.getAudience().contains(audience)
                ? OAuth2TokenValidatorResult.success()
                : OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token", "Required audience is missing", null));
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(issuer), audienceValidator));
        return decoder;
    }

    /**
     * Creates a converter that transforms JWT claims into Spring Security GrantedAuthority instances.
     *
     * <p><b>Purpose:</b> Normalizes application roles from the token's "roles" claim array, mapping variants like
     * MANAGER, ADMIN, and MANAGER_ADMIN to the unified ROLE_MANAGER_ADMIN authority, and standardizing other system roles.
     *
     * <p><b>Downstream / Workflow:</b> Populates the ReactiveSecurityContext with granted authorities used by the
     * gateway's pathMatcher authorization checks.
     *
     * @return Converter turning a Jwt into an AbstractAuthenticationToken.
     */
    @Bean
    Converter<Jwt, AbstractAuthenticationToken> jwtAuthenticationConverter() {
        JwtGrantedAuthoritiesConverter scopeConverter = new JwtGrantedAuthoritiesConverter();
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(jwt -> {
            Collection<GrantedAuthority> authorities = new ArrayList<>(scopeConverter.convert(jwt));
            Object rolesClaim = jwt.getClaims().get("roles");
            if (rolesClaim instanceof Collection<?> roles) {
                for (Object value : roles) {
                    if (!(value instanceof String role)) continue;
                    String normalized = role.trim().toUpperCase(Locale.ROOT);
                    if (normalized.equals("ADMIN") || normalized.equals("ADMINISTRATOR") || normalized.equals("MANAGER_ADMIN")) {
                        authorities.add(new SimpleGrantedAuthority("ROLE_ADMIN"));
                        authorities.add(new SimpleGrantedAuthority("ROLE_MANAGER_ADMIN"));
                        authorities.add(new SimpleGrantedAuthority("ROLE_MANAGER"));
                    } else if (normalized.equals("MANAGER") || normalized.equals("ITSM_MANAGER") || normalized.equals("ASSET_MANAGER") || normalized.equals("CHANGE_MANAGER")) {
                        authorities.add(new SimpleGrantedAuthority("ROLE_MANAGER"));
                        authorities.add(new SimpleGrantedAuthority("ROLE_" + normalized));
                    } else if (normalized.equals("ITSM_ANALYST")) {
                        authorities.add(new SimpleGrantedAuthority("ROLE_ITSM_ANALYST"));
                        authorities.add(new SimpleGrantedAuthority("ROLE_ANALYST"));
                    } else if (normalized.equals("ASSET_TECHNICIAN")) {
                        authorities.add(new SimpleGrantedAuthority("ROLE_ASSET_TECHNICIAN"));
                        authorities.add(new SimpleGrantedAuthority("ROLE_TECHNICIAN"));
                    } else {
                        authorities.add(new SimpleGrantedAuthority("ROLE_" + normalized));
                    }
                }
            }
            return authorities;
        });
        return converter::convert;
    }
}
