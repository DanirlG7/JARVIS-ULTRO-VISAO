package com.danirlg7.core.finops;

public class SensitiveDataLocalRequiredException extends IllegalStateException {
    public SensitiveDataLocalRequiredException(String message) {
        super(message);
    }
}
