package com.priya.progressivedelivery.rollout;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

public record CanaryStepRequest(@Min(1) @Max(100) int weight,
                                @Min(1) @Max(3600) int pauseSeconds) {}
