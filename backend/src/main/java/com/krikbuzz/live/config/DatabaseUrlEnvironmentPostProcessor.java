package com.krikbuzz.live.config;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

// Converts Supabase/Render postgres:// URIs to jdbc:postgresql:// before Flyway and HikariCP initialize.
public class DatabaseUrlEnvironmentPostProcessor implements EnvironmentPostProcessor {

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        String rawUrl = environment.getProperty("DATABASE_URL");
        if (rawUrl == null) return;
        String trimmed = rawUrl.trim();
        if (trimmed.isEmpty() || trimmed.startsWith("jdbc:")) return;
        if (!trimmed.startsWith("postgres://") && !trimmed.startsWith("postgresql://")) return;

        try {
            URI uri = URI.create(trimmed);
            String host = uri.getHost();
            if (host == null || host.isBlank()) return;
            int port = uri.getPort() > 0 ? uri.getPort() : 5432;
            String path = (uri.getPath() == null || uri.getPath().isBlank()) ? "/postgres" : uri.getPath();
            String query = uri.getRawQuery();

            StringBuilder qBuilder = new StringBuilder(query == null ? "" : query);
            if (query == null || !query.contains("sslmode=")) {
                if (!qBuilder.isEmpty()) qBuilder.append('&');
                qBuilder.append("sslmode=require");
            }
            if (port == 6543 && (query == null || !query.contains("prepareThreshold="))) {
                if (!qBuilder.isEmpty()) qBuilder.append('&');
                qBuilder.append("prepareThreshold=0");
            }

            Map<String, Object> overrides = new HashMap<>();
            overrides.put("spring.datasource.url",
                    "jdbc:postgresql://" + host + ":" + port + path + (qBuilder.isEmpty() ? "" : "?" + qBuilder));

            String userInfo = uri.getRawUserInfo();
            if (userInfo != null && !userInfo.isBlank()) {
                int colon = userInfo.indexOf(':');
                String existingUser = environment.getProperty("DATABASE_USERNAME");
                String existingPass = environment.getProperty("DATABASE_PASSWORD");
                if (colon >= 0) {
                    if (existingUser == null || existingUser.isBlank()) {
                        overrides.put("spring.datasource.username",
                                URLDecoder.decode(userInfo.substring(0, colon), StandardCharsets.UTF_8));
                    }
                    if (existingPass == null || existingPass.isBlank()) {
                        overrides.put("spring.datasource.password",
                                URLDecoder.decode(userInfo.substring(colon + 1), StandardCharsets.UTF_8));
                    }
                } else if (existingUser == null || existingUser.isBlank()) {
                    overrides.put("spring.datasource.username",
                            URLDecoder.decode(userInfo, StandardCharsets.UTF_8));
                }
            }

            environment.getPropertySources().addFirst(new MapPropertySource("supabaseDatabaseUrl", overrides));
        } catch (IllegalArgumentException ignored) {
            // Let standard Spring datasource error report malformed URI
        }
    }
}
