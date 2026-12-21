package com.krikbuzz.live.config;

import com.krikbuzz.live.auth.User;
import com.krikbuzz.live.auth.UserRepository;
import com.krikbuzz.live.match.Match;
import com.krikbuzz.live.match.MatchRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Locale;
import java.util.UUID;

@Component
public class DataSeeder implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    private final MatchRepository matchRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final String adminEmail;
    private final String adminPassword;
    private final String adminName;
    private final String demoMatchId;

    public DataSeeder(
            MatchRepository matchRepository,
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            @Value("${app.admin.email}") String adminEmail,
            @Value("${app.admin.password}") String adminPassword,
            @Value("${app.admin.name}") String adminName,
            @Value("${app.match.demo-id}") String demoMatchId
    ) {
        this.matchRepository = matchRepository;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.adminEmail = adminEmail;
        this.adminPassword = adminPassword;
        this.adminName = adminName;
        this.demoMatchId = demoMatchId;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!matchRepository.existsById(demoMatchId)) {
            matchRepository.save(new Match(
                    demoMatchId, "IND", "AUS", "LIVE", (short) 1, 1, 1, 0, Instant.now()));
            log.info("Seeded live demo match '{}': IND vs AUS", demoMatchId);
        }

        String normalizedEmail = adminEmail.trim().toLowerCase(Locale.ROOT);
        if (!userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            userRepository.save(new User(
                    UUID.randomUUID(),
                    normalizedEmail,
                    passwordEncoder.encode(adminPassword),
                    adminName,
                    "admin",
                    Instant.now()
            ));
            log.info("Seeded default admin user '{}'", normalizedEmail);
        }
    }
}
