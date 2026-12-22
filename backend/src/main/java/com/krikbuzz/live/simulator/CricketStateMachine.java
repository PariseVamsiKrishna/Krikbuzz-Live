package com.krikbuzz.live.simulator;

import com.krikbuzz.live.dto.SimulateBallRequest;
import com.krikbuzz.live.entity.Ball;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Locale;
import java.util.Random;

@Component
public class CricketStateMachine {
    public static final List<String> DEFAULT_TEAM_A_BATTERS = List.of(
            "R. Sharma", "V. Kohli", "S. Gill", "S. Yadav", "H. Pandya",
            "R. Pant", "R. Jadeja", "A. Patel", "K. Yadav", "M. Shami", "J. Bumrah"
    );
    public static final List<String> DEFAULT_TEAM_B_BATTERS = List.of(
            "T. Head", "M. Marsh", "S. Smith", "G. Maxwell", "M. Stoinis",
            "T. David", "M. Wade", "P. Cummins", "M. Starc", "A. Zampa", "J. Hazlewood"
    );
    public static final List<String> DEFAULT_TEAM_A_BOWLERS = List.of(
            "J. Bumrah", "M. Shami", "M. Siraj", "H. Pandya", "R. Jadeja"
    );
    public static final List<String> DEFAULT_TEAM_B_BOWLERS = List.of(
            "M. Starc", "P. Cummins", "J. Hazlewood", "A. Zampa", "G. Maxwell"
    );
    private static final String[] WICKET_TYPES = {"CAUGHT", "BOWLED", "LBW", "CAUGHT_BEHIND", "RUN_OUT"};

    private final Random random = new Random();

    public record DeliveryOutcome(
            int runsBatter,
            int runsExtras,
            String extraType,
            boolean isWicket,
            String wicketType,
            String batterName,
            String bowlerName
    ) {}

    public DeliveryOutcome resolve(
            SimulateBallRequest req,
            int innings,
            int overNumber,
            List<Ball> inningsBalls,
            List<String> battingSquad,
            List<String> bowlingSquad
    ) {
        List<String> batters = (battingSquad != null && !battingSquad.isEmpty())
                ? battingSquad
                : (innings == 1 ? DEFAULT_TEAM_A_BATTERS : DEFAULT_TEAM_B_BATTERS);
        List<String> bowlers = (bowlingSquad != null && !bowlingSquad.isEmpty())
                ? bowlingSquad
                : (innings == 1 ? DEFAULT_TEAM_B_BOWLERS : DEFAULT_TEAM_A_BOWLERS);

        int wickets = 0;
        for (Ball b : inningsBalls) {
            if (b.isWicket()) wickets++;
        }
        String defaultBatter = batters.get(Math.min(wickets, batters.size() - 1));
        String defaultBowler = bowlers.get((Math.max(overNumber, 1) - 1) % bowlers.size());

        if (req == null || (req.runsBatter() == null && req.runsExtras() == null
                && req.extraType() == null && req.isWicket() == null)) {
            DeliveryOutcome auto = generateWeighted(defaultBatter, defaultBowler);
            String batter = (req != null && req.batterName() != null && !req.batterName().isBlank())
                    ? req.batterName().trim() : auto.batterName();
            String bowler = (req != null && req.bowlerName() != null && !req.bowlerName().isBlank())
                    ? req.bowlerName().trim() : auto.bowlerName();
            return new DeliveryOutcome(auto.runsBatter(), auto.runsExtras(), auto.extraType(),
                    auto.isWicket(), auto.wicketType(), batter, bowler);
        }

        String extraType = (req.extraType() == null || req.extraType().isBlank())
                ? "NONE" : req.extraType().trim().toUpperCase(Locale.ROOT);
        int runsBatter = req.runsBatter() == null ? 0 : Math.max(0, req.runsBatter());
        int runsExtras = req.runsExtras() != null
                ? Math.max(0, req.runsExtras())
                : (("WIDE".equals(extraType) || "NO_BALL".equals(extraType)) ? 1 : 0);
        boolean isWicket = Boolean.TRUE.equals(req.isWicket());
        String wicketType = isWicket
                ? ((req.wicketType() != null && !req.wicketType().isBlank())
                        ? req.wicketType().trim().toUpperCase(Locale.ROOT)
                        : "CAUGHT")
                : null;
        String batter = (req.batterName() != null && !req.batterName().isBlank()) ? req.batterName().trim() : defaultBatter;
        String bowler = (req.bowlerName() != null && !req.bowlerName().isBlank()) ? req.bowlerName().trim() : defaultBowler;

        return new DeliveryOutcome(runsBatter, runsExtras, extraType, isWicket, wicketType, batter, bowler);
    }

    // Weighted probabilities: Dot 28%, 1 run 30%, 2 runs 12%, 3 runs 2%, 4 runs 12%, 6 runs 6%, Wide 4%, No-ball 2%, Wicket 4%
    private DeliveryOutcome generateWeighted(String batter, String bowler) {
        int roll = random.nextInt(100);
        if (roll < 28) {
            return new DeliveryOutcome(0, 0, "NONE", false, null, batter, bowler);
        } else if (roll < 58) {
            return new DeliveryOutcome(1, 0, "NONE", false, null, batter, bowler);
        } else if (roll < 70) {
            return new DeliveryOutcome(2, 0, "NONE", false, null, batter, bowler);
        } else if (roll < 72) {
            return new DeliveryOutcome(3, 0, "NONE", false, null, batter, bowler);
        } else if (roll < 84) {
            return new DeliveryOutcome(4, 0, "NONE", false, null, batter, bowler);
        } else if (roll < 90) {
            return new DeliveryOutcome(6, 0, "NONE", false, null, batter, bowler);
        } else if (roll < 94) {
            return new DeliveryOutcome(0, 1, "WIDE", false, null, batter, bowler);
        } else if (roll < 96) {
            return new DeliveryOutcome(0, 1, "NO_BALL", false, null, batter, bowler);
        } else {
            return new DeliveryOutcome(0, 0, "NONE", true, WICKET_TYPES[random.nextInt(WICKET_TYPES.length)], batter, bowler);
        }
    }
}
