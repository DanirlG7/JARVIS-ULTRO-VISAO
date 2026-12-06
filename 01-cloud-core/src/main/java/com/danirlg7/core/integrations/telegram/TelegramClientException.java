package com.danirlg7.core.integrations.telegram;

public class TelegramClientException extends RuntimeException {

    private final Integer httpStatus;
    private final boolean timeout;

    public TelegramClientException(String message, Integer httpStatus, boolean timeout) {
        super(message);
        this.httpStatus = httpStatus;
        this.timeout = timeout;
    }

    public Integer getHttpStatus() {
        return httpStatus;
    }

    public boolean isTimeout() {
        return timeout;
    }
}
