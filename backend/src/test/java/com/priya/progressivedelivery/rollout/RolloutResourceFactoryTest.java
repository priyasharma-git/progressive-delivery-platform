package com.priya.progressivedelivery.rollout;

import io.fabric8.kubernetes.api.model.GenericKubernetesResource;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

class RolloutResourceFactoryTest {

    @SuppressWarnings("unchecked")
    @Test
    void buildsBlueGreenManifestWithManualPromotionAndActivePreviewServices() {
        var request = new CreateRolloutRequest("demo:v2", 3, null, RolloutStrategy.BLUE_GREEN);
        GenericKubernetesResource resource = new RolloutResourceFactory()
                .create("payments", "staging", "payments-api", request);
        Map<String, Object> spec = (Map<String, Object>) resource.getAdditionalProperties().get("spec");
        Map<String, Object> strategy = (Map<String, Object>) spec.get("strategy");
        Map<String, Object> blueGreen = (Map<String, Object>) strategy.get("blueGreen");
        assertEquals("payments-active", blueGreen.get("activeService"));
        assertEquals("payments-preview", blueGreen.get("previewService"));
        assertEquals(Boolean.FALSE, blueGreen.get("autoPromotionEnabled"));
        assertEquals(3, blueGreen.get("previewReplicaCount"));
    }

    @SuppressWarnings("unchecked")
    @Test
    void buildsArgoRolloutManifestWithSeparateWeightAndPauseStepsAndTraefikRouting() {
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
        assertEquals("payments-stable", canary.get("stableService"));
        assertEquals("payments-canary", canary.get("canaryService"));
        Map<String, Object> trafficRouting = (Map<String, Object>) canary.get("trafficRouting");
        Map<String, Object> traefik = (Map<String, Object>) trafficRouting.get("traefik");
        assertEquals("payments-traffic", traefik.get("weightedTraefikServiceName"));
        List<Map<String, Object>> steps = (List<Map<String, Object>>) canary.get("steps");
        assertEquals(6, steps.size());
        assertEquals(20, steps.get(0).get("setWeight"));
        assertEquals("30s", ((Map<String, Object>) steps.get(1).get("pause")).get("duration"));
        assertEquals(100, steps.get(4).get("setWeight"));
    }
}
