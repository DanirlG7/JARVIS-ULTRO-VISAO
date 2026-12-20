package com.danirlg7.core.api;

import jakarta.servlet.RequestDispatcher;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.web.servlet.error.ErrorController;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;

/**
 * Substitui BasicErrorController para jamais expor stack trace ou Whitelabel,
 * retornando 404 uniforme em acessos diretos a /error.
 */
@RestController
public class HardenedErrorController implements ErrorController {

    private static final MediaType APPLICATION_JSON_UTF8 = new MediaType(MediaType.APPLICATION_JSON, StandardCharsets.UTF_8);

    @RequestMapping(value = "/error", produces = {MediaType.APPLICATION_PROBLEM_JSON_VALUE, MediaType.APPLICATION_JSON_VALUE})
    public ResponseEntity<org.springframework.http.ProblemDetail> handleError(HttpServletRequest request) {
        Object statusAttr = request.getAttribute(RequestDispatcher.ERROR_STATUS_CODE);
        if (statusAttr == null) {
            return ProblemDetails.response(HttpStatus.NOT_FOUND, "Not Found");
        }
        int code = parseStatus(statusAttr);
        HttpStatus status = HttpStatus.resolve(code);
        if (status == null || status == HttpStatus.NOT_FOUND) {
            return ProblemDetails.response(HttpStatus.NOT_FOUND, "Not Found");
        }
        if (status.is5xxServerError()) {
            return ProblemDetails.response(HttpStatus.INTERNAL_SERVER_ERROR, "Internal Server Error");
        }
        return ProblemDetails.response(status, status.getReasonPhrase());
    }

    private static int parseStatus(Object statusAttr) {
        try {
            return Integer.parseInt(statusAttr.toString());
        } catch (NumberFormatException ex) {
            return 404;
        }
    }
}
