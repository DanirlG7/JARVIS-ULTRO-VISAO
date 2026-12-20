package com.danirlg7.core.scheduler;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Connection;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

/**
 * Lock distribuido de idempotencia para jobs /internal/jobs/* (trava 7).
 * - Em PostgreSQL/Neon usa pg_try_advisory_xact_lock(bigint) dentro de uma transacao:
 *   seguro com PgBouncer em modo transaction (nao vaza lock de sessao entre conexoes do pooler).
 * - Em H2 (testes) usa fallback in-memory por JVM para manter a mesma semantica nao-bloqueante.
 */
@Service
public class JobExecutionLock {

    private static final Logger log = LoggerFactory.getLogger(JobExecutionLock.class);

    private final JdbcTemplate jdbcTemplate;
    private final TransactionTemplate transactionTemplate;
    private final boolean postgresBackend;
    private final Set<Long> inMemoryLocks = ConcurrentHashMap.newKeySet();

    public JobExecutionLock(JdbcTemplate jdbcTemplate, PlatformTransactionManager transactionManager) {
        this.jdbcTemplate = jdbcTemplate;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
        this.transactionTemplate.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.postgresBackend = detectPostgres(jdbcTemplate);
    }

    /**
     * Tenta adquirir lock exclusivo para jobKey e executar action.
     * Retorna Optional.empty() se outra execucao ja detem o lock (sem bloquear).
     */
    public <T> Optional<T> executeIfUnlocked(String jobKey, Supplier<T> action) {
        long lockId = lockKeyToLong(jobKey);
        if (postgresBackend) {
            return transactionTemplate.execute(status -> {
                Boolean acquired = jdbcTemplate.queryForObject(
                        "SELECT pg_try_advisory_xact_lock(?)",
                        Boolean.class,
                        lockId
                );
                if (!Boolean.TRUE.equals(acquired)) {
                    log.info("Job '{}' ignorado: lock ja ativo em outra transacao.", jobKey);
                    return Optional.empty();
                }
                return Optional.ofNullable(action.get());
            });
        }

        if (!inMemoryLocks.add(lockId)) {
            log.info("Job '{}' ignorado: lock in-memory ja ativo.", jobKey);
            return Optional.empty();
        }
        try {
            return Optional.ofNullable(action.get());
        } finally {
            inMemoryLocks.remove(lockId);
        }
    }

    static long lockKeyToLong(String jobKey) {
        String normalized = jobKey != null ? jobKey.trim() : "";
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(normalized.getBytes(StandardCharsets.UTF_8));
            return ByteBuffer.wrap(digest, 0, 8).getLong();
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 indisponivel", ex);
        }
    }

    private static boolean detectPostgres(JdbcTemplate jdbcTemplate) {
        DataSource ds = jdbcTemplate.getDataSource();
        if (ds == null) {
            return false;
        }
        try (Connection conn = ds.getConnection()) {
            String product = conn.getMetaData().getDatabaseProductName();
            return product != null && product.toLowerCase().contains("postgres");
        } catch (Exception ex) {
            return false;
        }
    }
}
