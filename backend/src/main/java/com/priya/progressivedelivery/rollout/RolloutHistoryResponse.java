package com.priya.progressivedelivery.rollout;

import java.time.Instant;
import java.util.UUID;

public record RolloutHistoryResponse(UUID id, String rolloutName, String namespace,
                                     String action, String phase, String message, Instant occurredAt) {
    public static RolloutHistoryResponse from(RolloutHistoryEntry entry) {
        return new RolloutHistoryResponse(entry.getId(), entry.getRolloutName(), entry.getNamespace(),
                entry.getAction(), entry.getPhase(), entry.getMessage(), entry.getOccurredAt());
    }
}
