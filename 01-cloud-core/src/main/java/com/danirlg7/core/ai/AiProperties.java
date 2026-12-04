package com.danirlg7.core.ai;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.ai")
public class AiProperties {

    private String geminiApiKey = "";
    private String geminiBaseUrl = "https://generativelanguage.googleapis.com";
    private String geminiDefaultModel = "gemini-3.5-flash-lite";
    private int geminiTimeoutSeconds = 30;
    private int geminiMaxAttempts = 2;
    private long geminiRetryBackoffMs = 300L;
    private String groqApiKey = "";
    private String localWorkerUrl = "http://127.0.0.1:8000";

    public String getGeminiApiKey() {
        return geminiApiKey;
    }

    public void setGeminiApiKey(String geminiApiKey) {
        this.geminiApiKey = geminiApiKey;
    }

    public String getGeminiBaseUrl() {
        return geminiBaseUrl;
    }

    public void setGeminiBaseUrl(String geminiBaseUrl) {
        this.geminiBaseUrl = geminiBaseUrl;
    }

    public String getGeminiDefaultModel() {
        return geminiDefaultModel;
    }

    public void setGeminiDefaultModel(String geminiDefaultModel) {
        this.geminiDefaultModel = geminiDefaultModel;
    }

    public int getGeminiTimeoutSeconds() {
        return geminiTimeoutSeconds;
    }

    public void setGeminiTimeoutSeconds(int geminiTimeoutSeconds) {
        this.geminiTimeoutSeconds = geminiTimeoutSeconds;
    }

    public int getGeminiMaxAttempts() {
        return geminiMaxAttempts;
    }

    public void setGeminiMaxAttempts(int geminiMaxAttempts) {
        this.geminiMaxAttempts = geminiMaxAttempts;
    }

    public long getGeminiRetryBackoffMs() {
        return geminiRetryBackoffMs;
    }

    public void setGeminiRetryBackoffMs(long geminiRetryBackoffMs) {
        this.geminiRetryBackoffMs = geminiRetryBackoffMs;
    }

    public String getGroqApiKey() {
        return groqApiKey;
    }

    public void setGroqApiKey(String groqApiKey) {
        this.groqApiKey = groqApiKey;
    }

    public String getLocalWorkerUrl() {
        return localWorkerUrl;
    }

    public void setLocalWorkerUrl(String localWorkerUrl) {
        this.localWorkerUrl = localWorkerUrl;
    }
}
