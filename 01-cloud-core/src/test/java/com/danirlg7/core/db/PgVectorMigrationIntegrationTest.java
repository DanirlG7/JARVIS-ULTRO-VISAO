package com.danirlg7.core.db;

import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Valida migracoes Flyway (V1..V4), ddl-auto=validate, pgvector (<=>) e pg_try_advisory_xact_lock
 * em PostgreSQL real com imagem pgvector de versao fixa (travas 7, 10, 12 e 16).
 * Ignorado automaticamente em ambientes sem Docker daemon disponivel.
 */
@Tag("pg")
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "spring.flyway.enabled=true",
        "spring.flyway.baseline-on-migrate=false",
        "spring.jpa.hibernate.ddl-auto=validate",
        "app.scheduler.enabled=false",
        "app.telegram.enabled=false",
        "app.telegram.polling-enabled=false",
        "app.security.jwt-secret=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        "app.security.worker-api-key=test-worker-api-key-0123456789abcdef",
        "app.security.admin-user=test-admin",
        "app.security.admin-password-hash=$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy"
})
class PgVectorMigrationIntegrationTest {

    private static final DockerImageName PGVECTOR_IMAGE =
            DockerImageName.parse("pgvector/pgvector:0.8.7-pg16")
                    .asCompatibleSubstituteFor("postgres");

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(PGVECTOR_IMAGE)
            .withDatabaseName("jarvis_ultron_test")
            .withUsername("jarvis")
            .withPassword("jarvis_test");

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> postgres.getJdbcUrl() + "?prepareThreshold=0");
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        registry.add("spring.flyway.url", postgres::getJdbcUrl);
        registry.add("spring.flyway.user", postgres::getUsername);
        registry.add("spring.flyway.password", postgres::getPassword);
    }

    @Autowired
    JdbcTemplate jdbcTemplate;

    @Test
    void flywayPgVectorCosineDistanceAndAdvisoryLockWork() {
        Double dist = jdbcTemplate.queryForObject(
                "SELECT '[1,0,0]'::vector <=> '[1,0,0]'::vector",
                Double.class
        );
        assertThat(dist).isNotNull().isEqualTo(0.0);

        Boolean locked = jdbcTemplate.queryForObject(
                "SELECT pg_try_advisory_xact_lock(424242)",
                Boolean.class
        );
        assertThat(locked).isTrue();
    }
}
