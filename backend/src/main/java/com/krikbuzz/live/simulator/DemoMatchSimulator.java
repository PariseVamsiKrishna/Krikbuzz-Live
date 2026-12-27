package com.krikbuzz.live.simulator;

import com.krikbuzz.live.entity.Match;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.service.BallIngestionService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.UUID;

@Component
public class DemoMatchSimulator {
    private static final Logger log = LoggerFactory.getLogger(DemoMatchSimulator.class);

    private final BallIngestionService ballIngestionService;
    private final MatchRepository matchRepository;
    private final StringRedisTemplate redisTemplate;
    private final boolean enabled;
    private final boolean redisEnabled;
    private final String matchId;
    private final long lockTtlMs;
    private final String instanceId = UUID.randomUUID().toString();

    public DemoMatchSimulator(
            BallIngestionService ballIngestionService,
            MatchRepository matchRepository,
            @Autowired(required = false) StringRedisTemplate redisTemplate,
            @Value("${app.simulator.enabled:true}") boolean enabled,
            @Value("${app.redis.enabled:true}") boolean redisEnabled,
            @Value("${app.simulator.match-id:demo}") String matchId,
            @Value("${app.simulator.rate-ms:3000}") long rateMs
    ) {
        this.ballIngestionService = ballIngestionService;
        this.matchRepository = matchRepository;
        this.redisTemplate = redisTemplate;
        this.enabled = enabled;
        this.redisEnabled = redisEnabled;
        this.matchId = matchId;
        this.lockTtlMs = Math.max(500L, rateMs - 200L);
    }

    @Scheduled(fixedRateString = "${app.simulator.rate-ms:3000}", initialDelay = 3000)
    public void tick() {
        if (!enabled || !acquireLeaderLock()) {
            return;
        }
        try {
            Match match = matchRepository.findById(matchId).orElse(null);
            if (match == null
                    || match.isSimulatorPaused()
                    || "MANUAL".equalsIgnoreCase(match.getMode())
                    || !"LIVE".equalsIgnoreCase(match.getStatus())) {
                return;
            }
            ballIngestionService.recordBall(matchId, null);
        } catch (Exception e) {
            log.warn("Simulator tick failed for match {}: {}", matchId, e.getMessage());
        }
    }

    private boolean acquireLeaderLock() {
        if (!redisEnabled || redisTemplate == null) {
            return true;
        }
        try {
            String lockKey = "krikbuzz:sim:lock:" + matchId;
            Boolean acquired = redisTemplate.opsForValue()
                    .setIfAbsent(lockKey, instanceId, Duration.ofMillis(lockTtlMs));
            return Boolean.TRUE.equals(acquired);
        } catch (Exception e) {
            // Fail closed when Redis is enabled so two instances cannot emit duplicate balls during an outage
            log.warn("Redis simulator lock unavailable, skipping tick for {}: {}", matchId, e.getMessage());
            return false;
        }
    }
}
