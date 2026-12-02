package com.priya.progressivedelivery.rollout;

import io.fabric8.kubernetes.api.model.GenericKubernetesResource;

public interface ArgoRolloutClient {
    GenericKubernetesResource create(String namespace, GenericKubernetesResource rollout);
    GenericKubernetesResource get(String namespace, String name);
    GenericKubernetesResource update(String namespace, GenericKubernetesResource rollout);
}
