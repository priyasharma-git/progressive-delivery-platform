package com.priya.progressivedelivery.rollout;

import org.springframework.http.HttpStatus;

public class RolloutIntegrationException extends RuntimeException {
    private final HttpStatus status;

    public RolloutIntegrationException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    public RolloutIntegrationException(HttpStatus status, String message, Throwable cause) {
        super(message, cause);
        this.status = status;
    }

    public HttpStatus getStatus() {
        return status;
    }
}
