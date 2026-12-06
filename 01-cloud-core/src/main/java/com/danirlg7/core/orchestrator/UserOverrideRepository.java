package com.danirlg7.core.orchestrator;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface UserOverrideRepository extends JpaRepository<UserOverride, Long> {
    List<UserOverride> findTop5ByOrderByCreatedAtDesc();

    List<UserOverride> findTop20ByOrderByCreatedAtDescIdDesc();
}
