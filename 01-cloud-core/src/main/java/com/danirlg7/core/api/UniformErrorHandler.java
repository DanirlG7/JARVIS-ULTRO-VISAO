package com.danirlg7.core.api;

import com.danirlg7.core.ai.AiProviderException;
import com.danirlg7.core.finops.CircuitBreakerOpenException;
import com.danirlg7.core.finops.NoEligibleProviderException;
import com.danirlg7.core.finops.SensitiveDataLocalRequiredException;
import com.danirlg7.core.node.WorkerOperationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.nio.charset.StandardCharsets;
import java.util.List;

@RestControllerAdvice
public class UniformErrorHandler {

    private static final Logger log = LoggerFactory.getLogger(UniformErrorHandler.class);
    private static final MediaType APPLICATION_JSON_UTF8 = new MediaType(MediaType.APPLICATION_JSON, StandardCharsets.UTF_8);
    private static final int MAX_VALIDATION_MESSAGE_LENGTH = 160;
    private static final List<String> UNSAFE_MESSAGE_MARKERS = List.of(
            "java.", "org.", "com.", "jakarta.", "Exception"
    );

    @ExceptionHandler({
            NoHandlerFoundException.class,
            NoResourceFoundException.class,
            HttpRequestMethodNotSupportedException.class,
            ResourceNotFoundException.class
    })
    public ResponseEntity<org.springframework.http.ProblemDetail> handleNotFound() {
        return jsonResponse(HttpStatus.NOT_FOUND, "Not Found");
    }

    @ExceptionHandler({
            HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class,
            HttpMediaTypeNotSupportedException.class,
            MissingServletRequestPartException.class
    })
    public ResponseEntity<org.springframework.http.ProblemDetail> handleBadRequest() {
        return jsonResponse(HttpStatus.BAD_REQUEST, "Bad Request");
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<org.springframework.http.ProblemDetail> handlePayloadTooLarge() {
        return jsonResponse(HttpStatus.PAYLOAD_TOO_LARGE, "Payload Too Large");
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<org.springframework.http.ProblemDetail> handleIllegalArgument(IllegalArgumentException ex) {
        return jsonResponse(HttpStatus.BAD_REQUEST, sanitizeValidationMessage(ex.getMessage()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<org.springframework.http.ProblemDetail> handleValidation(MethodArgumentNotValidException ex) {
        FieldError fieldError = ex.getBindingResult().getFieldError();
        String message = (fieldError != null && fieldError.getField() != null && !fieldError.getField().isBlank())
                ? sanitizeValidationMessage("Campo invalido: " + fieldError.getField())
                : "Bad Request";
        return jsonResponse(HttpStatus.BAD_REQUEST, message);
    }

    @ExceptionHandler(CircuitBreakerOpenException.class)
    public ResponseEntity<org.springframework.http.ProblemDetail> handleCircuitBreaker() {
        return jsonResponse(HttpStatus.TOO_MANY_REQUESTS, "Circuit Breaker Open");
    }

    @ExceptionHandler({SensitiveDataLocalRequiredException.class, NoEligibleProviderException.class})
    public ResponseEntity<org.springframework.http.ProblemDetail> handleServiceUnavailable(RuntimeException ex) {
        log.warn("Provider unavailable: {}", ex.getMessage());
        return jsonResponse(HttpStatus.SERVICE_UNAVAILABLE, "Service Unavailable");
    }

    @ExceptionHandler(WorkerOperationException.class)
    public ResponseEntity<org.springframework.http.ProblemDetail> handleWorkerOperation(WorkerOperationException ex) {
        HttpStatus mapped = switch (ex.getHttpStatus()) {
            case 400, 422 -> HttpStatus.BAD_REQUEST;
            case 403 -> HttpStatus.FORBIDDEN;
            case 404 -> HttpStatus.NOT_FOUND;
            case 413 -> HttpStatus.PAYLOAD_TOO_LARGE;
            case 415 -> HttpStatus.UNSUPPORTED_MEDIA_TYPE;
            case 503 -> HttpStatus.SERVICE_UNAVAILABLE;
            case 504 -> HttpStatus.GATEWAY_TIMEOUT;
            default -> HttpStatus.BAD_GATEWAY;
        };
        log.warn("Local worker operation failure: status={}, message={}", mapped.value(), ex.getMessage());
        return jsonResponse(mapped, sanitizeValidationMessage(ex.getMessage()));
    }

    @ExceptionHandler(AiProviderException.class)
    public ResponseEntity<org.springframework.http.ProblemDetail> handleUpstreamProviderFailure(AiProviderException ex) {
        Integer upstream = ex.getHttpStatus();
        HttpStatus mapped;
        String label;
        if (ex.isTimeout() || upstream == null || Integer.valueOf(504).equals(upstream)) {
            mapped = HttpStatus.GATEWAY_TIMEOUT;
            label = "Gateway Timeout";
        } else if (Integer.valueOf(429).equals(upstream) || Integer.valueOf(503).equals(upstream)) {
            mapped = HttpStatus.SERVICE_UNAVAILABLE;
            label = "Service Unavailable";
        } else {
            mapped = HttpStatus.BAD_GATEWAY;
            label = "Bad Gateway";
        }
        log.warn("Upstream AI provider error: provider={}, upstreamStatus={}, mappedStatus={}, attempts={}, causeChain={}",
                ex.getProviderName(), upstream, mapped.value(), ex.getAttemptCount(), formatSanitizedCauseChain(ex));
        return jsonResponse(mapped, label);
    }

    @ExceptionHandler(RestClientException.class)
    public ResponseEntity<org.springframework.http.ProblemDetail> handleRestClientException(RestClientException ex) {
        if (ex instanceof ResourceAccessException) {
            log.warn("Unhandled upstream ResourceAccessException: causeChain={}", formatSanitizedCauseChain(ex));
            return jsonResponse(HttpStatus.GATEWAY_TIMEOUT, "Gateway Timeout");
        }
        log.warn("Unhandled upstream RestClientException: causeChain={}", formatSanitizedCauseChain(ex));
        return jsonResponse(HttpStatus.BAD_GATEWAY, "Bad Gateway");
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<org.springframework.http.ProblemDetail> handleUnexpected(Exception ex) {
        log.error("Unhandled internal error: causeChain={}", formatSanitizedCauseChain(ex), ex);
        return jsonResponse(HttpStatus.INTERNAL_SERVER_ERROR, "Internal Server Error");
    }

    private static ResponseEntity<org.springframework.http.ProblemDetail> jsonResponse(HttpStatus status, String message) {
        return ProblemDetails.response(status, message);
    }

    private static String formatSanitizedCauseChain(Throwable ex) {
        return com.danirlg7.core.security.SecretMasker.maskCauseChain(ex);
    }

    private static String sanitizeValidationMessage(String msg) {
        if (msg == null || msg.isBlank()) {
            return "Bad Request";
        }
        String trimmed = msg.trim();
        if (trimmed.length() > MAX_VALIDATION_MESSAGE_LENGTH || trimmed.contains("\n") || trimmed.contains("\r")) {
            return "Bad Request";
        }
        for (String marker : UNSAFE_MESSAGE_MARKERS) {
            if (trimmed.contains(marker)) {
                return "Bad Request";
            }
        }
        return trimmed;
    }
}
