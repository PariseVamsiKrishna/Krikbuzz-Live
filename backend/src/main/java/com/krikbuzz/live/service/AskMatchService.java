package com.krikbuzz.live.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.krikbuzz.live.dto.BatterStatDto;
import com.krikbuzz.live.dto.BowlerStatDto;
import com.krikbuzz.live.dto.InningsFullStatsDto;
import com.krikbuzz.live.dto.MatchFullStatsDto;
import com.krikbuzz.live.dto.MatchHighlightDto;
import com.krikbuzz.live.dto.ScorecardDto;
import com.krikbuzz.live.entity.Ball;
import com.krikbuzz.live.entity.Match;
import com.krikbuzz.live.exception.AppException;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.MatchRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.regex.Pattern;

@Service
public class AskMatchService {
    public static final String REFUSAL =
            "I can only answer based on the recorded match data, and that information isn't available.";

    private static final int MAX_QUESTION_LEN = 400;
    private static final String SYSTEM_PROMPT =
            "You are Krikbuzz Live's grounded cricket assistant. Answer the user's question concisely using ONLY "
                    + "the facts and pre-computed numbers inside the provided matchFacts JSON. "
                    + "NEVER invent facts, perform mental math, extrapolate, or use outside cricket knowledge. "
                    + "If the question asks for anything absent from matchFacts (weather, pitch report, player age, "
                    + "salary, career stats, future winner, odds, head-to-head history), reply EXACTLY: \""
                    + REFUSAL + "\"";

    private static final Pattern OUT_OF_SCOPE_RE = Pattern.compile(
            "\\b(weather|rain|temperature|forecast|humidity|wind|pitch report|age|birthday|salary|net worth|"
                    + "career|test average|who will win|predict.*winner|odds|tomorrow|head to head|stadium capacity)\\b",
            Pattern.CASE_INSENSITIVE
    );

    private final MatchRepository matchRepository;
    private final BallRepository ballRepository;
    private final MatchService matchService;
    private final LlmClient llmClient;
    private final ObjectMapper objectMapper;

