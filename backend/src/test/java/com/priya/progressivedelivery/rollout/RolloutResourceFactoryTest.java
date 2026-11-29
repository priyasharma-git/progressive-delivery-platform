package com.priya.progressivedelivery.rollout;

import io.fabric8.kubernetes.api.model.GenericKubernetesResource;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

class RolloutResourceFactoryTest {
    @SuppressWarnings("unchecked")
    @Test
    void buildsArgoRolloutManifestWithSeparateWeightAndPauseSteps() {
        var request = new CreateRolloutRequest("nginx:1.27", 3, List.of(
                new CanaryStepRequest(20, 30),
                new CanaryStepRequest(50, 60),
                new CanaryStepRequest(100, 30)));
        GenericKubernetesResource resource = new RolloutResourceFactory()
                .create("payments", "staging", "payments-api", request);

        assertEquals("argoproj.io/v1alpha1", resource.getApiVersion());
        assertEquals("Rollout", resource.getKind());
        Map<String, Object> spec = (Map<String, Object>) resource.getAdditionalProperties().get("spec");
        assertEquals(3, spec.get("replicas"));
        Map<String, Object> strategy = (Map<String, Object>) spec.get("strategy");
        Map<String, Object> canary = (Map<String, Object>) strategy.get("canary");
        List<Map<String, Object>> steps = (List<Map<String, Object>>) canary.get("steps");
        assertEquals(6, steps.size());
        assertEquals(20, steps.get(0).get("setWeight"));
        assertEquals("30s", ((Map<String, Object>) steps.get(1).get("pause")).get("duration"));
        assertEquals(100, steps.get(4).get("setWeight"));
    }
}
