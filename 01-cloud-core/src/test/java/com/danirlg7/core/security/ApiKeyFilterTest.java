package com.danirlg7.core.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ApiKeyFilterTest {

    @Test
    void failsFastOnStartupWhenWorkerApiKeyIsMissingShortOrPlaceholder() {
        ObjectMapper mapper = new ObjectMapper();

        SecurityProperties emptyProps = new SecurityProperties();
        assertThatThrownBy(() -> new ApiKeyFilter(emptyProps, mapper))
                .isInstanceOf(IllegalStateException.class);

        SecurityProperties placeholderProps = new SecurityProperties();
        placeholderProps.setWorkerApiKey("gerar-com-openssl-rand-hex-32-placeholder-valor");
        assertThatThrownBy(() -> new ApiKeyFilter(placeholderProps, mapper))
                .isInstanceOf(IllegalStateException.class);

        SecurityProperties shortProps = new SecurityProperties();
        shortProps.setWorkerApiKey("short-key");
        assertThatThrownBy(() -> new ApiKeyFilter(shortProps, mapper))
                .isInstanceOf(IllegalStateException.class);
    }
}
