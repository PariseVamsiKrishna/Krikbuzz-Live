package com.krikbuzz.live.config;

import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.boot.SpringApplication;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

// Normalizes Supabase/Render postgres:// or postgresql:// URIs (even with unencoded password chars)
// into jdbc:postgresql:// format before DataSource and Flyway initialize.
public class DatabaseUrlEnvironmentPostProcessor implements EnvironmentPostProcessor {

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        String sourceKey = "DATABASE_URL";
        String rawUrl = environment.getProperty("DATABASE_URL");
        if (isBlank(rawUrl)) {
            sourceKey = "SPRING_DATASOURCE_URL";
            rawUrl = environment.getProperty("SPRING_DATASOURCE_URL");
        }
        if (isBlank(rawUrl)) {
            return;
        }

        String trimmed = stripQuotes(rawUrl.trim());
        if (trimmed.startsWith("jdbc:")) {
            return;
        }

        String lower = trimmed.toLowerCase();
        String rest;
        if (lower.startsWith("postgresql://")) {
            rest = trimmed.substring("postgresql://".length());
        } else if (lower.startsWith("postgres://")) {
            rest = trimmed.substring("postgres://".length());
        } else {
            System.err.println("[krikbuzz] " + sourceKey + " does not start with jdbc:, postgres://, or postgresql://");
            return;
        }

        // Split off query string from the host/path side; search after last '@' so passwords containing '?' stay intact.
        int lastAt = rest.lastIndexOf('@');
        String userInfo = lastAt >= 0 ? rest.substring(0, lastAt) : null;
        String hostAndPath = lastAt >= 0 ? rest.substring(lastAt + 1) : rest;

        String query = "";
        int qIdx = hostAndPath.indexOf('?');
        if (qIdx >= 0) {
            query = hostAndPath.substring(qIdx + 1);
            hostAndPath = hostAndPath.substring(0, qIdx);
        }

        int slashIdx = hostAndPath.indexOf('/');
        String hostPort = slashIdx >= 0 ? hostAndPath.substring(0, slashIdx) : hostAndPath;
        String path = slashIdx >= 0 ? hostAndPath.substring(slashIdx) : "/postgres";
        if (path.isBlank() || "/".equals(path)) {
            path = "/postgres";
        }
        if (hostPort.isBlank()) {
            System.err.println("[krikbuzz] Could not parse host from " + sourceKey);
            return;
        }

        int port = 5432;
        int colonIdx = hostPort.lastIndexOf(':');
        if (colonIdx > 0 && colonIdx < hostPort.length() - 1) {
            try {
                port = Integer.parseInt(hostPort.substring(colonIdx + 1));
            } catch (NumberFormatException ignored) {
                // Keep default 5432
            }
        }

        StringBuilder qBuilder = new StringBuilder(query);
        if (!query.contains("sslmode=")) {
            if (!qBuilder.isEmpty()) qBuilder.append('&');
            qBuilder.append("sslmode=require");
        }
        if (port == 6543 && !query.contains("prepareThreshold=")) {
            if (!qBuilder.isEmpty()) qBuilder.append('&');
            qBuilder.append("prepareThreshold=0");
        }

        String jdbcUrl = "jdbc:postgresql://" + hostPort + path + (qBuilder.isEmpty() ? "" : "?" + qBuilder);
        Map<String, Object> overrides = new HashMap<>();
        overrides.put("spring.datasource.url", jdbcUrl);

        if (userInfo != null && !userInfo.isBlank()) {
            int userColon = userInfo.indexOf(':');
            String existingUser = environment.getProperty("DATABASE_USERNAME");
            String existingPass = environment.getProperty("DATABASE_PASSWORD");
            if (userColon >= 0) {
                if (isBlank(existingUser)) {
                    overrides.put("spring.datasource.username", safeDecode(userInfo.substring(0, userColon)));
                }
                if (isBlank(existingPass)) {
                    overrides.put("spring.datasource.password", safeDecode(userInfo.substring(userColon + 1)));
                }
            } else if (isBlank(existingUser)) {
                overrides.put("spring.datasource.username", safeDecode(userInfo));
            }
        }

        environment.getPropertySources().addFirst(new MapPropertySource("supabaseDatabaseUrl", overrides));
        System.out.println("[krikbuzz] Normalized " + sourceKey + " to JDBC host " + hostPort + path);
    }

    private static boolean isBlank(String s) {
        return s == null || s.trim().isEmpty();
    }

    private static String stripQuotes(String s) {
        if (s.length() >= 2 && ((s.startsWith("\"") && s.endsWith("\"")) || (s.startsWith("'") && s.endsWith("'")))) {
            return s.substring(1, s.length() - 1).trim();
        }
        return s;
    }

    private static String safeDecode(String s) {
        try {
            // Preserve literal '+' in unencoded passwords (URLDecoder otherwise turns '+' into space)
            return URLDecoder.decode(s.replace("+", "%2B"), StandardCharsets.UTF_8);
        } catch (IllegalArgumentException e) {
            return s;
        }
    }
}
