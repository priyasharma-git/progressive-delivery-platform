package com.priya.progressivedelivery.rollout;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;

public interface PersistedRolloutConfigurationRepository
        extends JpaRepository<PersistedRolloutConfiguration, UUID> {
}
