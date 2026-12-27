package com.krikbuzz.live.config;

import com.krikbuzz.live.entity.Ball;
import com.krikbuzz.live.entity.Match;
import com.krikbuzz.live.entity.User;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.repository.UserRepository;
import com.krikbuzz.live.service.MatchHighlightService;
import com.krikbuzz.live.service.MatchStatusSyncService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Component
public class DataSeeder implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    private final MatchRepository matchRepository;
    private final BallRepository ballRepository;
    private final MatchStatusSyncService statusSyncService;
    private final MatchHighlightService highlightService;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final String adminEmail;
    private final String adminPassword;
    private final String adminName;
    private final String demoMatchId;
    private final boolean seedDemoMatch;
    private final boolean seedSampleBalls;

    public DataSeeder(
            MatchRepository matchRepository,
            BallRepository ballRepository,
            MatchStatusSyncService statusSyncService,
            MatchHighlightService highlightService,
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            @Value("${app.admin.email}") String adminEmail,
            @Value("${app.admin.password}") String adminPassword,
            @Value("${app.admin.name}") String adminName,
            @Value("${app.match.demo-id}") String demoMatchId,
            @Value("${app.match.seed-demo:false}") boolean seedDemoMatch,
            @Value("${app.match.seed-sample-balls:false}") boolean seedSampleBalls
    ) {
        this.matchRepository = matchRepository;
        this.ballRepository = ballRepository;
        this.statusSyncService = statusSyncService;
        this.highlightService = highlightService;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.adminEmail = adminEmail;
        this.adminPassword = adminPassword;
        this.adminName = adminName;
        this.demoMatchId = demoMatchId;
        this.seedDemoMatch = seedDemoMatch;
        this.seedSampleBalls = seedSampleBalls;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (seedDemoMatch) {
            Match demo = matchRepository.findById(demoMatchId).orElseGet(() -> {
                try {
                    Match created = matchRepository.saveAndFlush(new Match(
                            demoMatchId, "India", "Australia", "LIVE", (short) 1, 1, 1, 0, Instant.now()));
                    log.info("Seeded live demo match '{}': India vs Australia", demoMatchId);
                    return created;
                } catch (DataIntegrityViolationException e) {
                    return matchRepository.findById(demoMatchId).orElseThrow();
                }
            });

            // shortcut: sample balls are skipped when disabled (e.g. legacy tests expecting empty demo) or once any ball exists
            if (seedSampleBalls && ballRepository.countByMatchId(demoMatchId) == 0) {
                Instant base = Instant.now();
                List<Ball> samples = List.of(
                        sampleBall(demo, 1, 1, 1, true, 4, 0, "NONE", false, null, null, "R. Sharma", "S. Gill", "M. Starc", "Cracked through extra cover for four!", base),
                        sampleBall(demo, 2, 1, 2, false, 0, 1, "WIDE", false, null, null, "R. Sharma", "S. Gill", "M. Starc", "Drifts down leg, called wide.", base.plusSeconds(20)),
                        sampleBall(demo, 3, 1, 2, true, 1, 0, "NONE", false, null, null, "R. Sharma", "S. Gill", "M. Starc", null, base.plusSeconds(40)),
                        sampleBall(demo, 4, 1, 3, false, 2, 1, "NO_BALL", false, null, null, "S. Gill", "R. Sharma", "M. Starc", "Overstepped! No-ball and two taken.", base.plusSeconds(60)),
                        sampleBall(demo, 5, 1, 3, true, 0, 0, "NONE", true, "BOWLED", "S. Gill", "S. Gill", "R. Sharma", "M. Starc", "Timbers rattled! Big breakthrough.", base.plusSeconds(80)),
                        sampleBall(demo, 6, 1, 4, true, 6, 0, "NONE", false, null, null, "V. Kohli", "R. Sharma", "M. Starc", "Lofted cleanly over long-on for six!", base.plusSeconds(100))
                );
                ballRepository.saveAll(samples);
                List<Ball> prior = new ArrayList<>();
                for (Ball sb : samples) {
                    highlightService.recordHighlightsForBall(sb, prior);
                    prior.add(sb);
                }
                demo.setLastSeq(samples.size());
                demo.setCurrentOver(1);
                demo.setUpdatedAt(base.plusSeconds(100));
                matchRepository.save(demo);
                log.info("Seeded {} sample balls for match '{}'", samples.size(), demoMatchId);
            }
            statusSyncService.sync(demo);
        }

        String normalizedEmail = adminEmail.trim().toLowerCase(Locale.ROOT);
        if (!userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            if (adminPassword == null || adminPassword.isBlank()) {
                log.warn("ADMIN_PASSWORD is not set; skipping default admin seeding for '{}'", normalizedEmail);
            } else {
                try {
                    userRepository.saveAndFlush(new User(
                            UUID.randomUUID(),
                            normalizedEmail,
                            passwordEncoder.encode(adminPassword),
                            adminName,
                            "admin",
                            Instant.now()
                    ));
                    log.info("Seeded default admin user '{}'", normalizedEmail);
                } catch (DataIntegrityViolationException ignored) {
                    // Seeded concurrently by another instance
                }
            }
        }
    }

    private Ball sampleBall(
            Match match, int seq, int over, int ballInOver, boolean legal,
            int runsBatter, int runsExtras, String extraType,
            boolean wicket, String wicketType, String playerOut,
            String batter, String nonStriker, String bowler,
            String commentary, Instant createdAt
    ) {
        Ball b = new Ball();
        b.setMatchId(match.getId());
        b.setMatchCycle(match.getMatchCycle());
        b.setSeq(seq);
        b.setInnings((short) 1);
        b.setOverNumber(over);
        b.setBallInOver(ballInOver);
        b.setLegal(legal);
        b.setRunsBatter(runsBatter);
        b.setRunsExtras(runsExtras);
        b.setExtraType(extraType);
        b.setWicket(wicket);
        b.setWicketType(wicketType);
        b.setPlayerOut(playerOut);
        b.setBatterName(batter);
        b.setNonStriker(nonStriker);
        b.setBowlerName(bowler);
        b.setAiCommentary(commentary);
        b.setCreatedAt(createdAt);
        return b;
    }
}
