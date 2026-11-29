package com.priya.progressivedelivery.config;

import io.fabric8.kubernetes.client.KubernetesClient;
import io.fabric8.kubernetes.client.KubernetesClientBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class KubernetesConfiguration {
    @Bean(destroyMethod = "close")
    KubernetesClient kubernetesClient() {
        // Uses ~/.kube/config locally and the pod service account when running in Kubernetes.
        return new KubernetesClientBuilder().build();
    }
}
