package com.northstar.gateway.security;

import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;
import java.util.Collection;
import java.util.UUID;

/**
 * Global gateway filter that sanitizes identity headers and injects verified user identity,
 * ServiceNow user sys_id, roles, and correlation IDs.
 */
@Component
public class RequestIdentityFilter implements GlobalFilter, Ordered {

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        return exchange.getPrincipal()
                .map(principal -> principal instanceof JwtAuthenticationToken authentication
                        ? authentication : null)
                .flatMap(auth -> forward(exchange, chain, auth))
                .switchIfEmpty(Mono.defer(() -> forward(exchange, chain, null)));
    }

    private Mono<Void> forward(ServerWebExchange exchange, GatewayFilterChain chain, JwtAuthenticationToken auth) {
        ServerHttpRequest request = exchange.getRequest().mutate().headers(headers -> {
            headers.remove("X-Authenticated-User");
            headers.remove("X-Authenticated-Username");
            headers.remove("X-ServiceNow-User-SysId");
            headers.remove("X-Authenticated-Roles");
            headers.remove("X-Authenticated-Groups");

            if (auth != null) {
                String subject = auth.getToken().getSubject();
                if (subject != null && !subject.isBlank()) {
                    headers.set("X-Authenticated-User", subject);
                }
                Object uname = auth.getToken().getClaims().get("username");
                if (uname != null && !String.valueOf(uname).isBlank()) {
                    headers.set("X-Authenticated-Username", String.valueOf(uname).trim());
                }
                Object snSysId = auth.getToken().getClaims().get("servicenow_sys_id");
                if (snSysId != null) {
                    headers.set("X-ServiceNow-User-SysId", String.valueOf(snSysId));
                }
                Object roles = auth.getToken().getClaims().get("roles");
                if (roles instanceof Collection<?> rList) {
                    headers.set("X-Authenticated-Roles", String.join(",", rList.stream().map(Object::toString).toList()));
                }
                Object groups = auth.getToken().getClaims().get("groups");
                if (groups instanceof Collection<?> gList) {
                    headers.set("X-Authenticated-Groups", String.join(",", gList.stream().map(Object::toString).toList()));
                }
            }

            String correlationId = headers.getFirst("X-Correlation-ID");
            if (correlationId == null || !correlationId.matches("[A-Za-z0-9._-]{1,100}")) {
                headers.set("X-Correlation-ID", UUID.randomUUID().toString());
            }
        }).build();
        return chain.filter(exchange.mutate().request(request).build());
    }

    /**
     * Specifies the filter order in the Spring Cloud Gateway filter chain.
     *
     * <p><b>Purpose:</b> Ensures this filter executes at lowest precedence after authentication and routing
     * logic have evaluated.
     *
     * <p><b>Downstream / Workflow:</b> Controls filter execution order in the Netty request pipeline.
     *
     * @return {@link Ordered#LOWEST_PRECEDENCE}.
     */
    @Override
    public int getOrder() { return Ordered.LOWEST_PRECEDENCE; }
}
