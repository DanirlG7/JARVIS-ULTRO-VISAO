package com.danirlg7.core.api;

import com.danirlg7.core.ai.AiProviderException;
import com.danirlg7.core.finops.CircuitBreakerOpenException;
import com.danirlg7.core.finops.NoEligibleProviderException;
import com.danirlg7.core.finops.SensitiveDataLocalRequiredException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

@RestControllerAdvice
public class UniformErrorHandler {

    private static final Logger log = LoggerFactory.getLogger(UniformErrorHandler.class);

    @ExceptionHandler({
            NoHandlerFoundException.class,
            NoResourceFoundException.class,
            HttpRequestMethodNotSupportedException.class,
            ResourceNotFoundException.class
    })
    public ResponseEntity<UniformErrorResponse> handleNotFound() {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(new UniformErrorResponse(404, "Not Found"));
    }

    @ExceptionHandler({
            MethodArgumentNotValidException.class,
            HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class,
            HttpMediaTypeNotSupportedException.class,
            IllegalArgumentException.class
    })
    public ResponseEntity<UniformErrorResponse> handleBadRequest() {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(new UniformErrorResponse(400, "Bad Request"));
    }

    @ExceptionHandler(CircuitBreakerOpenException.class)
    public ResponseEntity<UniformErrorResponse> handleCircuitBreaker() {
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                .body(new UniformErrorResponse(429, "Circuit Breaker Open"));
    }

    @ExceptionHandler({SensitiveDataLocalRequiredException.class, NoEligibleProviderException.class})
    public ResponseEntity<UniformErrorResponse> handleServiceUnavailable(RuntimeException ex) {
        log.warn("Provider unavailable: {}", ex.getMessage());
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                .body(new UniformErrorResponse(503, "Service Unavailable"));
    }

    @ExceptionHandler(AiProviderException.class)
    public ResponseEntity<UniformErrorResponse> handleUpstreamProviderFailure(AiProviderException ex) {
        log.warn("Upstream AI provider error: provider={}, status={}", ex.getProviderName(), ex.getHttpStatus());
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                .body(new UniformErrorResponse(503, "Service Unavailable"));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<UniformErrorResponse> handleUnexpected(Exception ex) {
        log.error("Unhandled internal error: {}", ex.getClass().getSimpleName());
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(new UniformErrorResponse(500, "Internal Server Error"));
    }
}
