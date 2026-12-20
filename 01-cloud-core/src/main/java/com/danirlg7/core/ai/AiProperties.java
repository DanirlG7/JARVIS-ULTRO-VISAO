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
    private String groqBaseUrl = "https://api.groq.com/openai/v1";
    private String groqDefaultModel = "qwen/qwen3.8-27b";
    private String groqWhisperModel = "whisper-large-v3-turbo";
    private int groqTimeoutSeconds = 30;
    private int groqMaxAttempts = 2;
    private long groqRetryBackoffMs = 300L;
    private String openaiApiKey = "";
    private String openaiBaseUrl = "https://api.openai.com/v1";
    private String localWorkerUrl = "http://127.0.0.1:8000";
    private String localWorkerInboundToken = "";
    private int localWorkerGenerateTimeoutSeconds = 65;
    private int localWorkerEmbedTimeoutSeconds = 20;
    private String localWorkerDefaultModel = "qwen2.5-coder:7b";
    private String localWorkerEmbedModel = "nomic-embed-text:latest";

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

    public String getGroqBaseUrl() {
        return groqBaseUrl;
    }

    public void setGroqBaseUrl(String groqBaseUrl) {
        this.groqBaseUrl = groqBaseUrl;
    }

    public String getGroqDefaultModel() {
        return groqDefaultModel;
    }

    public void setGroqDefaultModel(String groqDefaultModel) {
        this.groqDefaultModel = groqDefaultModel;
    }

    public String getGroqWhisperModel() {
        return groqWhisperModel;
    }

    public void setGroqWhisperModel(String groqWhisperModel) {
        this.groqWhisperModel = groqWhisperModel;
    }

    public int getGroqTimeoutSeconds() {
        return groqTimeoutSeconds;
    }

    public void setGroqTimeoutSeconds(int groqTimeoutSeconds) {
        this.groqTimeoutSeconds = groqTimeoutSeconds;
    }

    public int getGroqMaxAttempts() {
        return groqMaxAttempts;
    }

    public void setGroqMaxAttempts(int groqMaxAttempts) {
        this.groqMaxAttempts = groqMaxAttempts;
    }

    public long getGroqRetryBackoffMs() {
        return groqRetryBackoffMs;
    }

    public void setGroqRetryBackoffMs(long groqRetryBackoffMs) {
        this.groqRetryBackoffMs = groqRetryBackoffMs;
    }

    public String getOpenaiApiKey() {
        return openaiApiKey;
    }

    public void setOpenaiApiKey(String openaiApiKey) {
        this.openaiApiKey = openaiApiKey;
    }

    public String getOpenaiBaseUrl() {
        return openaiBaseUrl;
    }

    public void setOpenaiBaseUrl(String openaiBaseUrl) {
        this.openaiBaseUrl = openaiBaseUrl;
    }

    public String getLocalWorkerUrl() {
        return localWorkerUrl;
    }

    public void setLocalWorkerUrl(String localWorkerUrl) {
        this.localWorkerUrl = localWorkerUrl;
    }

    public String getLocalWorkerInboundToken() {
        return localWorkerInboundToken;
    }

    public void setLocalWorkerInboundToken(String localWorkerInboundToken) {
        this.localWorkerInboundToken = localWorkerInboundToken != null ? localWorkerInboundToken : "";
    }

    public int getLocalWorkerGenerateTimeoutSeconds() {
        return localWorkerGenerateTimeoutSeconds;
    }

    public void setLocalWorkerGenerateTimeoutSeconds(int localWorkerGenerateTimeoutSeconds) {
        this.localWorkerGenerateTimeoutSeconds = localWorkerGenerateTimeoutSeconds;
    }

    public int getLocalWorkerEmbedTimeoutSeconds() {
        return localWorkerEmbedTimeoutSeconds;
    }

    public void setLocalWorkerEmbedTimeoutSeconds(int localWorkerEmbedTimeoutSeconds) {
        this.localWorkerEmbedTimeoutSeconds = localWorkerEmbedTimeoutSeconds;
    }

    public String getLocalWorkerDefaultModel() {
        return localWorkerDefaultModel;
    }

    public void setLocalWorkerDefaultModel(String localWorkerDefaultModel) {
        this.localWorkerDefaultModel = localWorkerDefaultModel;
    }

    public String getLocalWorkerEmbedModel() {
        return localWorkerEmbedModel;
    }

    public void setLocalWorkerEmbedModel(String localWorkerEmbedModel) {
        this.localWorkerEmbedModel = localWorkerEmbedModel;
    }
}
