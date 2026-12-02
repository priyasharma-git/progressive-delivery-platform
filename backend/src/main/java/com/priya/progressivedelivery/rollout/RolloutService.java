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

    public RolloutService(ApplicationService applications, RolloutResourceFactory factory,
                          ArgoRolloutClient argo) {
        this.applications = applications;
        this.factory = factory;
        this.argo = argo;
    }

    public RolloutResponse create(UUID applicationId, CreateRolloutRequest request) {
        validatePlan(request);
        ApplicationResponse application = applications.findById(applicationId);
        GenericKubernetesResource manifest = factory.create(
                application.targetDeployment(), application.namespace(), application.name(), request);
        return RolloutResponse.from(argo.create(application.namespace(), manifest));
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

        return RolloutResponse.from(argo.update(application.namespace(), desired));
    }

    public RolloutResponse get(UUID applicationId) {
        ApplicationResponse application = applications.findById(applicationId);
        return RolloutResponse.from(argo.get(
                application.namespace(), application.targetDeployment()));
    }

    public RolloutResponse pause(UUID applicationId) {
        return setPaused(applicationId, true);
    }

    public RolloutResponse resume(UUID applicationId) {
        return setPaused(applicationId, false);
    }

    public RolloutResponse promote(UUID applicationId) {
        ApplicationResponse application = applications.findById(applicationId);
        return RolloutResponse.from(argo.promote(
                application.namespace(), application.targetDeployment(), false));
    }

    public RolloutResponse promoteFull(UUID applicationId) {
        ApplicationResponse application = applications.findById(applicationId);
        return RolloutResponse.from(argo.promote(
                application.namespace(), application.targetDeployment(), true));
    }

    public RolloutResponse abort(UUID applicationId) {
        ApplicationResponse application = applications.findById(applicationId);
        return RolloutResponse.from(argo.abort(
                application.namespace(), application.targetDeployment()));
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

        return RolloutResponse.from(argo.update(application.namespace(), rollout));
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
