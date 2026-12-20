package com.danirlg7.core.security;

import com.danirlg7.core.api.UniformErrorResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

@Component
public class UniformAccessDeniedHandler implements AccessDeniedHandler {

    private final UniformAuthenticationEntryPoint entryPoint;
    private final ObjectMapper objectMapper;

    public UniformAccessDeniedHandler(UniformAuthenticationEntryPoint entryPoint, ObjectMapper objectMapper) {
        this.entryPoint = entryPoint;
        this.objectMapper = objectMapper;
    }

    @Override
    public void handle(
            HttpServletRequest request,
            HttpServletResponse response,
            AccessDeniedException accessDeniedException
    ) throws IOException {
        boolean known = entryPoint.matchesKnownEndpoint(request);
        org.springframework.http.HttpStatus status = known
                ? org.springframework.http.HttpStatus.FORBIDDEN
                : org.springframework.http.HttpStatus.NOT_FOUND;
        String message = known ? "Forbidden" : "Not Found";

        com.danirlg7.core.api.ProblemDetails.write(request, response, objectMapper, status, message);
    }
}
