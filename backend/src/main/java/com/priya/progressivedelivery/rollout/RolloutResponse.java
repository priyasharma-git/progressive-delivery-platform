package com.priya.progressivedelivery.rollout;

import io.fabric8.kubernetes.api.model.GenericKubernetesResource;
import java.util.Map;

public record RolloutResponse(String name, String namespace, String phase,
                              String message, int desiredReplicas, Map<String, Object> status) {
    @SuppressWarnings("unchecked")
    public static RolloutResponse from(GenericKubernetesResource resource) {
        Object raw = resource.getAdditionalProperties().get("status");
        Map<String, Object> status = raw instanceof Map<?, ?> ? (Map<String, Object>) raw : Map.of();
        Object rawSpec = resource.getAdditionalProperties().get("spec");
        Map<String, Object> spec = rawSpec instanceof Map<?, ?> ? (Map<String, Object>) rawSpec : Map.of();
        Object replicas = spec.get("replicas");
        int desiredReplicas = replicas instanceof Number number ? number.intValue() : 0;
        return new RolloutResponse(
                resource.getMetadata().getName(),
                resource.getMetadata().getNamespace(),
                value(status.get("phase")), value(status.get("message")), desiredReplicas, status
        );
    }

    private static String value(Object value) {
        return value == null ? null : value.toString();
    }
}
