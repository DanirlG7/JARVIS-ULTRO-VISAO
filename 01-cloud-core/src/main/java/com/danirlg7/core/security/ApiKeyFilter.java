package com.danirlg7.core.security;

import com.danirlg7.core.api.UniformErrorResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

public class ApiKeyFilter extends OncePerRequestFilter {

    public static final String API_KEY_HEADER = "X-API-Key";

    private static final int MIN_API_KEY_LENGTH = 32;

    private final SecurityProperties properties;
    private final ObjectMapper objectMapper;

    public ApiKeyFilter(SecurityProperties properties, ObjectMapper objectMapper) {
        String configuredKey = properties.getWorkerApiKey();
        if (SecurityUtils.isPlaceholderSecret(configuredKey) || configuredKey.trim().length() < MIN_API_KEY_LENGTH) {
            throw new IllegalStateException("WORKER_API_KEY must be configured with at least " + MIN_API_KEY_LENGTH + " chars (non-placeholder)");
        }
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String providedKey = request.getHeader(API_KEY_HEADER);
        if (!SecurityUtils.constantTimeEquals(providedKey, properties.getWorkerApiKey())) {
            SecurityContextHolder.clearContext();
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.setContentType("application/json;charset=UTF-8");
            objectMapper.writeValue(
                    response.getWriter(),
                    new UniformErrorResponse(HttpServletResponse.SC_UNAUTHORIZED, "Unauthorized")
            );
            return;
        }

        UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                "local-worker",
                null,
                List.of(new SimpleGrantedAuthority("ROLE_WORKER"))
        );
        SecurityContextHolder.getContext().setAuthentication(auth);
        filterChain.doFilter(request, response);
    }
}
