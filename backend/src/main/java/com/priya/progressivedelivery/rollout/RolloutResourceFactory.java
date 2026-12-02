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
        // Argo Rollouts models each setWeight and pause as a separate RolloutStep.
        List<Map<String, Object>> steps = new ArrayList<>();
        for (CanaryStepRequest step : request.steps()) {
            steps.add(Map.of("setWeight", step.weight()));
            steps.add(Map.of("pause", Map.of("duration", step.pauseSeconds() + "s")));
        }

        Map<String, Object> container = Map.of(
                "name", appLabel,
                "image", request.image(),
                "ports", List.of(Map.of("name", "http", "containerPort", 8080))
        );
        Map<String, Object> template = Map.of(
                "metadata", Map.of("labels", Map.of("app", appLabel)),
                "spec", Map.of("containers", List.of(container))
        );
        Map<String, Object> spec = new LinkedHashMap<>();
        spec.put("replicas", request.replicas());
        spec.put("selector", Map.of("matchLabels", Map.of("app", appLabel)));
        spec.put("template", template);
        spec.put("strategy", Map.of("canary", Map.of("steps", steps)));

        GenericKubernetesResource resource = new GenericKubernetesResource();
        resource.setApiVersion("argoproj.io/v1alpha1");
        resource.setKind("Rollout");
        resource.setMetadata(new ObjectMetaBuilder().withName(name).withNamespace(namespace)
                .addToLabels("app.kubernetes.io/managed-by", "progressive-delivery-control-plane")
                .build());
        resource.setAdditionalProperty("spec", spec);
        return resource;
    }
}
