package com.danirlg7.core;

import com.danirlg7.core.ai.AiProperties;
import com.danirlg7.core.integrations.gmail.GmailProperties;
import com.danirlg7.core.integrations.telegram.TelegramProperties;
import com.danirlg7.core.rag.RagProperties;
import com.danirlg7.core.security.SecurityProperties;
import com.danirlg7.core.watcher.CandidateProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;

import java.time.Clock;

@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
@EnableConfigurationProperties({
        SecurityProperties.class,
        AiProperties.class,
        TelegramProperties.class,
        GmailProperties.class,
        RagProperties.class,
        CandidateProperties.class
})
public class Application {

    public static void main(String[] args) {
        SpringApplication.run(Application.class, args);
    }

    @Bean
    public Clock systemUtcClock() {
        return Clock.systemUTC();
    }
}
