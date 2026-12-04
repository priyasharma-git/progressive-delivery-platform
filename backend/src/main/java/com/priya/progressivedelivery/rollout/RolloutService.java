package com.priya.progressivedelivery.rollout;

import com.priya.progressivedelivery.application.ApplicationResponse;
import com.priya.progressivedelivery.application.ApplicationService;
import io.fabric8.kubernetes.api.model.GenericKubernetesResource;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Service
public class RolloutService {
    private final ApplicationService applications;
    private final RolloutResourceFactory factory;
    private final ArgoRolloutClient argo;
    private final PersistedRolloutConfigurationRepository configurations;
    private final RolloutHistoryRepository history;

    public RolloutService(ApplicationService applications, RolloutResourceFactory factory,
                          ArgoRolloutClient argo,
                          PersistedRolloutConfigurationRepository configurations,
                          RolloutHistoryRepository history) {
        this.applications = applications;
        this.factory = factory;
        this.argo = argo;
        this.configurations = configurations;
        this.history = history;
    }

    public RolloutResponse create(UUID applicationId, CreateRolloutRequest request) {
        validatePlan(request);
        ApplicationResponse application = applications.findById(applicationId);
        GenericKubernetesResource manifest = factory.create(
                application.targetDeployment(), application.namespace(), application.name(), request);
        RolloutResponse response = RolloutResponse.from(argo.create(application.namespace(), manifest));
        saveConfiguration(applicationId, request);
        record(applicationId, application, "CREATE", response);
        return response;
    }

    public RolloutResponse update(UUID applicationId, CreateRolloutRequest request) {
        validatePlan(request);
        ApplicationResponse application = applications.findById(applicationId);

        // Read first so this operation only updates an existing Rollout and retains
        // its Kubernetes metadata, including resourceVersion for optimistic concurrency.
        GenericKubernetesResource existing = argo.get(
                application.namespace(), application.targetDeployment());
        GenericKubernetesResource desired = factory.create(
                application.targetDeployment(), application.namespace(), application.name(), request);
        desired.setMetadata(existing.getMetadata());

        RolloutResponse response = RolloutResponse.from(argo.update(application.namespace(), desired));
        saveConfiguration(applicationId, request);
        record(applicationId, application, "UPDATE", response);
        return response;
    }

    public RolloutResponse get(UUID applicationId) {
        ApplicationResponse application = applications.findById(applicationId);
        GenericKubernetesResource rollout = argo.get(
                application.namespace(), application.targetDeployment());
        Object stableHash = ((Map<?, ?>) rollout.getAdditionalProperties()
                .getOrDefault("status", Map.of())).get("stableRS");
        String stableImage = argo.getReplicaSetImage(application.namespace(),
                stableHash == null ? null : stableHash.toString());
        return RolloutResponse.from(rollout, stableImage);
    }

    public RolloutResponse pause(UUID applicationId) {
        return setPaused(applicationId, true);
    }

    public RolloutResponse resume(UUID applicationId) {
        return setPaused(applicationId, false);
    }

    public RolloutResponse promote(UUID applicationId) {
        ApplicationResponse application = applications.findById(applicationId);
        RolloutResponse response = RolloutResponse.from(argo.promote(
                application.namespace(), application.targetDeployment(), false));
        record(applicationId, application, "PROMOTE", response);
        return response;
    }

    public RolloutResponse promoteFull(UUID applicationId) {
        ApplicationResponse application = applications.findById(applicationId);
        RolloutResponse response = RolloutResponse.from(argo.promote(
                application.namespace(), application.targetDeployment(), true));
        record(applicationId, application, "PROMOTE_FULL", response);
        return response;
    }

    public RolloutResponse abort(UUID applicationId) {
        ApplicationResponse application = applications.findById(applicationId);
        RolloutResponse response = RolloutResponse.from(argo.abort(
                application.namespace(), application.targetDeployment()));
        record(applicationId, application, "ABORT", response);
        return response;
    }

    public RolloutResponse retry(UUID applicationId) {
        ApplicationResponse application = applications.findById(applicationId);
        GenericKubernetesResource current = argo.get(
                application.namespace(), application.targetDeployment());
        Object rawStatus = current.getAdditionalProperties().get("status");
        if (!(rawStatus instanceof Map<?, ?> status) || !Boolean.TRUE.equals(status.get("abort"))) {
            throw new RolloutIntegrationException(
                    org.springframework.http.HttpStatus.CONFLICT,
                    "Only an aborted rollout can be retried");
        }

        RolloutResponse response = RolloutResponse.from(argo.retry(
                application.namespace(), application.targetDeployment()));
        record(applicationId, application, "RETRY", response);
        return response;
    }

    @SuppressWarnings("unchecked")
    private RolloutResponse setPaused(UUID applicationId, boolean paused) {
        ApplicationResponse application = applications.findById(applicationId);
        GenericKubernetesResource rollout = argo.get(
                application.namespace(), application.targetDeployment());

        Object rawSpec = rollout.getAdditionalProperties().get("spec");
        if (!(rawSpec instanceof Map<?, ?> existingSpec)) {
            throw new RolloutIntegrationException(
                    org.springframework.http.HttpStatus.BAD_GATEWAY,
                    "The Argo Rollout resource does not contain a valid spec");
        }

        Map<String, Object> updatedSpec = new LinkedHashMap<>((Map<String, Object>) existingSpec);
        updatedSpec.put("paused", paused);
        rollout.setAdditionalProperty("spec", updatedSpec);

        RolloutResponse response = RolloutResponse.from(argo.update(application.namespace(), rollout));
        record(applicationId, application, paused ? "PAUSE" : "RESUME", response);
        return response;
    }

    public java.util.List<RolloutHistoryResponse> history(UUID applicationId) {
        applications.findById(applicationId);
        return history.findTop100ByApplicationIdOrderByOccurredAtDesc(applicationId).stream()
                .map(RolloutHistoryResponse::from).toList();
    }

    public RolloutConfigurationResponse configuration(UUID applicationId) {
        applications.findById(applicationId);
        return configurations.findById(applicationId).map(RolloutConfigurationResponse::from).orElse(null);
    }

    private void saveConfiguration(UUID applicationId, CreateRolloutRequest request) {
        PersistedRolloutConfiguration config = configurations.findById(applicationId)
                .orElseGet(() -> new PersistedRolloutConfiguration(applicationId, request));
        config.update(request);
        configurations.save(config);
    }

    private void record(UUID applicationId, ApplicationResponse app, String action,
                        RolloutResponse response) {
        history.save(new RolloutHistoryEntry(applicationId, response.name(), app.namespace(),
                action, response.phase(), response.message()));
    }

    private void validatePlan(CreateRolloutRequest request) {
        if (request.strategy() == RolloutStrategy.BLUE_GREEN) {
            return;
        }
        if (request.steps() == null || request.steps().isEmpty()) {
            throw new RolloutIntegrationException(
                    org.springframework.http.HttpStatus.BAD_REQUEST,
                    "Canary strategy requires at least one step");
        }
        validateSteps(request);
    }

    private void validateSteps(CreateRolloutRequest request) {
        int previous = 0;
        for (CanaryStepRequest step : request.steps()) {
            if (step.weight() <= previous) {
                throw new RolloutIntegrationException(
                        org.springframework.http.HttpStatus.BAD_REQUEST,
                        "Canary weights must be strictly increasing");
            }
            previous = step.weight();
        }
        if (previous != 100) {
            throw new RolloutIntegrationException(
                    org.springframework.http.HttpStatus.BAD_REQUEST,
                    "The final canary step must reach 100 percent");
        }
    }
}
