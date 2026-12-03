package com.danirlg7.core.finops;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface AiProviderPoolRepository extends JpaRepository<AiProviderPool, Integer> {
    Optional<AiProviderPool> findByProviderName(String providerName);
}
