package com.danirlg7.core.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.Optional;

public class JwtFilter extends OncePerRequestFilter {

    private static final String BEARER_PREFIX = "Bearer ";
    private static final String FUNNEL_HEADER = "Tailscale-Funnel-Request";
    private static final String DEFAULT_LOCAL_USER = "local";

    private final JwtService jwtService;
    private final SecurityProperties properties;

    public JwtFilter(JwtService jwtService) {
        this(jwtService, new SecurityProperties());
    }

    public JwtFilter(JwtService jwtService, SecurityProperties properties) {
        this.jwtService = jwtService;
        this.properties = properties;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith(BEARER_PREFIX)) {
            String token = header.substring(BEARER_PREFIX.length()).trim();
            Optional<String> subject = jwtService.parseValidSubject(token);
            if (subject.isPresent()) {
                UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                        subject.get(),
                        null,
                        List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
                );
                SecurityContextHolder.getContext().setAuthentication(auth);
            } else {
                SecurityContextHolder.clearContext();
            }
        } else if (!properties.isHudAuthEnabled() && !isFunnelRequest(request)) {
            UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                    resolveLocalUsername(),
                    null,
                    List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
            );
            SecurityContextHolder.getContext().setAuthentication(auth);
        }
        filterChain.doFilter(request, response);
    }

    private boolean isFunnelRequest(HttpServletRequest request) {
        String funnelHeader = request.getHeader(FUNNEL_HEADER);
        return funnelHeader != null && !funnelHeader.isBlank();
    }

    private String resolveLocalUsername() {
        String configured = properties.getAdminUser();
        return (configured != null && !configured.isBlank()) ? configured.trim() : DEFAULT_LOCAL_USER;
    }
}
