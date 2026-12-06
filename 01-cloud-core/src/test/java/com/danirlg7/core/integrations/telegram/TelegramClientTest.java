package com.danirlg7.core.integrations.telegram;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpRequestFactory;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.net.SocketTimeoutException;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class TelegramClientTest {

    private static final String BOT_TOKEN = "123456789:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef123";
    private static final String CHAT_ID = "987654321";

    private TelegramProperties properties;
    private RestClient.Builder sendBuilder;
    private RestClient.Builder pollBuilder;
    private MockRestServiceServer sendServer;
    private MockRestServiceServer pollServer;
    private TelegramClient client;

    @BeforeEach
    void setUp() {
        properties = new TelegramProperties();
        properties.setEnabled(true);
        properties.setBotToken(BOT_TOKEN);
        properties.setChatId(CHAT_ID);
        properties.setBaseUrl("https://api.telegram.org");
        properties.setMaxMessageLength(200);

        sendBuilder = RestClient.builder().baseUrl(properties.getNormalizedBaseUrl());
        pollBuilder = RestClient.builder().baseUrl(properties.getNormalizedBaseUrl());
        sendServer = MockRestServiceServer.bindTo(sendBuilder).build();
        pollServer = MockRestServiceServer.bindTo(pollBuilder).build();
        client = new TelegramClient(properties, sendBuilder.build(), pollBuilder.build());
    }

    @Test
    void sendMessagePostsJsonAndSplitsLongPayloadsCleanly() {
        String firstPart = "A".repeat(150) + " ";
        String secondPart = "B".repeat(120);
        String longText = firstPart + secondPart;

        sendServer.expect(requestTo("https://api.telegram.org/bot" + BOT_TOKEN + "/sendMessage"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.chat_id").value(CHAT_ID))
                .andExpect(jsonPath("$.text").value("A".repeat(150)))
                .andRespond(withSuccess("{\"ok\":true,\"result\":{\"message_id\":10}}", MediaType.APPLICATION_JSON));

        sendServer.expect(requestTo("https://api.telegram.org/bot" + BOT_TOKEN + "/sendMessage"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.chat_id").value(CHAT_ID))
                .andExpect(jsonPath("$.text").value(secondPart))
                .andRespond(withSuccess("{\"ok\":true,\"result\":{\"message_id\":11}}", MediaType.APPLICATION_JSON));

        client.sendMessage(CHAT_ID, longText);
        sendServer.verify();
    }

    @Test
    void getUpdatesParsesMessagesAndNonTextUpdatesSafely() {
        String json = """
                {
                  "ok": true,
                  "result": [
                    {
                      "update_id": 1001,
                      "message": {
                        "message_id": 55,
                        "from": { "id": 987654321, "is_bot": false },
                        "chat": { "id": 987654321, "type": "private" },
                        "text": "/jarvis status"
                      }
                    },
                    {
                      "update_id": 1002,
                      "message": {
                        "message_id": 56,
                        "from": { "id": 987654321, "is_bot": false },
                        "chat": { "id": 987654321, "type": "private" }
                      }
                    }
                  ]
                }
                """;

        pollServer.expect(requestTo("https://api.telegram.org/bot" + BOT_TOKEN + "/getUpdates"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.offset").value(500))
                .andExpect(jsonPath("$.timeout").value(15))
                .andExpect(jsonPath("$.allowed_updates[0]").value("message"))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        List<TelegramClient.TelegramUpdate> updates = client.getUpdates(500L, 15);
        pollServer.verify();

        assertThat(updates).hasSize(2);
        assertThat(updates.get(0).updateId()).isEqualTo(1001L);
        assertThat(updates.get(0).message().chatId()).isEqualTo(CHAT_ID);
        assertThat(updates.get(0).message().text()).isEqualTo("/jarvis status");
        assertThat(updates.get(0).message().senderIsBot()).isFalse();

        assertThat(updates.get(1).updateId()).isEqualTo(1002L);
        assertThat(updates.get(1).message().text()).isNull();
    }

    @Test
    void errorsAndTimeoutsNeverExposeBotToken() {
        sendServer.expect(requestTo("https://api.telegram.org/bot" + BOT_TOKEN + "/sendMessage"))
                .andRespond(withStatus(HttpStatus.UNAUTHORIZED)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"ok\":false,\"description\":\"Unauthorized /bot" + BOT_TOKEN + "\"}"));

        assertThatThrownBy(() -> client.sendMessage(CHAT_ID, "teste"))
                .isInstanceOf(TelegramClientException.class)
                .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain(BOT_TOKEN));

        ClientHttpRequestFactory timeoutFactory = (uri, httpMethod) -> {
            throw new SocketTimeoutException("Timeout calling https://api.telegram.org/bot" + BOT_TOKEN + "/getUpdates");
        };
        RestClient timeoutPollClient = RestClient.builder()
                .baseUrl("https://api.telegram.org")
                .requestFactory(timeoutFactory)
                .build();
        TelegramClient timeoutClient = new TelegramClient(properties, sendBuilder.build(), timeoutPollClient);

        assertThatThrownBy(() -> timeoutClient.getUpdates(0L, 10))
                .isInstanceOf(TelegramClientException.class)
                .satisfies(ex -> {
                    TelegramClientException tce = (TelegramClientException) ex;
                    assertThat(tce.isTimeout()).isTrue();
                    assertThat(tce.getMessage()).doesNotContain(BOT_TOKEN);
                });

        String sanitized = TelegramClient.sanitizeSecrets(
                "Error calling https://api.telegram.org/bot" + BOT_TOKEN + "/sendMessage",
                BOT_TOKEN
        );
        assertThat(sanitized).doesNotContain(BOT_TOKEN).contains("[REDACTED]");
    }

    @Test
    void rejectsNonNumericChatIdOrMissingToken() {
        assertThatThrownBy(() -> client.sendMessage("@usuario_invalido", "ola"))
                .isInstanceOf(TelegramClientException.class);

        properties.setBotToken("seu-token-do-botfather");
        assertThat(properties.hasValidToken()).isFalse();
        assertThatThrownBy(() -> client.sendMessage(CHAT_ID, "ola"))
                .isInstanceOf(TelegramClientException.class);
    }
}
