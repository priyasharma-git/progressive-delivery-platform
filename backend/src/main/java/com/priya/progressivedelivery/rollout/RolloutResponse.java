package com.priya.progressivedelivery.rollout;

import io.fabric8.kubernetes.api.model.GenericKubernetesResource;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

public record RolloutResponse(String name, String namespace, String phase,
                              String lifecycleState, String message,
                              int desiredReplicas, String image, String stableImage,
                              RolloutStrategy strategy, List<CanaryStepRequest> steps,
                              Map<String, Object> status) {
    public static RolloutResponse from(GenericKubernetesResource resource) {
        return from(resource, null);
    }

    public static RolloutResponse from(GenericKubernetesResource resource, String stableImage) {
        Map<String, Object> additional = resource.getAdditionalProperties();
        Map<String, Object> status = asMap(additional.get("status"));
        Map<String, Object> spec = asMap(additional.get("spec"));
        int desiredReplicas = number(spec.get("replicas"), 0);

        Map<String, Object> template = asMap(spec.get("template"));
        Map<String, Object> podSpec = asMap(template.get("spec"));
        List<?> containers = podSpec.get("containers") instanceof List<?> values ? values : List.of();
        String image = containers.isEmpty() ? null : string(asMap(containers.get(0)).get("image"));

        Map<String, Object> strategySpec = asMap(spec.get("strategy"));
        RolloutStrategy strategy = strategySpec.containsKey("blueGreen")
                ? RolloutStrategy.BLUE_GREEN : RolloutStrategy.CANARY;
        List<CanaryStepRequest> steps = strategy == RolloutStrategy.CANARY
                ? readCanarySteps(asMap(strategySpec.get("canary")).get("steps"))
                : List.of();

        String phase = string(status.get("phase"));
        return new RolloutResponse(
                resource.getMetadata().getName(),
                resource.getMetadata().getNamespace(),
                phase,
                lifecycleState(status, phase),
                string(status.get("message")),
                desiredReplicas,
                image,
                stableImage,
                strategy,
                steps,
                status
        );
    }

    private static String lifecycleState(Map<String, Object> status, String phase) {
        if (Boolean.TRUE.equals(status.get("abort"))\n                || (status.get("abort") == null && hasConditionReason(status, "RolloutAborted"))) {
            return "ABORTED";
        }
        if ("Healthy".equalsIgnoreCase(phase)) return "HEALTHY";
        if ("Degraded".equalsIgnoreCase(phase) || "Unhealthy".equalsIgnoreCase(phase)) return "DEGRADED";
        if (hasTrueCondition(status, "Paused")) return "PAUSED";
        if (hasTrueCondition(status, "Progressing")) return "PROGRESSING";
        return phase == null ? "UNKNOWN" : phase.toUpperCase();
    }

    private static boolean hasConditionReason(Map<String, Object> status, String reason) {
        return conditions(status).stream()
                .map(RolloutResponse::asMap)
                .anyMatch(condition -> reason.equals(string(condition.get("reason"))));
    }

    private static boolean hasTrueCondition(Map<String, Object> status, String type) {
        return conditions(status).stream()
                .map(RolloutResponse::asMap)
                .anyMatch(condition -> type.equals(string(condition.get("type")))
                        && "True".equalsIgnoreCase(string(condition.get("status"))));
    }

    private static List<?> conditions(Map<String, Object> status) {
        return status.get("conditions") instanceof List<?> values ? values : List.of();
    }

    private static List<CanaryStepRequest> readCanarySteps(Object rawSteps) {
        if (!(rawSteps instanceof List<?> values)) return List.of();

        List<CanaryStepRequest> result = new ArrayList<>();
        for (int index = 0; index < values.size(); index++) {
            Map<String, Object> step = asMap(values.get(index));
            Object rawWeight = step.get("setWeight");
            if (!(rawWeight instanceof Number weight)) continue;

            int pauseSeconds = 0;
            if (index + 1 < values.size()) {
                Map<String, Object> next = asMap(values.get(index + 1));
                pauseSeconds = readPauseSeconds(asMap(next.get("pause")).get("duration"));
                if (next.containsKey("pause")) index++;
            }
            result.add(new CanaryStepRequest(weight.intValue(), pauseSeconds));
        }
        return List.copyOf(result);
    }

    private static int readPauseSeconds(Object rawDuration) {
        if (rawDuration instanceof Number number) return Math.max(0, number.intValue());
        if (!(rawDuration instanceof String duration) || duration.isBlank()) return 0;

        try {
            if (duration.matches("\\d+")) return Integer.parseInt(duration);
            if (duration.matches("\\d+s")) return Integer.parseInt(duration.substring(0, duration.length() - 1));
            if (duration.matches("\\d+m")) return Integer.parseInt(duration.substring(0, duration.length() - 1)) * 60;
            if (duration.matches("\\d+h")) return Integer.parseInt(duration.substring(0, duration.length() - 1)) * 3600;
        } catch (NumberFormatException ignored) {
            return 0;
        }
        return 0;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Object value) {
        return value instanceof Map<?, ?> map ? (Map<String, Object>) map : Map.of();
    }

    private static int number(Object value, int fallback) {
        return value instanceof Number number ? number.intValue() : fallback;
    }

    private static String string(Object value) {
        return value == null ? null : value.toString();
    }
}
