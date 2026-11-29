package com.priya.progressivedelivery.rollout;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;

public record CreateRolloutRequest(
        @NotBlank @Size(max = 512) String image,
        @Min(1) @Max(10) int replicas,
        @NotEmpty @Size(max = 10) List<@Valid CanaryStepRequest> steps
) {}
