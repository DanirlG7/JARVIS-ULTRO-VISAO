package com.danirlg7.core.integrations.gmail;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class GmailClientTest {

    private static final String TEST_SECRET = "gmail-client-secret-xyz";
    private static final String TEST_REFRESH = "1//refresh-token-secret-xyz";
    private static final String TEST_ACCESS = "ya29.access-token-secret-xyz";

    private GmailProperties properties;
    private MockRestServiceServer server;
    private GmailClient client;

    @BeforeEach
    void setUp() {
        properties = new GmailProperties();
        properties.setEnabled(true);
        properties.setClientId("client-id-123");
        properties.setClientSecret(TEST_SECRET);
        properties.setRefreshToken(TEST_REFRESH);
        properties.setOauthTokenUrl("https://oauth2.googleapis.com/token");
        properties.setApiBaseUrl("https://gmail.googleapis.com");
        properties.setQuery("is:unread");
        properties.setMaxResults(3);

        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new GmailClient(properties, new ObjectMapper(), builder.build());
    }

    @Test
    void exchangesRefreshTokenAndReadsMessagesStrictlyViaGet() {
        String encodedBody = Base64.getUrlEncoder().withoutPadding()
                .encodeToString("Sua fatura vence em 15/12/2026 no valor de R$ 210,00.".getBytes(StandardCharsets.UTF_8));

        server.expect(requestTo("https://oauth2.googleapis.com/token"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("""
                        {"access_token":"%s","expires_in":3599,"token_type":"Bearer"}
                        """.formatted(TEST_ACCESS), MediaType.APPLICATION_JSON));

        server.expect(requestTo("https://gmail.googleapis.com/gmail/v1/users/me/messages?q=is%3Aunread&maxResults=3"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("Authorization", "Bearer " + TEST_ACCESS))
                .andRespond(withSuccess("""
                        {"messages":[{"id":"msg_101"}]}
                        """, MediaType.APPLICATION_JSON));

        server.expect(requestTo("https://gmail.googleapis.com/gmail/v1/users/me/messages/msg_101?format=full"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("Authorization", "Bearer " + TEST_ACCESS))
                .andRespond(withSuccess("""
                        {
                          "id": "msg_101",
                          "snippet": "Resumo",
                          "payload": {
                            "headers": [
                              {"name": "From", "value": "Energisa <cobranca@energisa.example>"},
                              {"name": "Subject", "value": "Fatura disponivel"},
                              {"name": "Date", "value": "Thu, 10 Dec 2026 10:00:00 -0400"}
                            ],
                            "mimeType": "multipart/alternative",
                            "parts": [
                              {
                                "mimeType": "text/plain",
                                "body": {"data": "%s"}
                              }
                            ]
                          }
                        }
                        """.formatted(encodedBody), MediaType.APPLICATION_JSON));

        List<GmailClient.GmailMessage> result = client.fetchMessages(null, null);

        server.verify();
        assertThat(result).hasSize(1);
        assertThat(result.getFirst().id()).isEqualTo("msg_101");
        assertThat(result.getFirst().from()).contains("Energisa");
        assertThat(result.getFirst().subject()).isEqualTo("Fatura disponivel");
        assertThat(result.getFirst().bodyText()).contains("Sua fatura vence em 15/12/2026");
    }

    @Test
    void sanitizesSecretsWhenOauthOrApiFails() {
        server.expect(requestTo("https://oauth2.googleapis.com/token"))
                .andRespond(withStatus(HttpStatus.UNAUTHORIZED)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":\"invalid_grant\"}"));

        assertThatThrownBy(() -> client.fetchMessages(null, null))
                .isInstanceOf(GmailClient.GmailClientException.class)
                .satisfies(ex -> {
                    GmailClient.GmailClientException gce = (GmailClient.GmailClientException) ex;
                    assertThat(gce.getHttpStatus()).isEqualTo(401);
                    assertThat(gce.getMessage()).doesNotContain(TEST_SECRET, TEST_REFRESH);
                });

        String sanitized = GmailClient.sanitizeSecrets(
                "access_token=" + TEST_ACCESS + " client_secret=" + TEST_SECRET + " refresh_token=" + TEST_REFRESH,
                new GmailProperties.ResolvedCredentials("id", TEST_SECRET, TEST_REFRESH),
                TEST_ACCESS
        );
        assertThat(sanitized).doesNotContain(TEST_ACCESS, TEST_SECRET, TEST_REFRESH, "ya29.");
    }
}
