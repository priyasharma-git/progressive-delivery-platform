package com.priya.progressivedelivery.application;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(
        name = "applications",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_application_name_namespace",
                columnNames = {"name", "namespace"}
        )
)
public class Application {

    @Id
    private UUID id;

    @Column(nullable = false, length = 63)
    private String name;

    @Column(nullable = false, length = 63)
    private String namespace;

    @Column(name = "target_deployment", nullable = false, length = 63)
    private String targetDeployment;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected Application() {
        // Required by JPA.
    }

    public Application(String name, String namespace, String targetDeployment) {
        this.id = UUID.randomUUID();
        this.name = name;
        this.namespace = namespace;
        this.targetDeployment = targetDeployment;
    }

    @PrePersist
    void setCreatedAt() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    public UUID getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getNamespace() {
        return namespace;
    }

    public String getTargetDeployment() {
        return targetDeployment;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
