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
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RolloutServiceTest {
    @Mock ApplicationService applications;
    @Mock RolloutResourceFactory factory;
    @Mock ArgoRolloutClient argo;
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
