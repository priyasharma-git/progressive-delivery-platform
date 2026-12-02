package com.priya.progressivedelivery.application;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record CreateApplicationRequest(
        @NotBlank
        @Pattern(
                regexp = "^[a-z0-9]([-a-z0-9]*[a-z0-9])?$",
                message = "must be a lowercase Kubernetes DNS label"
        )
        String name,

        @NotBlank
        @Pattern(
                regexp = "^[a-z0-9]([-a-z0-9]*[a-z0-9])?$",
                message = "must be a lowercase Kubernetes namespace"
        )
        String namespace,

        @NotBlank
        @Pattern(
                regexp = "^[a-z0-9]([-a-z0-9]*[a-z0-9])?$",
                message = "must be a lowercase Kubernetes deployment name"
        )
        String targetDeployment
) {
}
