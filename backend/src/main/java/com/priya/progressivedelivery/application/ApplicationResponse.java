package com.priya.progressivedelivery.application;

import java.time.Instant;
import java.util.UUID;

public record ApplicationResponse(
        UUID id,
        String name,
        String namespace,
        String targetDeployment,
        Instant createdAt
) {
    public static ApplicationResponse from(Application application) {
        return new ApplicationResponse(
                application.getId(),
                application.getName(),
                application.getNamespace(),
                application.getTargetDeployment(),
                application.getCreatedAt()
        );
    }
}
