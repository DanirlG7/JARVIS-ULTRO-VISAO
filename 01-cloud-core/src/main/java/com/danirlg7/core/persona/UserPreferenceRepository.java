package com.danirlg7.core.persona;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserPreferenceRepository extends JpaRepository<UserPreference, Long> {

    Optional<UserPreference> findByPrefKey(String prefKey);

    List<UserPreference> findByActiveTrueOrderByConfidenceDescReinforcementCountDescUpdatedAtDesc();

    List<UserPreference> findAllByOrderByActiveDescConfidenceDescUpdatedAtDesc();
}
