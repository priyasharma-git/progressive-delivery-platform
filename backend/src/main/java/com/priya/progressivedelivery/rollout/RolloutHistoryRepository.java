package com.priya.progressivedelivery.rollout;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface RolloutHistoryRepository extends JpaRepository<RolloutHistoryEntry, UUID> {
    List<RolloutHistoryEntry> findTop100ByApplicationIdOrderByOccurredAtDesc(UUID applicationId);
}
