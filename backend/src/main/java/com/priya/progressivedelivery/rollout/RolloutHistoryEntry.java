package com.priya.progressivedelivery.rollout;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "rollout_history")
public class RolloutHistoryEntry {
    @Id
    private UUID id;
    @Column(nullable = false)
    private UUID applicationId;
    @Column(nullable = false, length = 63)
    private String rolloutName;
    @Column(nullable = false, length = 63)
    private String namespace;
    @Column(nullable = false, length = 32)
    private String action;
    @Column(length = 32)
    private String phase;
    @Column(length = 2000)
    private String message;
    @Column(nullable = false)
    private Instant occurredAt;

    protected RolloutHistoryEntry() {}

    public RolloutHistoryEntry(UUID applicationId, String rolloutName, String namespace,
                               String action, String phase, String message) {
        this.id = UUID.randomUUID();
        this.applicationId = applicationId;
        this.rolloutName = rolloutName;
        this.namespace = namespace;
        this.action = action;
        this.phase = phase;
        this.message = message;
        this.occurredAt = Instant.now();
    }

    public UUID getId() { return id; }
    public UUID getApplicationId() { return applicationId; }
    public String getRolloutName() { return rolloutName; }
    public String getNamespace() { return namespace; }
    public String getAction() { return action; }
    public String getPhase() { return phase; }
    public String getMessage() { return message; }
    public Instant getOccurredAt() { return occurredAt; }
}
