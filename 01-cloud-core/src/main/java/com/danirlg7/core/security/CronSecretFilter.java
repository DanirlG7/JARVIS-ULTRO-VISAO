package com.danirlg7.core.security;

import com.danirlg7.core.api.ProblemDetails;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

/**
 * Autentica chamadas externas do agendador (cron-job.org) em /internal/jobs/** via X-Cron-Secret (travas 2 e 6).
 * - Nunca derruba o boot se CRON_SECRET estiver vazio localmente: responde 503 limpo quando acionado.
 * - Compara em tempo constante (SHA-256 + MessageDigest.isEqual via SecurityUtils.constantTimeEquals).
 * - Segredo vazio ou placeholder rejeita todas as requisicoes, jamais aceita.
 */
public class CronSecretFilter extends OncePerRequestFilter {

    public static final String CRON_SECRET_HEADER = "X-Cron-Secret";
    private static final int MIN_CRON_SECRET_LENGTH = 16;

    private static final Logger log = LoggerFactory.getLogger(CronSecretFilter.class);

    private final SecurityProperties properties;
    private final ObjectMapper objectMapper;

    public CronSecretFilter(SecurityProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        String configured = properties.getCronSecret();
        if (SecurityUtils.isPlaceholderSecret(configured) || configured.trim().length() < MIN_CRON_SECRET_LENGTH) {
            log.warn("CRON_SECRET ausente ou invalido; rotas /internal/jobs/** rejeitarao requisicoes com 503 ate configuracao.");
        }
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String configured = properties.getCronSecret();
        if (SecurityUtils.isPlaceholderSecret(configured) || configured.trim().length() < MIN_CRON_SECRET_LENGTH) {
            SecurityContextHolder.clearContext();
            ProblemDetails.write(request, response, objectMapper, HttpStatus.SERVICE_UNAVAILABLE, "Cron endpoint not configured");
            return;
        }

        String provided = request.getHeader(CRON_SECRET_HEADER);
        if (!SecurityUtils.constantTimeEquals(provided, configured.trim())) {
            SecurityContextHolder.clearContext();
            ProblemDetails.write(request, response, objectMapper, HttpStatus.UNAUTHORIZED, "Unauthorized");
            return;
        }

        UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                "cron-scheduler",
                null,
                List.of(new SimpleGrantedAuthority("ROLE_CRON"))
        );
        SecurityContextHolder.getContext().setAuthentication(auth);
        filterChain.doFilter(request, response);
    }
}
