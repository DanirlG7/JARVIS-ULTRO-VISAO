package com.danirlg7.core.node;

public class WorkerOperationException extends RuntimeException {

    private final int httpStatus;

    public WorkerOperationException(int httpStatus, String safeMessage, Throwable cause) {
        super(safeMessage, cause);
        this.httpStatus = httpStatus;
    }

    public WorkerOperationException(int httpStatus, String safeMessage) {
        this(httpStatus, safeMessage, null);
    }

    public int getHttpStatus() {
        return httpStatus;
    }
}
