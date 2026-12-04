package com.priya.progressivedelivery.rollout;

import io.fabric8.kubernetes.api.model.GenericKubernetesResource;

public interface ArgoRolloutClient {
    GenericKubernetesResource create(String namespace, GenericKubernetesResource rollout);
    GenericKubernetesResource get(String namespace, String name);
    String getReplicaSetImage(String namespace, String podTemplateHash);
    GenericKubernetesResource update(String namespace, GenericKubernetesResource rollout);
    GenericKubernetesResource promote(String namespace, String name, boolean full);
    GenericKubernetesResource abort(String namespace, String name);
    GenericKubernetesResource retry(String namespace, String name);
}
