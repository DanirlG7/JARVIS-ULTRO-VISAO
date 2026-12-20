package com.danirlg7.core.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

/**
 * Fabrica uniforme de respostas de erro RFC 7807 (ProblemDetail) (trava 8).
 * Mantem a propriedade "error" espelhando "detail" para compatibilidade com o HUD e clientes legados,
 * sem vazar stack traces ou detalhes internos.
 */
public final class ProblemDetails {

    public static final MediaType APPLICATION_PROBLEM_JSON_UTF8 =
            new MediaType(MediaType.APPLICATION_PROBLEM_JSON, StandardCharsets.UTF_8);

    private ProblemDetails() {
    }

    public static ProblemDetail of(HttpStatus status, String detail) {
        String safeDetail = (detail != null && !detail.isBlank()) ? detail : status.getReasonPhrase();
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, safeDetail);
        problem.setTitle(status.getReasonPhrase());
        problem.setProperty("error", safeDetail);
        return problem;
    }

    public static ResponseEntity<ProblemDetail> response(HttpStatus status, String detail) {
        return ResponseEntity.status(status)
                .contentType(APPLICATION_PROBLEM_JSON_UTF8)
                .body(of(status, detail));
    }

    public static void write(
            jakarta.servlet.http.HttpServletRequest request,
            HttpServletResponse response,
            ObjectMapper objectMapper,
            HttpStatus status,
            String detail
    ) throws IOException {
        ProblemDetail problem = of(status, detail);
        if (request != null && request.getRequestURI() != null && !request.getRequestURI().isBlank()) {
            try {
                problem.setInstance(java.net.URI.create(request.getRequestURI()));
            } catch (IllegalArgumentException ignored) {
                // URI malformada: omite instance com seguranca
            }
        }
        response.setStatus(status.value());
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType(APPLICATION_PROBLEM_JSON_UTF8.toString());
        objectMapper.writeValue(response.getWriter(), problem);
    }

    public static void write(
            HttpServletResponse response,
            ObjectMapper objectMapper,
            HttpStatus status,
            String detail
    ) throws IOException {
        write(null, response, objectMapper, status, detail);
    }
}
