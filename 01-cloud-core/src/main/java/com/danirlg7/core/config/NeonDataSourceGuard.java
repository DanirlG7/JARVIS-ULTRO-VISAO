package com.danirlg7.core.config;

import com.zaxxer.hikari.HikariDataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.BeansException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.stereotype.Component;

/**
 * Garante compatibilidade com Neon Free + PgBouncer (modo transaction) sem quebrar testes H2 (trava 9):
 * - Aplica prepareThreshold=0 e ApplicationName somente quando a URL JDBC e PostgreSQL.
 * - Emite WARN limpo se spring.flyway.url apontar para endpoint "-pooler" do Neon.
 */
@Component
public class NeonDataSourceGuard implements BeanPostProcessor {

    private static final Logger log = LoggerFactory.getLogger(NeonDataSourceGuard.class);

    private final String flywayUrl;

    public NeonDataSourceGuard(@Value("${spring.flyway.url:}") String flywayUrl) {
        this.flywayUrl = flywayUrl != null ? flywayUrl.trim() : "";
        if (isNeonPoolerUrl(this.flywayUrl)) {
            log.warn("SPRING_FLYWAY_URL aponta para endpoint '-pooler' do Neon; use a URL direta (sem '-pooler') para DDL e advisory lock do Flyway (trava 9).");
        }
    }

    @Override
    public Object postProcessBeforeInitialization(Object bean, String beanName) throws BeansException {
        if (bean instanceof HikariDataSource hikari) {
            String jdbcUrl = hikari.getJdbcUrl();
            if (jdbcUrl != null && jdbcUrl.startsWith("jdbc:postgresql:")) {
                hikari.addDataSourceProperty("prepareThreshold", "0");
                hikari.addDataSourceProperty("ApplicationName", "ultron-cloud-core");
            }
        }
        return bean;
    }

    static boolean isNeonPoolerUrl(String url) {
        return url != null && url.contains("-pooler.") && url.contains("neon.tech");
    }
}
