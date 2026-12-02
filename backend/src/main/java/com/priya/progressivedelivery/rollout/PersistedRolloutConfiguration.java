package com.priya.progressivedelivery.rollout;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "rollout_configurations")
public class PersistedRolloutConfiguration {
    @Id
    private UUID applicationId;
    @Column(nullable = false, length = 512)
    private String image;
    @Column(nullable = false)
    private int replicas;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private RolloutStrategy strategy;
    @Column(nullable = false, length = 2000)
    private String canarySteps;
    @Column(nullable = false)
    private Instant updatedAt;

    protected PersistedRolloutConfiguration() {}

    public PersistedRolloutConfiguration(UUID applicationId, CreateRolloutRequest request) {
        this.applicationId = applicationId;
        update(request);
    }

    public void update(CreateRolloutRequest request) {
        this.image = request.image();
        this.replicas = request.replicas();
        this.strategy = request.strategy();
        this.canarySteps = request.steps() == null ? "" : request.steps().stream()
                .map(step -> step.weight() + ":" + step.pauseSeconds())
                .collect(java.util.stream.Collectors.joining(","));
        this.updatedAt = Instant.now();
    }

    public UUID getApplicationId() { return applicationId; }
    public String getImage() { return image; }
    public int getReplicas() { return replicas; }
    public RolloutStrategy getStrategy() { return strategy; }
    public String getCanarySteps() { return canarySteps; }
    public Instant getUpdatedAt() { return updatedAt; }
}
