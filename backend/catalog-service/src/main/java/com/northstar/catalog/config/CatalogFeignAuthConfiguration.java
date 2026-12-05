package com.northstar.catalog.config;

import feign.RequestInterceptor;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * OpenFeign configuration that propagates the caller's {@code Authorization} Bearer JWT
 * to the downstream {@code servicenow-integration} service.
 */
@Configuration
public class CatalogFeignAuthConfiguration {

    /**
     * Forwards the incoming HTTP Authorization header onto outbound Feign requests.
     */
    @Bean
    RequestInterceptor authorizationHeaderForwardingInterceptor() {
        return template -> {
            if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
                HttpServletRequest request = attrs.getRequest();
                String auth = request.getHeader(HttpHeaders.AUTHORIZATION);
                if (auth != null && !auth.isBlank()) {
                    template.header(HttpHeaders.AUTHORIZATION, auth);
                }
            }
        };
    }
}
