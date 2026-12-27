package com.krikbuzz.live.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Service;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class RateLimitService {
    private static final Logger log = LoggerFactory.getLogger(RateLimitService.class);
    public static final int MAX_MESSAGES = 5;
    public static final long WINDOW_MS = 10_000L;

    // Atomic Redis sliding window: returns {allowed (1|0), retryAfterMs}
    private static final DefaultRedisScript<List> SLIDING_WINDOW_SCRIPT = new DefaultRedisScript<>(
            "local key = KEYS[1]\n"
                    + "local now = tonumber(ARGV[1])\n"
                    + "local window = tonumber(ARGV[2])\n"
                    + "local limit = tonumber(ARGV[3])\n"
                    + "local member = ARGV[4]\n"
                    + "redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)\n"
                    + "local count = redis.call('ZCARD', key)\n"
                    + "if count >= limit then\n"
                    + "  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')\n"
                    + "  local retry = window\n"
                    + "  if #oldest >= 2 then retry = math.max(100, (tonumber(oldest[2]) + window) - now) end\n"
                    + "  return {0, retry}\n"
                    + "end\n"
                    + "redis.call('ZADD', key, now, member)\n"
                    + "redis.call('PEXPIRE', key, window)\n"
                    + "return {1, 0}",
            List.class
    );

    public record RateLimitResult(boolean allowed, int retryAfterSeconds) {}

    private final StringRedisTemplate redisTemplate;
    private final boolean redisEnabled;
    private final ConcurrentHashMap<String, Deque<Long>> localWindows = new ConcurrentHashMap<>();

    public RateLimitService(
            @Autowired(required = false) StringRedisTemplate redisTemplate,
            @Value("${app.redis.enabled:false}") boolean redisEnabled
    ) {
        this.redisTemplate = redisTemplate;
        this.redisEnabled = redisEnabled;
    }

    public RateLimitResult checkChatLimit(String matchId, UUID userId) {
        long now = System.currentTimeMillis();
        String key = "krikbuzz:chat:rl:" + matchId + ":" + userId;
        if (redisEnabled && redisTemplate != null) {
            try {
                @SuppressWarnings("unchecked")
                List<Object> res = redisTemplate.execute(
                        SLIDING_WINDOW_SCRIPT,
                        List.of(key),
                        String.valueOf(now),
                        String.valueOf(WINDOW_MS),
                        String.valueOf(MAX_MESSAGES),
                        now + "-" + UUID.randomUUID()
                );
                if (res != null && res.size() >= 2) {
                    long allowed = ((Number) res.get(0)).longValue();
                    long retryMs = ((Number) res.get(1)).longValue();
                    return new RateLimitResult(allowed == 1L, retryMs <= 0 ? 0 : (int) Math.ceil(retryMs / 1000.0));
                }
            } catch (Exception e) {
                log.debug("Redis chat rate limit unavailable, falling back to local memory: {}", e.getMessage());
            }
        }
        return checkLocal(key, now);
    }

    private RateLimitResult checkLocal(String key, long now) {
        if (localWindows.size() > 500) {
            // Mutate deques strictly inside per-key computeIfPresent so bin locks serialize every access
            localWindows.forEachKey(1, k -> localWindows.computeIfPresent(k, (ignored, q) -> {
                prune(q, now);
                return q.isEmpty() ? null : q;
            }));
        }
        final RateLimitResult[] result = new RateLimitResult[1];
        localWindows.compute(key, (k, existing) -> {
            Deque<Long> window = existing != null ? existing : new ArrayDeque<>();
            prune(window, now);
            if (window.size() >= MAX_MESSAGES) {
                long oldest = window.peekFirst();
                long retryMs = Math.max(100L, (oldest + WINDOW_MS) - now);
                result[0] = new RateLimitResult(false, (int) Math.ceil(retryMs / 1000.0));
            } else {
                window.addLast(now);
                result[0] = new RateLimitResult(true, 0);
            }
            return window;
        });
        return result[0];
    }

    private void prune(Deque<Long> window, long now) {
        long cutoff = now - WINDOW_MS;
        while (!window.isEmpty() && window.peekFirst() <= cutoff) {
            window.removeFirst();
        }
    }
}
