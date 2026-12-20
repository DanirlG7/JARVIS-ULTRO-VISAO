package com.danirlg7.core.watcher;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Dados pessoais do candidato injetados exclusivamente por variaveis de ambiente
 * (CANDIDATE_*), mantendo PII fora do repositorio Git publico (trava 5).
 * Valores vazios jamais derrubam o boot (trava 2).
 */
@ConfigurationProperties(prefix = "app.candidate")
public class CandidateProperties {

    private String name = "";
    private String phone = "";
    private String email = "";
    private String location = "";
    private String linkedinUrl = "";
    private String githubUrl = "";

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name != null ? name : "";
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone != null ? phone : "";
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email != null ? email : "";
    }

    public String getLocation() {
        return location;
    }

    public void setLocation(String location) {
        this.location = location != null ? location : "";
    }

    public String getLinkedinUrl() {
        return linkedinUrl;
    }

    public void setLinkedinUrl(String linkedinUrl) {
        this.linkedinUrl = linkedinUrl != null ? linkedinUrl : "";
    }

    public String getGithubUrl() {
        return githubUrl;
    }

    public void setGithubUrl(String githubUrl) {
        this.githubUrl = githubUrl != null ? githubUrl : "";
    }

    public boolean isConfigured() {
        return !name.isBlank() && (!email.isBlank() || !phone.isBlank());
    }
}
