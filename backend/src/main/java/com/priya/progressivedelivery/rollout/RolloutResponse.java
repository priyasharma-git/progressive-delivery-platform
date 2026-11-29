package com.priya.progressivedelivery.rollout;

import io.fabric8.kubernetes.api.model.GenericKubernetesResource;
import java.util.Map;

public record RolloutResponse(String name, String namespace, String phase,
                              String message, Map<String, Object> status) {
    @SuppressWarnings("unchecked")
    public static RolloutResponse from(GenericKubernetesResource resource) {
        Object raw = resource.getAdditionalProperties().get("status");
        Map<String, Object> status = raw instanceof Map<?, ?> ? (Map<String, Object>) raw : Map.of();
        return new RolloutResponse(
                resource.getMetadata().getName(),
                resource.getMetadata().getNamespace(),
                value(status.get("phase")), value(status.get("message")), status
        );
    }

    private static String value(Object value) {
        return value == null ? null : value.toString();
    }
}
