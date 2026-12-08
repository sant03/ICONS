package com.plastyfreddy.icons.shared.businessline;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Component
public class BusinessLineFilter extends OncePerRequestFilter {

    private static final String HEADER_NAME = "X-Business-Line-Id";

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        try {
            String headerValue = request.getHeader(HEADER_NAME);
            if (headerValue != null && !headerValue.isBlank()) {
                try {
                    BusinessLineContext.set(Long.parseLong(headerValue.trim()));
                } catch (NumberFormatException ignored) {
                }
            }
            filterChain.doFilter(request, response);
        } finally {
            BusinessLineContext.clear();
        }
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getServletPath();
        return path.startsWith("/auth/") || path.startsWith("/docs/") || path.startsWith("/actuator/");
    }
}
