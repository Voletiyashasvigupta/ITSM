package com.northstar.registry;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cloud.netflix.eureka.server.EnableEurekaServer;
import org.springframework.core.io.ClassPathResource;

class ServiceRegistrySmokeTest {

    @Test
    void serviceRegistryApplication_declaresEurekaServerAndBootAnnotations() {
        assertTrue(ServiceRegistryApplication.class.isAnnotationPresent(SpringBootApplication.class));
        assertTrue(ServiceRegistryApplication.class.isAnnotationPresent(EnableEurekaServer.class));
    }

    @Test
    void applicationYaml_configuresStandaloneEurekaServerOfflineFromPeers() {
        YamlPropertiesFactoryBean yaml = new YamlPropertiesFactoryBean();
        yaml.setResources(new ClassPathResource("application.yml"));
        var props = yaml.getObject();
        assertNotNull(props);
        assertEquals("service-registry", props.getProperty("spring.application.name"));
        assertEquals("false", props.getProperty("eureka.client.register-with-eureka"));
        assertEquals("false", props.getProperty("eureka.client.fetch-registry"));
        assertEquals("false", props.getProperty("eureka.server.enable-self-preservation"));
    }
}
