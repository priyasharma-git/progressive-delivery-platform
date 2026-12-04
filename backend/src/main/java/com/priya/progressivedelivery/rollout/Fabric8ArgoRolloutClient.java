package com.priya.progressivedelivery.rollout;

import io.fabric8.kubernetes.api.model.GenericKubernetesResource;
import io.fabric8.kubernetes.client.KubernetesClient;
import io.fabric8.kubernetes.client.KubernetesClientException;
import io.fabric8.kubernetes.client.dsl.base.CustomResourceDefinitionContext;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;

@Component
public class Fabric8ArgoRolloutClient implements ArgoRolloutClient {
    private static final CustomResourceDefinitionContext CONTEXT =
            new CustomResourceDefinitionContext.Builder()
                    .withGroup("argoproj.io").withVersion("v1alpha1")
                    .withPlural("rollouts").withScope("Namespaced").build();

    private final KubernetesClient client;

    public Fabric8ArgoRolloutClient(KubernetesClient client) {
        this.client = client;
    }

    @Override
    public GenericKubernetesResource create(String namespace, GenericKubernetesResource rollout) {
        try {
            return client.genericKubernetesResources(CONTEXT).inNamespace(namespace)
                    .resource(rollout).create();
        } catch (KubernetesClientException ex) {
            if (ex.getCode() == 409) {
                throw new RolloutIntegrationException(HttpStatus.CONFLICT,
                        "A Rollout with this target name already exists in namespace " + namespace, ex);
            }
            throw new RolloutIntegrationException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Kubernetes API could not create the Argo Rollout", ex);
        }
    }

    @Override
    public GenericKubernetesResource get(String namespace, String name) {
        try {
            GenericKubernetesResource result = client.genericKubernetesResources(CONTEXT)
                    .inNamespace(namespace).withName(name).get();
            if (result == null) {
                throw new RolloutIntegrationException(HttpStatus.NOT_FOUND,
                        "Rollout '" + name + "' was not found in namespace '" + namespace + "'");
            }
            return result;
        } catch (KubernetesClientException ex) {
            if (ex.getCode() == 404) {
                throw new RolloutIntegrationException(HttpStatus.NOT_FOUND,
                        "Rollout '" + name + "' was not found in namespace '" + namespace + "'", ex);
            }
            throw new RolloutIntegrationException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Kubernetes API could not read the Argo Rollout", ex);
        }
    }

    @Override
    public String getReplicaSetImage(String namespace, String podTemplateHash) {
        if (podTemplateHash == null || podTemplateHash.isBlank()) return null;
        try {
            var replicaSets = client.apps().replicaSets().inNamespace(namespace)
                    .withLabel("rollouts-pod-template-hash", podTemplateHash)
                    .list().getItems();
            if (replicaSets == null || replicaSets.isEmpty()
                    || replicaSets.get(0).getSpec() == null
                    || replicaSets.get(0).getSpec().getTemplate() == null
                    || replicaSets.get(0).getSpec().getTemplate().getSpec() == null) {
                return null;
            }
            var containers = replicaSets.get(0).getSpec().getTemplate().getSpec().getContainers();
            return containers == null || containers.isEmpty() ? null : containers.get(0).getImage();
        } catch (KubernetesClientException ex) {
            throw new RolloutIntegrationException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Kubernetes API could not read the stable ReplicaSet image", ex);
        }
    }

    @Override
    public GenericKubernetesResource update(String namespace, GenericKubernetesResource rollout) {
        String name = rollout.getMetadata().getName();
        try {
            return client.genericKubernetesResources(CONTEXT).inNamespace(namespace)
                    .resource(rollout).update();
        } catch (KubernetesClientException ex) {
            if (ex.getCode() == 404) {
                throw new RolloutIntegrationException(HttpStatus.NOT_FOUND,
                        "Rollout '" + name + "' was not found in namespace '" + namespace + "'", ex);
            }
            if (ex.getCode() == 409) {
                throw new RolloutIntegrationException(HttpStatus.CONFLICT,
                        "Rollout '" + name + "' changed while the update was being applied; read the latest version and retry",
                        ex);
            }
            throw new RolloutIntegrationException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Kubernetes API could not update the Argo Rollout", ex);
        }
    }

    @Override
    public GenericKubernetesResource promote(String namespace, String name, boolean full) {
        return updateStatus(namespace, name, status -> {
            if (full) {
                status.put("promoteFull", true);
            } else {
                // A normal promotion approves the current timed or indefinite pause step.
                status.remove("pauseConditions");
            }
        }, "promote");
    }

    @Override
    public GenericKubernetesResource abort(String namespace, String name) {
        return updateStatus(namespace, name, status -> status.put("abort", true), "abort");
    }

    @Override
    public GenericKubernetesResource retry(String namespace, String name) {
        // Match "kubectl argo rollouts retry rollout": clear only the abort flag
        // through the status subresource so the desired pod template is unchanged.
        return updateStatus(namespace, name, status -> status.put("abort", false), "retry");
    }

    @SuppressWarnings("unchecked")
    private GenericKubernetesResource updateStatus(
            String namespace, String name,
            java.util.function.Consumer<Map<String, Object>> mutation,
            String action) {
        GenericKubernetesResource rollout = get(namespace, name);
        Object rawStatus = rollout.getAdditionalProperties().get("status");
        Map<String, Object> status = rawStatus instanceof Map<?, ?>
                ? new LinkedHashMap<>((Map<String, Object>) rawStatus)
                : new LinkedHashMap<>();
        mutation.accept(status);
        rollout.setAdditionalProperty("status", status);

        try {
            // Argo's promote and abort actions are status-subresource operations.
            return client.genericKubernetesResources(CONTEXT).inNamespace(namespace)
                    .resource(rollout).updateStatus();
        } catch (KubernetesClientException ex) {
            if (ex.getCode() == 404) {
                throw new RolloutIntegrationException(HttpStatus.NOT_FOUND,
                        "Rollout '" + name + "' was not found in namespace '" + namespace + "'", ex);
            }
            if (ex.getCode() == 409) {
                throw new RolloutIntegrationException(HttpStatus.CONFLICT,
                        "Rollout '" + name + "' changed while the " + action
                                + " action was being applied; read the latest version and retry", ex);
            }
            throw new RolloutIntegrationException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Kubernetes API could not " + action + " the Argo Rollout", ex);
        }
    }
}
