package com.danirlg7.core.finops;

public class CircuitBreakerOpenException extends IllegalStateException {
    public CircuitBreakerOpenException(String message) {
        super(message);
    }
}
