package com.krikbuzz.live.simulator;

import com.krikbuzz.live.dto.SimulateBallRequest;
import com.krikbuzz.live.entity.Ball;
import com.krikbuzz.live.exception.AppException;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Locale;
import java.util.Random;
import java.util.Set;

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
    private static final Set<String> VALID_EXTRA_TYPES = Set.of("NONE", "WIDE", "NO_BALL", "BYE", "LEG_BYE");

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
        return resolve(req, innings, overNumber, inningsBalls, battingSquad, bowlingSquad, innings == 1);
    }

    public DeliveryOutcome resolve(
            SimulateBallRequest req,
            int innings,
            int overNumber,
            List<Ball> inningsBalls,
            List<String> battingSquad,
            List<String> bowlingSquad,
            boolean battingIsTeamA
    ) {
        List<String> batters = (battingSquad != null && !battingSquad.isEmpty())
                ? battingSquad
                : (battingIsTeamA ? DEFAULT_TEAM_A_BATTERS : DEFAULT_TEAM_B_BATTERS);
        List<String> bowlers = (bowlingSquad != null && !bowlingSquad.isEmpty())
                ? bowlingSquad
                : (battingIsTeamA ? DEFAULT_TEAM_B_BOWLERS : DEFAULT_TEAM_A_BOWLERS);

        // Track active batters and strike rotation from recorded innings balls
        java.util.Set<String> dismissed = new java.util.HashSet<>();
        String striker = batters.get(0);
        String nonStriker = batters.size() > 1 ? batters.get(1) : batters.get(0);
        int nextIdx = Math.min(2, batters.size());
        for (Ball b : inningsBalls) {
            striker = b.getBatterName();
            if (b.getNonStriker() != null && !b.getNonStriker().isBlank()) {
                nonStriker = b.getNonStriker();
            }
            if (b.isWicket()) {
                String out = (b.getPlayerOut() != null && !b.getPlayerOut().isBlank())
                        ? b.getPlayerOut() : b.getBatterName();
                dismissed.add(out.toLowerCase(Locale.ROOT));
                String replacement = null;
                while (nextIdx < batters.size()) {
                    String candidate = batters.get(nextIdx++);
                    if (!dismissed.contains(candidate.toLowerCase(Locale.ROOT))
                            && !candidate.equalsIgnoreCase(striker)
                            && !candidate.equalsIgnoreCase(nonStriker)) {
                        replacement = candidate;
                        break;
                    }
                }
                if (replacement != null) {
                    if (out.equalsIgnoreCase(nonStriker)) nonStriker = replacement;
                    else striker = replacement;
                }
            }
            int runRuns = "WIDE".equalsIgnoreCase(b.getExtraType())
                    ? Math.max(0, b.getRunsExtras() - 1)
                    : ("BYE".equalsIgnoreCase(b.getExtraType()) || "LEG_BYE".equalsIgnoreCase(b.getExtraType()))
                    ? b.getRunsExtras()
                    : b.getRunsBatter();
            boolean overEnd = b.isLegal() && b.getBallInOver() == 6;
            if ((runRuns % 2 == 1) != overEnd) {
                String tmp = striker;
                striker = nonStriker;
                nonStriker = tmp;
            }
        }
        String defaultBatter = striker;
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
        if (!VALID_EXTRA_TYPES.contains(extraType)) {
            throw AppException.badRequest("extraType must be NONE, WIDE, NO_BALL, BYE, or LEG_BYE");
        }
        int runsBatter = req.runsBatter() == null ? 0 : Math.max(0, req.runsBatter());
        if (runsBatter > 0 && ("WIDE".equals(extraType) || "BYE".equals(extraType) || "LEG_BYE".equals(extraType))) {
            throw AppException.badRequest("runsBatter must be 0 for " + extraType);
        }
        int runsExtras = req.runsExtras() != null
                ? Math.max(0, req.runsExtras())
                : (("WIDE".equals(extraType) || "NO_BALL".equals(extraType)) ? 1 : 0);
        boolean isWicket = Boolean.TRUE.equals(req.isWicket());
        String wicketType = isWicket
                ? ((req.wicketType() != null && !req.wicketType().isBlank())
                        ? req.wicketType().trim().toUpperCase(Locale.ROOT)
                        : "CAUGHT")
                : null;
        if (wicketType != null && wicketType.length() > 32) {
            throw AppException.badRequest("wicketType must be 32 characters or fewer");
        }
        String batter = (req.batterName() != null && !req.batterName().isBlank()) ? req.batterName().trim() : defaultBatter;
        String bowler = (req.bowlerName() != null && !req.bowlerName().isBlank()) ? req.bowlerName().trim() : defaultBowler;
        if (batter.length() > 64 || bowler.length() > 64) {
            throw AppException.badRequest("Player names must be 64 characters or fewer");
        }
        if (req.nonStriker() != null && req.nonStriker().trim().length() > 64) {
            throw AppException.badRequest("nonStriker must be 64 characters or fewer");
        }
        if (req.playerOut() != null && req.playerOut().trim().length() > 64) {
            throw AppException.badRequest("playerOut must be 64 characters or fewer");
        }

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
