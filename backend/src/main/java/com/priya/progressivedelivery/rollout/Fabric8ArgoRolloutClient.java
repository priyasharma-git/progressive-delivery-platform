package com.priya.progressivedelivery.rollout;

import io.fabric8.kubernetes.api.model.GenericKubernetesResource;
import io.fabric8.kubernetes.client.KubernetesClient;
import io.fabric8.kubernetes.client.KubernetesClientException;
import io.fabric8.kubernetes.client.dsl.base.CustomResourceDefinitionContext;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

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
}
