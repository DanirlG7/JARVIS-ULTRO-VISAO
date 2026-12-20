package com.danirlg7.core.integrations.telegram;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class TelegramHtmlAndButtonsTest {

    @Test
    void escapeHtmlEscapesSpecialCharacters() {
        assertThat(TelegramClient.escapeHtml("<script>A & B > \"C\"</script>"))
                .isEqualTo("&lt;script&gt;A &amp; B &gt; &quot;C&quot;&lt;/script&gt;");
    }

    @Test
    void inlineButtonRejectsCallbackDataOver64Bytes() {
        String over64 = "a".repeat(65);
        assertThatThrownBy(() -> TelegramClient.InlineButton.callbackButton("Ver", over64))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("64 bytes");

        TelegramClient.InlineButton ok = TelegramClient.InlineButton.callbackButton("Ver", "a".repeat(64));
        assertThat(ok.callbackData()).hasSize(64);
    }

    @Test
    void truncateHtmlSafelyClosesOpenTagsWithinLimit() {
        String longHtml = "<b>Vaga: <i>" + "Java ".repeat(200) + "</i></b>";
        String truncated = TelegramClient.truncateHtmlSafely(longHtml, 120);

        assertThat(truncated.length()).isLessThanOrEqualTo(120);
        assertThat(truncated).endsWith("...</i></b>");
    }

    @Test
    void sendHtmlMessageSendsParseModeHtmlAndInlineKeyboard() {
        TelegramProperties props = new TelegramProperties();
        props.setBotToken("123456789:ABCDEFghij_1234567890xyz");
        props.setChatId("987654321");

        RestClient.Builder sendBuilder = RestClient.builder().baseUrl("https://api.telegram.org");
        MockRestServiceServer server = MockRestServiceServer.bindTo(sendBuilder).build();
        RestClient.Builder pollBuilder = RestClient.builder().baseUrl("https://api.telegram.org");

        server.expect(requestTo("https://api.telegram.org/bot123456789:ABCDEFghij_1234567890xyz/sendMessage"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("\"parse_mode\":\"HTML\"")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("\"inline_keyboard\"")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("https://wa.me/5565999999999")))
                .andRespond(withSuccess("{\"ok\":true,\"result\":{\"message_id\":1}}", MediaType.APPLICATION_JSON));

        TelegramClient client = new TelegramClient(props, sendBuilder.build(), pollBuilder.build());
        client.sendHtmlMessage(
                "987654321",
                "<b>" + TelegramClient.escapeHtml("Vaga Java & Spring") + "</b>",
                List.of(List.of(
                        TelegramClient.InlineButton.urlButton("WhatsApp", "https://wa.me/5565999999999"),
                        TelegramClient.InlineButton.callbackButton("Arquivar", "job:42:archive")
                ))
        );

        server.verify();
    }
}
