package com.priya.progressivedelivery.application;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ApplicationRepository extends JpaRepository<Application, UUID> {

    boolean existsByNameAndNamespace(String name, String namespace);

    List<Application> findAllByOrderByCreatedAtDesc();
}
