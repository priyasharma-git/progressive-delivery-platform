package com.priya.progressivedelivery.common;

import java.util.UUID;

public class ApplicationNotFoundException extends RuntimeException {

    public ApplicationNotFoundException(UUID id) {
        super("Application '%s' was not found".formatted(id));
    }
}