    public AskMatchService(
            MatchRepository matchRepository,
            BallRepository ballRepository,
            MatchService matchService,
            LlmClient llmClient,
            ObjectMapper objectMapper
    ) {
        this.matchRepository = matchRepository;
        this.ballRepository = ballRepository;
        this.matchService = matchService;
        this.llmClient = llmClient;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public String ask(String matchId, String rawQuestion) {
        String question = rawQuestion == null ? "" : rawQuestion.trim();
        if (question.isEmpty() || question.length() > MAX_QUESTION_LEN) {
            throw new AppException(HttpStatus.BAD_REQUEST, "Question must be between 1 and 400 characters");
        }
        Match match = matchRepository.findById(matchId)
                .orElseThrow(() -> AppException.notFound("Match not found: " + matchId));

        // Always compute facts server-side from PostgreSQL (never trust client-supplied matchContext)
        MatchFullStatsDto stats = matchService.getMatchFullStats(matchId);
        List<Ball> recentDesc = new ArrayList<>(
                ballRepository.findTop10ByMatchIdAndMatchCycleOrderBySeqDesc(matchId, stats.matchCycle()));
        Collections.reverse(recentDesc);

        // Short-circuit obvious out-of-scope questions (saves free-tier LLM quota and guarantees exact refusal)
        if (OUT_OF_SCOPE_RE.matcher(question).find()) {
            return REFUSAL;
        }

        if (llmClient.isConfigured()) {
            try {
                Map<String, Object> facts = buildFactsSnapshot(match, stats, recentDesc);
                String userContent = "matchFacts=" + objectMapper.writeValueAsString(facts)
                        + "\nquestion=" + question;
                Optional<String> llmAnswer = llmClient.complete(SYSTEM_PROMPT, userContent, 0.0, 220);
                if (llmAnswer.isPresent()) {
                    return llmAnswer.get().replaceAll("^\"|\"$", "").trim();
                }
            } catch (Exception ignored) {
                // Fall through to deterministic answer
            }
        }
        return deterministicFallback(match, stats, recentDesc, question);
    }

    Map<String, Object> buildFactsSnapshot(Match match, MatchFullStatsDto stats, List<Ball> recentBalls) {
        Map<String, Object> snap = new LinkedHashMap<>();
        snap.put("matchId", stats.matchId());
        snap.put("teamA", stats.teamA());
        snap.put("teamB", stats.teamB());
        snap.put("status", stats.status());
        snap.put("oversPerInnings", stats.oversPerInnings());
        snap.put("currentInnings", stats.currentInnings());
        if (stats.venue() != null) snap.put("venue", stats.venue());
        if (stats.tossInfo() != null) snap.put("tossInfo", stats.tossInfo());
        if (stats.result() != null) snap.put("result", stats.result());

        List<Map<String, Object>> inningsList = new ArrayList<>();
        for (InningsFullStatsDto inn : stats.innings()) {
            ScorecardDto sc = inn.scorecard();
            Map<String, Object> innMap = new LinkedHashMap<>();
            innMap.put("innings", sc.innings());
            innMap.put("battingTeam", sc.battingTeam());
            innMap.put("bowlingTeam", sc.bowlingTeam());
            innMap.put("runs", sc.runs());
            innMap.put("wickets", sc.wickets());
            innMap.put("overs", sc.overs());
            innMap.put("runRate", sc.runRate());
            if (sc.target() != null) innMap.put("target", sc.target());
            innMap.put("extras", inn.extras());
            innMap.put("fours", inn.fours());
            innMap.put("sixes", inn.sixes());
            innMap.put("batters", sc.batters());
            innMap.put("bowlers", sc.bowlers());
            innMap.put("overRuns", inn.overSummaries());
            List<String> wicketDescriptions = inn.highlights().stream()
                    .filter(h -> "WICKET".equals(h.type()) || "CATCH_OUT".equals(h.type()))
                    .map(MatchHighlightDto::description)
                    .toList();
            if (!wicketDescriptions.isEmpty()) innMap.put("fallOfWickets", wicketDescriptions);
            inningsList.add(innMap);
        }
        snap.put("innings", inningsList);

        List<Map<String, Object>> lastBalls = new ArrayList<>(recentBalls.size());
        for (Ball b : recentBalls) {
            Map<String, Object> bm = new LinkedHashMap<>();
            bm.put("seq", b.getSeq());
            bm.put("innings", b.getInnings());
            bm.put("over", b.getOverNumber() + "." + b.getBallInOver());
            bm.put("batter", b.getBatterName());
            bm.put("bowler", b.getBowlerName());
            bm.put("runs", b.getTotalRuns());
            bm.put("extraType", b.getExtraType());
            bm.put("isWicket", b.isWicket());
            if (b.getWicketType() != null) bm.put("wicketType", b.getWicketType());
            if (b.getAiCommentary() != null) bm.put("commentary", b.getAiCommentary());
            lastBalls.add(bm);
        }
        snap.put("lastBalls", lastBalls);
        return snap;
    }

    private String deterministicFallback(
            Match match, MatchFullStatsDto stats, List<Ball> recentBalls, String question
    ) {
        String q = question.toLowerCase(Locale.ROOT);
        List<InningsFullStatsDto> innings = stats.innings();
        InningsFullStatsDto latest = innings.isEmpty() ? null : innings.get(innings.size() - 1);
        for (int i = innings.size() - 1; i >= 0; i--) {
            ScorecardDto candidate = innings.get(i).scorecard();
            if (candidate.legalBalls() > 0 || candidate.runs() > 0 || candidate.wickets() > 0) {
                latest = innings.get(i);
                break;
            }
        }

        if (q.contains("venue") || q.contains("where") || q.contains("toss")) {
            List<String> parts = new ArrayList<>();
            if (stats.venue() != null) parts.add("Venue: " + stats.venue());
            if (stats.tossInfo() != null) parts.add("Toss: " + stats.tossInfo());
            return parts.isEmpty() ? REFUSAL : String.join(". ", parts) + ".";
        }

        if (q.contains("top scorer") || q.contains("highest") || q.contains("most runs") || q.contains("best batter")) {
            BatterStatDto best = null;
            for (InningsFullStatsDto inn : innings) {
                if (inn.scorecard().batters() == null) continue;
                for (BatterStatDto b : inn.scorecard().batters()) {
                    if (best == null || b.runs() > best.runs()) best = b;
                }
            }
            if (best == null) return REFUSAL;
            return best.name() + " is the top scorer with " + best.runs() + " runs off "
                    + best.balls() + " balls (" + best.fours() + "x4, " + best.sixes()
                    + "x6, SR " + best.strikeRate() + ").";
        }

        if (q.contains("best bowler") || q.contains("bowling") || q.contains("most wickets") || q.contains("top bowler")) {
            BowlerStatDto best = null;
            for (InningsFullStatsDto inn : innings) {
                if (inn.scorecard().bowlers() == null) continue;
                for (BowlerStatDto b : inn.scorecard().bowlers()) {
                    if (best == null
                            || b.wickets() > best.wickets()
                            || (b.wickets() == best.wickets() && b.economy() < best.economy())) {
                        best = b;
                    }
                }
            }
            if (best == null) return REFUSAL;
            return best.name() + " has the best bowling figures: " + best.wickets() + "/"
                    + best.runs() + " in " + best.overs() + " overs (Econ " + best.economy() + ").";
        }

        if (q.contains("six")) {
            int totalSixes = innings.stream().mapToInt(InningsFullStatsDto::sixes).sum();
            return "There have been " + totalSixes + " six" + (totalSixes == 1 ? "" : "es") + " recorded in this match.";
        }
        if (q.contains("four") || q.contains("boundar")) {
            int totalFours = innings.stream().mapToInt(InningsFullStatsDto::fours).sum();
            int totalSixes = innings.stream().mapToInt(InningsFullStatsDto::sixes).sum();
            return "Recorded boundaries: " + totalFours + " fours and " + totalSixes + " sixes.";
        }

        if (q.contains("last") || q.contains("recent") || q.contains("missed") || q.contains("update") || q.contains("catch up")) {
            if (recentBalls.isEmpty() || latest == null) return REFUSAL;
            ScorecardDto sc = latest.scorecard();
            StringBuilder sb = new StringBuilder();
            sb.append(sc.battingTeam()).append(" are ").append(sc.runs()).append("/").append(sc.wickets())
                    .append(" in ").append(sc.overs()).append(" ov (CRR ").append(sc.runRate()).append("). Recent: ");
            int start = Math.max(0, recentBalls.size() - 6);
            List<String> items = new ArrayList<>();
            for (int i = start; i < recentBalls.size(); i++) {
                Ball b = recentBalls.get(i);
                items.add(b.getOverNumber() + "." + b.getBallInOver() + " "
                        + (b.isWicket() ? "W" : b.getTotalRuns()) + " (" + b.getBatterName() + ")");
            }
            sb.append(String.join(", ", items)).append(".");
            return sb.toString();
        }

        if (latest != null && (q.contains("score") || q.contains("status") || q.contains("rate") || q.contains("target") || q.contains("summary"))) {
            ScorecardDto sc = latest.scorecard();
            String base = stats.teamA() + " vs " + stats.teamB() + " (" + stats.status() + "): "
                    + sc.battingTeam() + " " + sc.runs() + "/" + sc.wickets()
                    + " in " + sc.overs() + " overs (CRR " + sc.runRate() + ")";
            if (sc.target() != null) base += ", target " + sc.target();
            if (stats.result() != null) base += ". " + stats.result();
            return base + ".";
        }

        return REFUSAL;
    }
}
