package com.krikbuzz.live;

import com.krikbuzz.live.dto.ScorecardDto;
import com.krikbuzz.live.entity.Ball;
import com.krikbuzz.live.entity.Match;
import com.krikbuzz.live.service.ScorecardCalculator;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ScorecardCalculatorTest {

    private final ScorecardCalculator calc = new ScorecardCalculator();

    private Ball ball(int seq, int over, int bio, String extraType, int runsBatter, int runsExtras, boolean wicket, String wType, String batter, String bowler) {
        Ball b = new Ball();
        b.setMatchId("demo");
        b.setMatchCycle(1);
        b.setSeq(seq);
        b.setInnings((short) 1);
        b.setOverNumber(over);
        b.setBallInOver(bio);
        b.setExtraType(extraType);
        b.setLegal(calc.isLegalDelivery(extraType));
        b.setRunsBatter(runsBatter);
        b.setRunsExtras(runsExtras);
        b.setWicket(wicket);
        b.setWicketType(wType);
        b.setBatterName(batter);
        b.setBowlerName(bowler);
        b.setCreatedAt(Instant.now());
        return b;
    }

    @Test
    void legalBallsOnlyOversTransitionAndRunRate() {
        assertFalse(calc.isLegalDelivery("WIDE"));
        assertFalse(calc.isLegalDelivery("NO_BALL"));
        assertTrue(calc.isLegalDelivery("NONE"));
        assertTrue(calc.isLegalDelivery("BYE"));
        assertTrue(calc.isLegalDelivery("LEG_BYE"));

        assertEquals("0.5", calc.formatOvers(5));
        assertEquals("1.0", calc.formatOvers(6));
        assertEquals("3.2", calc.formatOvers(20));
        assertEquals("7.3", calc.formatOvers(45));
        assertEquals(9.07, calc.calculateRunRate(68, 45));
        assertEquals("0.0", calc.formatOvers(0));
        assertEquals(0.0, calc.calculateRunRate(0, 0));
        assertEquals(0.0, calc.calculateRunRate(2, 0));

        Match match = new Match("demo", "IND", "AUS", "LIVE", (short) 1, 1, 1, 0, Instant.now());
        List<Ball> fiveLegal = List.of(
                ball(1, 1, 1, "NONE", 4, 0, false, null, "R. Sharma", "M. Starc"),
                ball(2, 1, 2, "WIDE", 0, 1, false, null, "R. Sharma", "M. Starc"),
                ball(3, 1, 2, "NO_BALL", 2, 1, false, null, "R. Sharma", "M. Starc"),
                ball(4, 1, 2, "NONE", 0, 0, false, null, "R. Sharma", "M. Starc"),
                ball(5, 1, 3, "NONE", 6, 0, false, null, "R. Sharma", "M. Starc"),
                ball(6, 1, 4, "NONE", 1, 0, false, null, "R. Sharma", "M. Starc"),
                ball(7, 1, 5, "NONE", 0, 0, true, "BOWLED", "R. Sharma", "M. Starc")
        );

        ScorecardDto sc5 = calc.calculateScorecard(match, fiveLegal, 1, null);
        assertEquals(5, sc5.legalBalls());
        assertEquals("0.5", sc5.overs());
        assertEquals(15, sc5.runs());
        assertEquals(1, sc5.wickets());
        assertEquals(18.0, sc5.runRate());

        // 6th legal ball transitions 0.5 -> 1.0
        List<Ball> sixLegal = List.of(
                fiveLegal.get(0), fiveLegal.get(1), fiveLegal.get(2), fiveLegal.get(3),
                fiveLegal.get(4), fiveLegal.get(5), fiveLegal.get(6),
                ball(8, 1, 6, "NONE", 1, 0, true, "RUN_OUT", "V. Kohli", "M. Starc")
        );
        ScorecardDto sc6 = calc.calculateScorecard(match, sixLegal, 1, null);
        assertEquals(6, sc6.legalBalls());
        assertEquals("1.0", sc6.overs());
        assertEquals(16, sc6.runs());
        assertEquals(2, sc6.wickets());
        assertEquals(16.0, sc6.runRate());

        // R. Sharma faced 6 balls (NO_BALL counts, WIDE does not)
        assertEquals(13, sc6.batters().get(0).runs());
        assertEquals(6, sc6.batters().get(0).balls());
        assertTrue(sc6.batters().get(0).out());

        // RUN_OUT is not credited as a bowler wicket
        assertEquals(1, sc6.bowlers().get(0).wickets());
        assertEquals("1.0", sc6.bowlers().get(0).overs());
        assertEquals(16, sc6.bowlers().get(0).runs());

        // Bug #6: BYE and LEG_BYE add to team total and legal balls, NOT bowler conceded runs
        List<Ball> withByes = List.of(
                ball(1, 1, 1, "NONE", 2, 0, false, null, "R. Sharma", "M. Starc"),
                ball(2, 1, 2, "BYE", 0, 4, false, null, "R. Sharma", "M. Starc"),
                ball(3, 1, 3, "LEG_BYE", 0, 2, false, null, "R. Sharma", "M. Starc")
        );
        ScorecardDto scByes = calc.calculateScorecard(match, withByes, 1, null);
        assertEquals(8, scByes.runs());
        assertEquals(3, scByes.legalBalls());
        assertEquals(2, scByes.bowlers().get(0).runs());
        assertEquals(4.0, scByes.bowlers().get(0).economy());
    }
}
