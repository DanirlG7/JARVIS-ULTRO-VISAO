package com.danirlg7.core.security;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.ArrayList;
import java.util.List;

@ConfigurationProperties(prefix = "app.security")
public class SecurityProperties {

    private String jwtSecret = "";
    private long jwtExpirationMinutes = 60;
    private boolean hudAuthEnabled = true;
    private String adminUser = "";
    private String adminPasswordHash = "";
    private String workerApiKey = "";
    private List<String> corsAllowedOrigins = new ArrayList<>();
    private RateLimit rateLimit = new RateLimit();

    public String getJwtSecret() {
        return jwtSecret;
    }

    public void setJwtSecret(String jwtSecret) {
        this.jwtSecret = jwtSecret;
    }

    public long getJwtExpirationMinutes() {
        return jwtExpirationMinutes;
    }

    public void setJwtExpirationMinutes(long jwtExpirationMinutes) {
        this.jwtExpirationMinutes = jwtExpirationMinutes;
    }

    public boolean isHudAuthEnabled() {
        return hudAuthEnabled;
    }

    public void setHudAuthEnabled(boolean hudAuthEnabled) {
        this.hudAuthEnabled = hudAuthEnabled;
    }

    public String getAdminUser() {
        return adminUser;
    }

    public void setAdminUser(String adminUser) {
        this.adminUser = adminUser;
    }

    public String getAdminPasswordHash() {
        return adminPasswordHash;
    }

    public void setAdminPasswordHash(String adminPasswordHash) {
        this.adminPasswordHash = adminPasswordHash;
    }

    public String getWorkerApiKey() {
        return workerApiKey;
    }

    public void setWorkerApiKey(String workerApiKey) {
        this.workerApiKey = workerApiKey;
    }

    public List<String> getCorsAllowedOrigins() {
        return corsAllowedOrigins;
    }

    public void setCorsAllowedOrigins(List<String> corsAllowedOrigins) {
        this.corsAllowedOrigins = corsAllowedOrigins;
    }

    public RateLimit getRateLimit() {
        return rateLimit;
    }

    public void setRateLimit(RateLimit rateLimit) {
        this.rateLimit = rateLimit;
    }

    public static class RateLimit {
        private int maxAttemptsPerUser = 5;
        private int userWindowMinutes = 15;
        private long baseLockoutSeconds = 30;
        private long maxLockoutSeconds = 900;
        private int globalMaxRequestsPerMinute = 30;
        private int globalMaxFailuresPerWindow = 20;
        private int globalWindowMinutes = 2;
        private long globalLockoutSeconds = 30;
        private long maxGlobalLockoutSeconds = 120;
        private int maxTrackedUsers = 1000;

        public int getMaxAttemptsPerUser() {
            return maxAttemptsPerUser;
        }

        public void setMaxAttemptsPerUser(int maxAttemptsPerUser) {
            this.maxAttemptsPerUser = maxAttemptsPerUser;
        }

        public int getUserWindowMinutes() {
            return userWindowMinutes;
        }

        public void setUserWindowMinutes(int userWindowMinutes) {
            this.userWindowMinutes = userWindowMinutes;
        }

        public long getBaseLockoutSeconds() {
            return baseLockoutSeconds;
        }

        public void setBaseLockoutSeconds(long baseLockoutSeconds) {
            this.baseLockoutSeconds = baseLockoutSeconds;
        }

        public long getMaxLockoutSeconds() {
            return maxLockoutSeconds;
        }

        public void setMaxLockoutSeconds(long maxLockoutSeconds) {
            this.maxLockoutSeconds = maxLockoutSeconds;
        }

        public int getGlobalMaxRequestsPerMinute() {
            return globalMaxRequestsPerMinute;
        }

        public void setGlobalMaxRequestsPerMinute(int globalMaxRequestsPerMinute) {
            this.globalMaxRequestsPerMinute = globalMaxRequestsPerMinute;
        }

        public int getGlobalMaxFailuresPerWindow() {
            return globalMaxFailuresPerWindow;
        }

        public void setGlobalMaxFailuresPerWindow(int globalMaxFailuresPerWindow) {
            this.globalMaxFailuresPerWindow = globalMaxFailuresPerWindow;
        }

        public int getGlobalWindowMinutes() {
            return globalWindowMinutes;
        }

        public void setGlobalWindowMinutes(int globalWindowMinutes) {
            this.globalWindowMinutes = globalWindowMinutes;
        }

        public long getGlobalLockoutSeconds() {
            return globalLockoutSeconds;
        }

        public void setGlobalLockoutSeconds(long globalLockoutSeconds) {
            this.globalLockoutSeconds = globalLockoutSeconds;
        }

        public long getMaxGlobalLockoutSeconds() {
            return maxGlobalLockoutSeconds;
        }

        public void setMaxGlobalLockoutSeconds(long maxGlobalLockoutSeconds) {
            this.maxGlobalLockoutSeconds = maxGlobalLockoutSeconds;
        }

        public int getMaxTrackedUsers() {
            return maxTrackedUsers;
        }

        public void setMaxTrackedUsers(int maxTrackedUsers) {
            this.maxTrackedUsers = maxTrackedUsers;
        }
    }
}
