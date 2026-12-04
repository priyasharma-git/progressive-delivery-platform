package com.priya.progressivedelivery.rollout;

import com.priya.progressivedelivery.application.ApplicationResponse;
import com.priya.progressivedelivery.application.ApplicationService;
import io.fabric8.kubernetes.api.model.GenericKubernetesResource;
import io.fabric8.kubernetes.api.model.ObjectMetaBuilder;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RolloutServiceTest {
    @Mock ApplicationService applications;
    @Mock RolloutResourceFactory factory;
    @Mock ArgoRolloutClient argo;
    @Mock PersistedRolloutConfigurationRepository configurations;
    @Mock RolloutHistoryRepository history;
    @InjectMocks RolloutService service;

    @Test
    void rejectsCanaryPlanThatDoesNotReachFullWeightBeforeCallingKubernetes() {
        var request = new CreateRolloutRequest("nginx:1.27", 2,
                List.of(new CanaryStepRequest(50, 20)));
        assertThrows(RolloutIntegrationException.class,
                () -> service.create(UUID.randomUUID(), request));
        verifyNoInteractions(argo);
    }

    @Test
    void createsResourceInRegisteredApplicationNamespace() {
        UUID id = UUID.randomUUID();
        var application = new ApplicationResponse(id, "payments-api", "staging",
                "payments", Instant.now());
        var request = new CreateRolloutRequest("nginx:1.27", 2,
                List.of(new CanaryStepRequest(50, 20), new CanaryStepRequest(100, 20)));
        var manifest = new GenericKubernetesResource();
        var created = new GenericKubernetesResource();
        created.setMetadata(new ObjectMetaBuilder().withName("payments")
                .withNamespace("staging").build());
        when(applications.findById(id)).thenReturn(application);
        when(factory.create("payments", "staging", "payments-api", request)).thenReturn(manifest);
        when(argo.create("staging", manifest)).thenReturn(created);

        service.create(id, request);

        verify(argo).create("staging", manifest);
    }

    @Test
    void returnsStableReplicaSetImageSeparatelyFromAbortedCandidateImage() {
        UUID id = UUID.randomUUID();
        var application = new ApplicationResponse(id, "payments-api", "production",
                "payments", Instant.now());
        var rollout = new GenericKubernetesResource();
        rollout.setMetadata(new ObjectMetaBuilder().withName("payments")
                .withNamespace("production").build());
        rollout.setAdditionalProperty("spec", Map.of("replicas", 2,
                "template", Map.of("spec", Map.of("containers",
                        List.of(Map.of("name", "payments", "image", "payments-demo:v2"))))));
        rollout.setAdditionalProperty("status", Map.of("phase", "Degraded",
                "abort", true, "stableRS", "64cd677448"));
        when(applications.findById(id)).thenReturn(application);
        when(argo.get("production", "payments")).thenReturn(rollout);
        when(argo.getReplicaSetImage("production", "64cd677448"))
                .thenReturn("payments-demo:v1");

        RolloutResponse response = service.get(id);

        org.junit.jupiter.api.Assertions.assertEquals("payments-demo:v2", response.image());
        org.junit.jupiter.api.Assertions.assertEquals("payments-demo:v1", response.stableImage());
        verify(argo).getReplicaSetImage("production", "64cd677448");
    }

    @Test
    void pausesExistingRolloutWithoutReplacingItsOtherSpecFields() {
        UUID id = UUID.randomUUID();
        var application = new ApplicationResponse(id, "payments-api", "staging",
                "payments", Instant.now());
        var rollout = new GenericKubernetesResource();
        rollout.setMetadata(new ObjectMetaBuilder().withName("payments")
                .withNamespace("staging").withResourceVersion("42").build());
        rollout.setAdditionalProperty("spec", new java.util.LinkedHashMap<>(Map.of(
                "replicas", 2,
                "strategy", Map.of("canary", Map.of("steps", List.of(Map.of("setWeight", 25))))
        )));
        when(applications.findById(id)).thenReturn(application);
        when(argo.get("staging", "payments")).thenReturn(rollout);
        when(argo.update("staging", rollout)).thenReturn(rollout);

        service.pause(id);

        Map<?, ?> updatedSpec = (Map<?, ?>) rollout.getAdditionalProperties().get("spec");
        assertSame(Boolean.TRUE, updatedSpec.get("paused"));
        org.junit.jupiter.api.Assertions.assertEquals(2, updatedSpec.get("replicas"));
        verify(argo).update("staging", rollout);
    }

    @Test
    void resumesExistingRolloutByClearingPausedFlag() {
        UUID id = UUID.randomUUID();
        var application = new ApplicationResponse(id, "payments-api", "staging",
                "payments", Instant.now());
        var rollout = new GenericKubernetesResource();
        rollout.setMetadata(new ObjectMetaBuilder().withName("payments")
                .withNamespace("staging").withResourceVersion("42").build());
        rollout.setAdditionalProperty("spec", new java.util.LinkedHashMap<>(Map.of(
                "replicas", 2, "paused", true
        )));
        when(applications.findById(id)).thenReturn(application);
        when(argo.get("staging", "payments")).thenReturn(rollout);
        when(argo.update("staging", rollout)).thenReturn(rollout);

        service.resume(id);

        Map<?, ?> updatedSpec = (Map<?, ?>) rollout.getAdditionalProperties().get("spec");
        org.junit.jupiter.api.Assertions.assertEquals(Boolean.FALSE, updatedSpec.get("paused"));
        verify(argo).update("staging", rollout);
    }

    @Test
    void promotesByClearingPauseConditionsOnStatusSubresource() {
        UUID id = UUID.randomUUID();
        var application = new ApplicationResponse(id, "payments-api", "staging",
                "payments", Instant.now());
        var rollout = new GenericKubernetesResource();
        rollout.setMetadata(new ObjectMetaBuilder().withName("payments").build());
        var updated = new GenericKubernetesResource();
        updated.setMetadata(new ObjectMetaBuilder().withName("payments")
                .withNamespace("staging").build());
        updated.setMetadata(new ObjectMetaBuilder().withName("payments")
                .withNamespace("staging").build());
        updated.setMetadata(new ObjectMetaBuilder().withName("payments")
                .withNamespace("staging").build());
        when(applications.findById(id)).thenReturn(application);
        when(argo.promote("staging", "payments", false)).thenReturn(updated);

        service.promote(id);

        verify(argo).promote("staging", "payments", false);
    }

    @Test
    void fullyPromotesBySkippingRemainingSteps() {
        UUID id = UUID.randomUUID();
        var application = new ApplicationResponse(id, "payments-api", "staging",
                "payments", Instant.now());
        var updated = new GenericKubernetesResource();
        updated.setMetadata(new ObjectMetaBuilder().withName("payments")
                .withNamespace("staging").build());
        when(applications.findById(id)).thenReturn(application);
        when(argo.promote("staging", "payments", true)).thenReturn(updated);

        service.promoteFull(id);

        verify(argo).promote("staging", "payments", true);
    }

    @Test
    void abortsRolloutThroughStatusSubresource() {
        UUID id = UUID.randomUUID();
        var application = new ApplicationResponse(id, "payments-api", "staging",
                "payments", Instant.now());
        var updated = new GenericKubernetesResource();
        updated.setMetadata(new ObjectMetaBuilder().withName("payments")
                .withNamespace("staging").build());
        when(applications.findById(id)).thenReturn(application);
        when(argo.abort("staging", "payments")).thenReturn(updated);

        service.abort(id);

        verify(argo).abort("staging", "payments");
    }

    @Test
    void retriesOnlyAnAbortedRolloutAndRecordsTheAction() {
        UUID id = UUID.randomUUID();
        var application = new ApplicationResponse(id, "payments-api", "production",
                "payments", Instant.now());
        var current = new GenericKubernetesResource();
        current.setMetadata(new ObjectMetaBuilder().withName("payments")
                .withNamespace("production").build());
        current.setAdditionalProperty("status", Map.of("abort", true));
        var retried = new GenericKubernetesResource();
        retried.setMetadata(new ObjectMetaBuilder().withName("payments")
                .withNamespace("production").build());
        when(applications.findById(id)).thenReturn(application);
        when(argo.get("production", "payments")).thenReturn(current);
        when(argo.retry("production", "payments")).thenReturn(retried);

        service.retry(id);

        verify(argo).retry("production", "payments");
        verify(history).save(argThat(entry -> "RETRY".equals(entry.getAction())));
    }

    @Test
    void rejectsRetryWhenRolloutIsNotAborted() {
        UUID id = UUID.randomUUID();
        var application = new ApplicationResponse(id, "payments-api", "production",
                "payments", Instant.now());
        var current = new GenericKubernetesResource();
        current.setAdditionalProperty("status", Map.of("abort", false));
        when(applications.findById(id)).thenReturn(application);
        when(argo.get("production", "payments")).thenReturn(current);

        assertThrows(RolloutIntegrationException.class, () -> service.retry(id));

        verify(argo, never()).retry(anyString(), anyString());
    }

    @Test
    void updatesExistingRolloutAndPreservesItsKubernetesMetadata() {
        UUID id = UUID.randomUUID();
        var application = new ApplicationResponse(id, "payments-api", "staging",
                "payments", Instant.now());
        var request = new CreateRolloutRequest("nginx:1.28", 2,
                List.of(new CanaryStepRequest(25, 10), new CanaryStepRequest(50, 10),
                        new CanaryStepRequest(100, 10)));
        var existing = new GenericKubernetesResource();
        existing.setMetadata(new ObjectMetaBuilder().withName("payments")
                .withNamespace("staging").withResourceVersion("42").build());
        var desired = new GenericKubernetesResource();
        var updated = new GenericKubernetesResource();
        updated.setMetadata(new ObjectMetaBuilder().withName("payments")
                .withNamespace("staging").withResourceVersion("43").build());

        when(applications.findById(id)).thenReturn(application);
        when(argo.get("staging", "payments")).thenReturn(existing);
        when(factory.create("payments", "staging", "payments-api", request)).thenReturn(desired);
        when(argo.update("staging", desired)).thenReturn(updated);

        service.update(id, request);

        assertSame(existing.getMetadata(), desired.getMetadata());
        verify(argo).update("staging", desired);
    }
}
