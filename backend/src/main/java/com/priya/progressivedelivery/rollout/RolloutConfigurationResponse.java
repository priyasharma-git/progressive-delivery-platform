package com.priya.progressivedelivery.rollout;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record RolloutConfigurationResponse(UUID applicationId, String image, int replicas,
                                           RolloutStrategy strategy,
                                           List<CanaryStepRequest> steps, Instant updatedAt) {
    public static RolloutConfigurationResponse from(PersistedRolloutConfiguration config) {
        List<CanaryStepRequest> steps = config.getCanarySteps().isBlank() ? List.of()
                : java.util.Arrays.stream(config.getCanarySteps().split(","))
                .map(pair -> pair.split(":"))
                .map(pair -> new CanaryStepRequest(Integer.parseInt(pair[0]), Integer.parseInt(pair[1])))
                .toList();
        return new RolloutConfigurationResponse(config.getApplicationId(), config.getImage(),
                config.getReplicas(), config.getStrategy(), steps, config.getUpdatedAt());
    }
}
