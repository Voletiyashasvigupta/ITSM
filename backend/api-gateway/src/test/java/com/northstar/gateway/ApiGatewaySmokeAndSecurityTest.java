package com.northstar.gateway;

import static org.junit.jupiter.api.Assertions.*;

import com.northstar.gateway.security.JwtSecurityConfiguration;
import com.northstar.gateway.security.RequestIdentityFilter;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.core.Ordered;
import org.springframework.core.convert.converter.Converter;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

class ApiGatewaySmokeAndSecurityTest {

    @Test
    void applicationYaml_containsAllExpectedMicroserviceRoutes() {
        YamlPropertiesFactoryBean yaml = new YamlPropertiesFactoryBean();
        yaml.setResources(new ClassPathResource("application.yml"));
        var props = yaml.getObject();
        assertNotNull(props);
        assertEquals("api-gateway", props.getProperty("spring.application.name"));
        assertEquals("lb://AUTH-SERVICE", props.getProperty("spring.cloud.gateway.server.webflux.routes[1].uri"));
        assertEquals("lb://CHANGE-SERVICE", props.getProperty("spring.cloud.gateway.server.webflux.routes[10].uri"));
    }

    @Test
    void jwtAuthenticationConverter_managerAdminAndSpecialistRoles_expandAuthoritiesCorrectly() throws Exception {
        JwtSecurityConfiguration config = new JwtSecurityConfiguration();
        var method = JwtSecurityConfiguration.class.getDeclaredMethod("jwtAuthenticationConverter");
        method.setAccessible(true);
        @SuppressWarnings("unchecked")
        Converter<Jwt, AbstractAuthenticationToken> converter =
                (Converter<Jwt, AbstractAuthenticationToken>) method.invoke(config);

        Jwt jwt = Jwt.withTokenValue("tok")
                .header("alg", "HS256")
                .subject("emp-1")
                .claim("roles", List.of("MANAGER_ADMIN", "ITSM_ANALYST", "ASSET_TECHNICIAN"))
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600))
                .build();

        AbstractAuthenticationToken auth = converter.convert(jwt);
        assertNotNull(auth);
        List<String> authorities = auth.getAuthorities().stream().map(Object::toString).toList();
        assertTrue(authorities.contains("ROLE_MANAGER_ADMIN"));
        assertTrue(authorities.contains("ROLE_ADMIN"));
        assertTrue(authorities.contains("ROLE_MANAGER"));
        assertTrue(authorities.contains("ROLE_ITSM_ANALYST"));
        assertTrue(authorities.contains("ROLE_ANALYST"));
        assertTrue(authorities.contains("ROLE_ASSET_TECHNICIAN"));
    }

    @Test
    void requestIdentityFilter_stripsSpoofedHeadersAndInjectsVerifiedJwtClaims() {
        RequestIdentityFilter filter = new RequestIdentityFilter();
        assertEquals(Ordered.LOWEST_PRECEDENCE, filter.getOrder());

        Jwt jwt = Jwt.withTokenValue("tok")
                .header("alg", "HS256")
                .subject("user-uuid-1")
                .claim("username", "yashasvi")
                .claim("servicenow_sys_id", "sn-sys-001")
                .claim("roles", List.of("MANAGER_ADMIN"))
                .claim("groups", List.of("CAB Approval"))
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600))
                .build();
        JwtAuthenticationToken principal = new JwtAuthenticationToken(jwt);

        MockServerHttpRequest req = MockServerHttpRequest.get("/api/changes")
                .header("X-Authenticated-User", "spoofed-user")
                .header("X-Authenticated-Roles", "SUPER_ROOT")
                .header("X-Correlation-ID", "invalid space header!")
                .build();
        ServerWebExchange exchange = new org.springframework.web.server.ServerWebExchangeDecorator(
                MockServerWebExchange.from(req)) {
            @Override
            @SuppressWarnings("unchecked")
            public <T extends java.security.Principal> Mono<T> getPrincipal() {
                return Mono.just((T) principal);
            }
        };

        final java.util.List<HttpHeaders> capturedCalls = new java.util.ArrayList<>();
        GatewayFilterChain chain = ex -> {
            capturedCalls.add(ex.getRequest().getHeaders());
            return Mono.empty();
        };

        filter.filter(exchange, chain).block();

        assertFalse(capturedCalls.isEmpty());
        HttpHeaders jwtForwarded = capturedCalls.get(0);
        assertEquals("user-uuid-1", jwtForwarded.getFirst("X-Authenticated-User"));
        assertEquals("yashasvi", jwtForwarded.getFirst("X-Authenticated-Username"));
        assertEquals("sn-sys-001", jwtForwarded.getFirst("X-ServiceNow-User-SysId"));
        assertEquals("MANAGER_ADMIN", jwtForwarded.getFirst("X-Authenticated-Roles"));
        assertEquals("CAB Approval", jwtForwarded.getFirst("X-Authenticated-Groups"));
        assertNotNull(jwtForwarded.getFirst("X-Correlation-ID"));
        assertFalse(jwtForwarded.getFirst("X-Correlation-ID").contains(" "));
    }

    @Test
    void requestIdentityFilter_unauthenticatedCaller_stripsSpoofedIdentityHeaders() {
        RequestIdentityFilter filter = new RequestIdentityFilter();
        MockServerHttpRequest req = MockServerHttpRequest.get("/api/catalog")
                .header("X-Authenticated-User", "attacker")
                .header("X-Authenticated-Roles", "MANAGER_ADMIN")
                .header("X-Correlation-ID", "valid-corr-123")
                .build();
        ServerWebExchange exchange = MockServerWebExchange.from(req);

        final HttpHeaders[] forwardedHeaders = new HttpHeaders[1];
        GatewayFilterChain chain = ex -> {
            forwardedHeaders[0] = ex.getRequest().getHeaders();
            return Mono.empty();
        };

        filter.filter(exchange, chain).block();

        assertNotNull(forwardedHeaders[0]);
        assertNull(forwardedHeaders[0].getFirst("X-Authenticated-User"));
        assertNull(forwardedHeaders[0].getFirst("X-Authenticated-Roles"));
        assertEquals("valid-corr-123", forwardedHeaders[0].getFirst("X-Correlation-ID"));
    }
}
