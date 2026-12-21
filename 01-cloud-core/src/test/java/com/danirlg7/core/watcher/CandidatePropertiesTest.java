package com.danirlg7.core.watcher;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class CandidatePropertiesTest {

    @Test
    void emptyDefaultsAreSafeAndNotConfigured() {
        CandidateProperties props = new CandidateProperties();
        assertThat(props.getName()).isEmpty();
        assertThat(props.getPhone()).isEmpty();
        assertThat(props.getEmail()).isEmpty();
        assertThat(props.getLocation()).isEmpty();
        assertThat(props.getLinkedinUrl()).isEmpty();
        assertThat(props.getGithubUrl()).isEmpty();
        assertThat(props.isConfigured()).isFalse();
    }

    @Test
    void configuredRequiresNameAndEmailOrPhone() {
        CandidateProperties props = new CandidateProperties();
        props.setName("Daniel");
        assertThat(props.isConfigured()).isFalse();

        props.setEmail("daniel@example.com");
        assertThat(props.isConfigured()).isTrue();

        props.setEmail(null);
        props.setPhone("65999999999");
        assertThat(props.isConfigured()).isTrue();
    }
}
