package com.priya.progressivedelivery.common;

public class ApplicationAlreadyExistsException extends RuntimeException {

    public ApplicationAlreadyExistsException(String name, String namespace) {
        super("Application '%s' is already registered in namespace '%s'".formatted(name, namespace));
    }
}
