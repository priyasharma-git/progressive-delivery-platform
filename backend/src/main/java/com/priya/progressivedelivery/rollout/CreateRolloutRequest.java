package com.priya.progressivedelivery.rollout;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;

public record CreateRolloutRequest(
        @NotBlank @Size(max = 512) String image,
        @Min(1) @Max(10) int replicas,
        List<@Valid CanaryStepRequest> steps,
        RolloutStrategy strategy
) {
    public CreateRolloutRequest {
        strategy = strategy == null ? RolloutStrategy.CANARY : strategy;
    }

    public CreateRolloutRequest(String image, int replicas, List<CanaryStepRequest> steps) {
        this(image, replicas, steps, RolloutStrategy.CANARY);
    }
}
