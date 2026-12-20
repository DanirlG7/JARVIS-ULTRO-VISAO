package com.danirlg7.core.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;

import static org.assertj.core.api.Assertions.assertThat;

class CronSecretAndMaskerTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void emptyCronSecretDoesNotFailBootAndRejectsWith503ProblemDetail() throws Exception {
        SecurityProperties props = new SecurityProperties();
        props.setCronSecret("");
        CronSecretFilter filter = new CronSecretFilter(props, objectMapper);

        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/internal/jobs/briefing");
        MockHttpServletResponse res = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(req, res, chain);

        assertThat(res.getStatus()).isEqualTo(503);
        assertThat(res.getContentType()).contains("application/problem+json");
        assertThat(res.getContentAsString()).contains("\"status\":503");
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
    }

    @Test
    void wrongCronSecretReturns401AndValidSecretAuthenticatesCronRole() throws Exception {
        SecurityProperties props = new SecurityProperties();
        props.setCronSecret("cron-secret-super-seguro-0123456789");
        CronSecretFilter filter = new CronSecretFilter(props, objectMapper);

        // Wrong secret
        MockHttpServletRequest badReq = new MockHttpServletRequest("POST", "/internal/jobs/briefing");
        badReq.addHeader(CronSecretFilter.CRON_SECRET_HEADER, "wrong-secret");
        MockHttpServletResponse badRes = new MockHttpServletResponse();
        filter.doFilter(badReq, badRes, new MockFilterChain());
        assertThat(badRes.getStatus()).isEqualTo(401);
        assertThat(badRes.getContentType()).contains("application/problem+json");

        // Valid secret
        MockHttpServletRequest okReq = new MockHttpServletRequest("POST", "/internal/jobs/briefing");
        okReq.addHeader(CronSecretFilter.CRON_SECRET_HEADER, "cron-secret-super-seguro-0123456789");
        MockHttpServletResponse okRes = new MockHttpServletResponse();
        filter.doFilter(okReq, okRes, new MockFilterChain());
        assertThat(okRes.getStatus()).isEqualTo(200);
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNotNull();
        assertThat(SecurityContextHolder.getContext().getAuthentication().getAuthorities())
                .extracting("authority")
                .containsExactly("ROLE_CRON");
        SecurityContextHolder.clearContext();
    }

    @Test
    void secretMaskerRedactsAllSensitivePatterns() {
        String raw = "Failed calling https://api.telegram.org/bot123456789:ABCDEFghij_1234567890xyz/sendMessage "
                + "X-Cron-Secret: my-cron-val X-API-Key=my-worker-val AIzaSyDummyKey1234567890 "
                + "client_secret=super-oauth-secret refresh_token=1//refresh-xyz";
        String masked = SecretMasker.mask(raw, 400);

        assertThat(masked).doesNotContain("123456789:ABCDEFghij_1234567890xyz");
        assertThat(masked).doesNotContain("my-cron-val");
        assertThat(masked).doesNotContain("my-worker-val");
        assertThat(masked).doesNotContain("AIzaSyDummyKey1234567890");
        assertThat(masked).doesNotContain("super-oauth-secret");
        assertThat(masked).doesNotContain("1//refresh-xyz");
        assertThat(masked).contains("/bot[REDACTED]/sendMessage");
    }
}
