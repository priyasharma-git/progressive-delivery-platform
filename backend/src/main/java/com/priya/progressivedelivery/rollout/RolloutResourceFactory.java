package com.priya.progressivedelivery.rollout;

import io.fabric8.kubernetes.api.model.GenericKubernetesResource;
import io.fabric8.kubernetes.api.model.ObjectMetaBuilder;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Component
public class RolloutResourceFactory {
    public GenericKubernetesResource create(String name, String namespace, String appLabel,
                                            CreateRolloutRequest request) {
        Map<String, Object> container = Map.of(
                "name", appLabel,
                "image", request.image(),
                "ports", List.of(Map.of("name", "http", "containerPort", 80))
        );
        Map<String, Object> template = Map.of(
                "metadata", Map.of("labels", Map.of("app", appLabel)),
                "spec", Map.of("containers", List.of(container))
        );

        Map<String, Object> strategy = request.strategy() == RolloutStrategy.BLUE_GREEN
                ? blueGreenStrategy(name, request.replicas())
                : canaryStrategy(name, request.steps());

        Map<String, Object> spec = new LinkedHashMap<>();
        spec.put("replicas", request.replicas());
        spec.put("selector", Map.of("matchLabels", Map.of("app", appLabel)));
        spec.put("template", template);
        spec.put("strategy", strategy);

        GenericKubernetesResource resource = new GenericKubernetesResource();
        resource.setApiVersion("argoproj.io/v1alpha1");
        resource.setKind("Rollout");
        resource.setMetadata(new ObjectMetaBuilder().withName(name).withNamespace(namespace)
                .addToLabels("app.kubernetes.io/managed-by", "progressive-delivery-control-plane")
                .build());
        resource.setAdditionalProperty("spec", spec);
        return resource;
    }

    private Map<String, Object> canaryStrategy(String name, List<CanaryStepRequest> requestedSteps) {
        List<Map<String, Object>> steps = new ArrayList<>();
        for (CanaryStepRequest step : requestedSteps) {
            steps.add(Map.of("setWeight", step.weight()));
            steps.add(step.pauseSeconds() == 0
                    ? Map.of("pause", Map.of())
                    : Map.of("pause", Map.of("duration", step.pauseSeconds() + "s")));
        }

        Map<String, Object> canary = new LinkedHashMap<>();
        canary.put("stableService", name + "-stable");
        canary.put("canaryService", name + "-canary");
        canary.put("trafficRouting", Map.of("traefik",
                Map.of("weightedTraefikServiceName", name + "-traffic")));
        canary.put("steps", steps);
        return Map.of("canary", canary);
    }

    private Map<String, Object> blueGreenStrategy(String name, int replicas) {
        Map<String, Object> blueGreen = new LinkedHashMap<>();
        blueGreen.put("activeService", name + "-active");
        blueGreen.put("previewService", name + "-preview");
        blueGreen.put("autoPromotionEnabled", false);
        blueGreen.put("previewReplicaCount", replicas);
        return Map.of("blueGreen", blueGreen);
    }
}
