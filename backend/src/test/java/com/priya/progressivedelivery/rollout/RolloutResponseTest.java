package com.priya.progressivedelivery.rollout;

import io.fabric8.kubernetes.api.model.GenericKubernetesResource;
import io.fabric8.kubernetes.api.model.ObjectMetaBuilder;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

class RolloutResponseTest {

    @Test
    void exposesLiveCanaryImageReplicasAndConfiguredSteps() {
        GenericKubernetesResource resource = rollout(Map.of(
                "replicas", 3,
                "template", Map.of("spec", Map.of("containers",
                        List.of(Map.of("name", "payments", "image", "payments-demo:v2")))),
                "strategy", Map.of("canary", Map.of("steps", List.of(
                        Map.of("setWeight", 25), Map.of("pause", Map.of("duration", "30s")),
                        Map.of("setWeight", 50), Map.of("pause", Map.of("duration", "2m")),
                        Map.of("setWeight", 100), Map.of("pause", Map.of())
                )))
        ));

        RolloutResponse response = RolloutResponse.from(resource);

        assertEquals(3, response.desiredReplicas());
        assertEquals("payments-demo:v2", response.image());
        assertEquals(RolloutStrategy.CANARY, response.strategy());
        assertEquals(List.of(
                new CanaryStepRequest(25, 30),
                new CanaryStepRequest(50, 120),
                new CanaryStepRequest(100, 0)
        ), response.steps());
    }

    @Test
    void exposesBlueGreenStrategyWithoutCanarySteps() {
        GenericKubernetesResource resource = rollout(Map.of(
                "replicas", 2,
                "template", Map.of("spec", Map.of("containers",
                        List.of(Map.of("name", "payments", "image", "payments-demo:v3")))),
                "strategy", Map.of("blueGreen", Map.of(
                        "activeService", "payments-active",
                        "previewService", "payments-preview"
                ))
        ));

        RolloutResponse response = RolloutResponse.from(resource);

        assertEquals(2, response.desiredReplicas());
        assertEquals("payments-demo:v3", response.image());
        assertEquals(RolloutStrategy.BLUE_GREEN, response.strategy());
        assertEquals(List.of(), response.steps());
    }


    @Test
    void exposesAbortedAsTerminalLifecycleEvenWhenPausedConditionRemainsTrue() {
        GenericKubernetesResource resource = rollout(Map.of(
                "replicas", 2,
                "template", Map.of("spec", Map.of("containers",
                        List.of(Map.of("name", "payments", "image", "payments-demo:v2")))),
                "strategy", Map.of("canary", Map.of("steps", List.of(
                        Map.of("setWeight", 25), Map.of("pause", Map.of()),
                        Map.of("setWeight", 50), Map.of("pause", Map.of()),
                        Map.of("setWeight", 100), Map.of("pause", Map.of())
                )))
        ));
        resource.setAdditionalProperty("status", Map.of(
                "phase", "Degraded",
                "abort", true,
                "message", "RolloutAborted: Rollout aborted update to revision 15",
                "conditions", List.of(
                        Map.of("type", "Paused", "status", "True", "reason", "RolloutPaused"),
                        Map.of("type", "Progressing", "status", "False", "reason", "RolloutAborted")
                )
        ));

        RolloutResponse response = RolloutResponse.from(resource);

        assertEquals("Degraded", response.phase());
        assertEquals("ABORTED", response.lifecycleState());
        assertEquals(2, response.desiredReplicas());
    }

    @Test
    void clearedAbortFlagOverridesStaleAbortedCondition() {
        GenericKubernetesResource resource = rollout(Map.of(
                "replicas", 2,
                "template", Map.of("spec", Map.of("containers",
                        List.of(Map.of("name", "payments", "image", "payments-demo:v2")))),
                "strategy", Map.of("canary", Map.of("steps", List.of()))
        ));
        resource.setAdditionalProperty("status", Map.of(
                "phase", "Progressing",
                "abort", false,
                "conditions", List.of(Map.of(
                        "type", "Progressing", "status", "False", "reason", "RolloutAborted"
                ))
        ));

        RolloutResponse response = RolloutResponse.from(resource);

        assertEquals("PROGRESSING", response.lifecycleState());
    }

    private GenericKubernetesResource rollout(Map<String, Object> spec) {
        GenericKubernetesResource resource = new GenericKubernetesResource();
        resource.setMetadata(new ObjectMetaBuilder().withName("payments")
                .withNamespace("production").build());
        resource.setAdditionalProperty("spec", spec);
        resource.setAdditionalProperty("status", Map.of("phase", "Progressing"));
        return resource;
    }
}
