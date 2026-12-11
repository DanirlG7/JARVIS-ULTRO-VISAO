package com.danirlg7.core.persona;

import com.danirlg7.core.finops.Persona;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PersonaProfileRepository extends JpaRepository<PersonaProfile, Long> {

    Optional<PersonaProfile> findBySlug(String slug);

    Optional<PersonaProfile> findByPersonaCode(Persona personaCode);

    List<PersonaProfile> findAllByOrderByIdAsc();
}
