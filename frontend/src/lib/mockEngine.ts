import {
  Ball,
  BatterStat,
  BowlerStat,
  CreateMatchPayload,
  InningsFullStats,
  InningsSummary,
  LeaderboardEntry,
  MatchData,
  MatchFullStats,
  MatchHighlight,
  OverSummary,
  PlayerRole,
  Prediction,
  Scorecard,
  SimulateBallPayload,
} from "@/types/krikbuzz";

export const OVERS_PER_INNINGS = 5;
export const TOTAL_LEGAL_BALLS = OVERS_PER_INNINGS * 6;

const TEAM_A_BATTERS = [
  "R. Sharma",
  "V. Kohli",
  "S. Yadav",
  "H. Pandya",
  "R. Jadeja",
  "K. Rahul",
  "R. Pant",
  "S. Gill",
];
const TEAM_B_BATTERS = [
  "T. Head",
  "M. Marsh",
  "S. Smith",
  "G. Maxwell",
  "M. Stoinis",
  "T. David",
  "P. Cummins",
];
const TEAM_A_BOWLERS = ["J. Bumrah", "M. Shami", "M. Siraj", "H. Pandya", "R. Jadeja"];
const TEAM_B_BOWLERS = ["M. Starc", "P. Cummins", "J. Hazlewood", "A. Zampa", "G. Maxwell"];

const OUT_OF_SCOPE_RE =
  /\b(weather|rain|temperature|forecast|humidity|wind|pitch report|age|birthday|salary|career|who will win|odds|tomorrow|stadium capacity)\b/i;

export const MOCK_REFUSAL =
  "I can only answer based on the recorded match data, and that information isn't available.";

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export function bucketIndex(bucket: "0-5" | "6-10" | "11+"): number {
  if (bucket === "0-5") return 0;
  if (bucket === "6-10") return 1;
  return 2;
}

export function runsToBucketIndex(runs: number): number {
  if (runs <= 5) return 0;
  if (runs <= 10) return 1;
  return 2;
}

export function scoreBucket(bucket: "0-5" | "6-10" | "11+", actualRuns: number): number {
  const diff = Math.abs(bucketIndex(bucket) - runsToBucketIndex(actualRuns));
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}

export function commentaryForBall(ball: Omit<Ball, "aiCommentary">): string {
  if (ball.isWicket) {
    return `WICKET! ${ball.bowlerName} breaks through — ${ball.batterName} departs (${(
      ball.wicketType || "OUT"
    )
      .replace("_", " ")
      .toLowerCase()})!`;
  }
  if (ball.extraType === "WIDE") {
    return `Wide outside off from ${ball.bowlerName}; extra run gifted to the batting side.`;
  }
  if (ball.extraType === "NO_BALL") {
    return `No-ball! ${ball.bowlerName} oversteps — ${ball.totalRuns} added and a free hit coming up.`;
  }
  if (ball.runsBatter === 6) {
    return `MASSIVE SIX! ${ball.batterName} sends ${ball.bowlerName} deep over long-on.`;
  }
  if (ball.runsBatter === 4) {
    return `Cracking FOUR! ${ball.batterName} threads the gap past cover off ${ball.bowlerName}.`;
  }
  if (ball.runsBatter === 0) {
    return `Dot ball! Sharp length from ${ball.bowlerName}, ${ball.batterName} watches it closely.`;
  }
  return `${ball.batterName} nudges ${ball.bowlerName} for ${ball.runsBatter} ${
    ball.runsBatter === 1 ? "run" : "runs"
  }, rotating strike smoothly.`;
}

function inningsTeams(state: MockEngineState, innings: number) {
  const firstIsA = state.battingFirstTeam.toLowerCase() === state.teamA.toLowerCase();
  const battingIsA = innings === 1 ? firstIsA : !firstIsA;
  const batters = state.customSquads
    ? battingIsA ? state.teamASquad : state.teamBSquad
    : battingIsA ? TEAM_A_BATTERS : TEAM_B_BATTERS;
  const bowlers = state.customSquads
    ? battingIsA ? state.teamBSquad : state.teamASquad
    : battingIsA ? TEAM_B_BOWLERS : TEAM_A_BOWLERS;
  return {
    battingTeam: battingIsA ? state.teamA : state.teamB,
    bowlingTeam: battingIsA ? state.teamB : state.teamA,
    batters,
    bowlers,
  };
}

function buildScorecard(
  state: MockEngineState,
  innings: number,
  balls: Ball[],
  currentOver: number,
  target: number | null
): Scorecard {
  const { battingTeam, bowlingTeam } = inningsTeams(state, innings);
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  const batters = new Map<string, BatterStat>();
  const bowlers = new Map<string, BowlerStat>();

  for (const b of balls) {
    runs += b.totalRuns;
    if (b.isLegal) legalBalls += 1;
    if (b.isWicket) wickets += 1;

    const bat = batters.get(b.batterName) || {
      name: b.batterName,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      strikeRate: 0,
      out: false,
      wicketType: null,
    };
    if (b.extraType !== "WIDE") bat.balls += 1;
    bat.runs += b.runsBatter;
    if (b.runsBatter === 4) bat.fours += 1;
    if (b.runsBatter === 6) bat.sixes += 1;
    if (b.isWicket) {
      const outName = b.playerOut || b.batterName;
      if (outName === b.batterName) {
        bat.out = true;
        bat.wicketType = b.wicketType;
      } else {
        const outBat = batters.get(outName) || {
          name: outName,
          runs: 0,
          balls: 0,
          fours: 0,
          sixes: 0,
          strikeRate: 0,
          out: false,
          wicketType: null,
        };
        outBat.out = true;
        outBat.wicketType = b.wicketType;
        batters.set(outName, outBat);
      }
    }
    bat.strikeRate = bat.balls > 0 ? round2((bat.runs * 100) / bat.balls) : 0;
    batters.set(b.batterName, bat);

    const bowl = bowlers.get(b.bowlerName) || {
      name: b.bowlerName,
      legalBalls: 0,
      overs: "0.0",
      runs: 0,
      wickets: 0,
      economy: 0,
    };
    if (b.isLegal) bowl.legalBalls += 1;
    if (b.extraType !== "BYE" && b.extraType !== "LEG_BYE") {
      bowl.runs += b.totalRuns;
    }
    if (b.isWicket && b.wicketType !== "RUN_OUT") bowl.wickets += 1;
    bowl.overs = formatOvers(bowl.legalBalls);
    bowl.economy = bowl.legalBalls > 0 ? round2((bowl.runs * 6) / bowl.legalBalls) : 0;
    bowlers.set(b.bowlerName, bowl);
  }

  return {
    innings,
    battingTeam,
    bowlingTeam,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: legalBalls > 0 ? round2((runs * 6) / legalBalls) : 0,
    target,
    currentOver,
    batters: Array.from(batters.values()),
    bowlers: Array.from(bowlers.values()),
  };
}

export interface MockEngineState {
  matchId: string;
  teamA: string;
  teamB: string;
  battingFirstTeam: string;
  oversPerInnings: number;
  mode: "MANUAL" | "SIMULATED";
  simulatorPaused: boolean;
  status: string;
  venue: string | null;
  tossInfo: string | null;
  teamASquad: string[];
  teamBSquad: string[];
  teamARoles?: Record<string, PlayerRole>;
  teamBRoles?: Record<string, PlayerRole>;
  scheduledAt?: string | null;
  customSquads?: boolean;
  innings: number;
  seq: number;
  target: number | null;
  inningsBalls: Ball[];
  allBalls: Ball[];
  summaries: InningsSummary[];
  leaderboard: LeaderboardEntry[];
  predictions: Prediction[];
  nextPredId: number;
}

const SCRIPTED_OPENING: Array<{
  runsBatter: number;
  runsExtras: number;
  extraType: string;
  isWicket: boolean;
  wicketType: string | null;
}> = [
  { runsBatter: 4, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null },
  { runsBatter: 1, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null },
  { runsBatter: 6, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null },
  { runsBatter: 0, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null },
  { runsBatter: 2, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null },
  { runsBatter: 1, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null },
  // Over 2
  { runsBatter: 0, runsExtras: 0, extraType: "NONE", isWicket: true, wicketType: "CAUGHT" },
  { runsBatter: 4, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null },
  { runsBatter: 0, runsExtras: 1, extraType: "WIDE", isWicket: false, wicketType: null },
  { runsBatter: 1, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null },
  { runsBatter: 0, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null },
  { runsBatter: 2, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null },
  { runsBatter: 1, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null },
  // Over 3
  { runsBatter: 6, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null },
  { runsBatter: 4, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null },
  { runsBatter: 1, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null },
  { runsBatter: 2, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null },
  { runsBatter: 0, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null },
  { runsBatter: 4, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null },
  // Over 4 (in progress: 3 balls -> 3.3 overs, 70% complete, live Over 4!)
  { runsBatter: 1, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null },
  { runsBatter: 6, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null },
  { runsBatter: 0, runsExtras: 0, extraType: "NONE", isWicket: true, wicketType: "BOWLED" },
];

export function createInitialMockState(
  matchId: string,
  custom?: CreateMatchPayload
): MockEngineState {
  if (custom) {
    const teamA = custom.teamA.trim();
    const teamB = custom.teamB.trim();
    return {
      matchId,
      teamA,
      teamB,
      battingFirstTeam: custom.battingFirst?.trim() || teamA,
      oversPerInnings: custom.oversPerInnings || 20,
      mode: custom.mode || "MANUAL",
      simulatorPaused: custom.mode === "MANUAL",
      status: custom.status || "LIVE",
      venue: custom.venue?.trim() || null,
      tossInfo: custom.tossInfo?.trim() || null,
      teamASquad: custom.teamASquad?.length ? [...custom.teamASquad] : [],
      teamBSquad: custom.teamBSquad?.length ? [...custom.teamBSquad] : [],
      teamARoles: custom.teamARoles ? { ...custom.teamARoles } : {},
      teamBRoles: custom.teamBRoles ? { ...custom.teamBRoles } : {},
      scheduledAt: custom.scheduledAt || null,
      customSquads: true,
      innings: 1,
      seq: 0,
      target: null,
      inningsBalls: [],
      allBalls: [],
      summaries: [],
      leaderboard: [],
      predictions: [],
      nextPredId: 1,
    };
  }

  const state: MockEngineState = {
    matchId,
    teamA: "IND",
    teamB: "AUS",
    battingFirstTeam: "IND",
    oversPerInnings: OVERS_PER_INNINGS,
    mode: "SIMULATED",
    simulatorPaused: false,
    status: "LIVE",
    venue: "Demo Arena",
    tossInfo: "IND won the toss and elected to bat",
    teamASquad: [...TEAM_A_BATTERS],
    teamBSquad: [...TEAM_B_BOWLERS],
    innings: 1,
    seq: 0,
    target: null,
    inningsBalls: [],
    allBalls: [],
    summaries: [],
    leaderboard: [
      {
        rank: 1,
        userId: "u-aarav",
        name: "Aarav M.",
        points: 23,
        correctPredictions: 2,
        totalPredictions: 3,
      },
      {
        rank: 2,
        userId: "u-priya",
        name: "Priya K.",
        points: 20,
        correctPredictions: 2,
        totalPredictions: 3,
      },
      {
        rank: 3,
        userId: "u-kabir",
        name: "Kabir S.",
        points: 13,
        correctPredictions: 1,
        totalPredictions: 3,
      },
      {
        rank: 4,
        userId: "u-meera",
        name: "Meera R.",
        points: 6,
        correctPredictions: 0,
        totalPredictions: 2,
      },
    ],
    predictions: [],
    nextPredId: 1,
  };

  for (const d of SCRIPTED_OPENING) {
    stepMockDelivery(state, d, false);
  }
  return state;
}

export function stepMockDelivery(
  state: MockEngineState,
  forced?: SimulateBallPayload,
  deferCommentary = true
): {
  ball: Ball;
  scorecard: Scorecard;
  match: MatchData;
  completedSummary: InningsSummary | null;
  leaderboardUpdated: boolean;
  pendingCommentary: string | null;
} {
  const legalBefore = state.inningsBalls.filter((b) => b.isLegal).length;
  const wicketsBefore = state.inningsBalls.filter((b) => b.isWicket).length;
  const over = Math.floor(legalBefore / 6) + 1;
  const ballInOver = (legalBefore % 6) + 1;

  const { battingTeam: curBatTeam, bowlingTeam: curBowlTeam, batters, bowlers } = inningsTeams(
    state,
    state.innings
  );
  const batterName =
    forced?.batterName?.trim() ||
    (batters.length
      ? batters[Math.min(wicketsBefore, batters.length - 1)]
      : `${curBatTeam} Batter ${Math.min(wicketsBefore + 1, 11)}`);
  const bowlerName =
    forced?.bowlerName?.trim() ||
    (bowlers.length ? bowlers[(over - 1) % bowlers.length] : `${curBowlTeam} Bowler ${((over - 1) % 5) + 1}`);

  const hasForcedOutcome =
    forced &&
    (forced.runsBatter !== undefined ||
      forced.runsExtras !== undefined ||
      forced.extraType !== undefined ||
      forced.isWicket !== undefined);

  let outcome: {
    runsBatter: number;
    runsExtras: number;
    extraType: string;
    isWicket: boolean;
    wicketType: string | null;
  };
  if (hasForcedOutcome) {
    outcome = {
      runsBatter: forced.runsBatter ?? 0,
      runsExtras: forced.runsExtras ?? 0,
      extraType: forced.extraType || "NONE",
      isWicket: Boolean(forced.isWicket),
      wicketType: forced.isWicket ? forced.wicketType || "OUT" : null,
    };
  } else {
    const r = Math.random() * 100;
    if (r < 18) outcome = { runsBatter: 0, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null };
    else if (r < 44) outcome = { runsBatter: 1, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null };
    else if (r < 60) outcome = { runsBatter: 2, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null };
    else if (r < 76) outcome = { runsBatter: 4, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null };
    else if (r < 87) outcome = { runsBatter: 6, runsExtras: 0, extraType: "NONE", isWicket: false, wicketType: null };
    else if (r < 93) outcome = { runsBatter: 0, runsExtras: 0, extraType: "NONE", isWicket: true, wicketType: Math.random() > 0.5 ? "CAUGHT" : "BOWLED" };
    else if (r < 97) outcome = { runsBatter: 0, runsExtras: 1, extraType: "WIDE", isWicket: false, wicketType: null };
    else outcome = { runsBatter: 1, runsExtras: 1, extraType: "NO_BALL", isWicket: false, wicketType: null };
  }

  const isLegal = outcome.extraType !== "WIDE" && outcome.extraType !== "NO_BALL";
  const seq = state.seq + 1;
  state.seq = seq;

  const legalAfter = legalBefore + (isLegal ? 1 : 0);
  const runsBefore = state.inningsBalls.reduce((sum, b) => sum + b.totalRuns, 0);
  const totalRunsBall = outcome.runsBatter + outcome.runsExtras;
  const totalRunsAfter = runsBefore + totalRunsBall;
  const wicketsAfter = wicketsBefore + (outcome.isWicket ? 1 : 0);

  const partialBall: Omit<Ball, "aiCommentary"> = {
    seq,
    matchId: state.matchId,
    innings: state.innings,
    over,
    ballInOver,
    isLegal,
    runsBatter: outcome.runsBatter,
    runsExtras: outcome.runsExtras,
    totalRuns: totalRunsBall,
    extraType: outcome.extraType,
    isWicket: outcome.isWicket,
    wicketType: outcome.wicketType,
    batterName,
    nonStriker: forced?.nonStriker || null,
    playerOut: outcome.isWicket ? forced?.playerOut || batterName : null,
    bowlerName,
    scorecard: {
      runs: totalRunsAfter,
      wickets: wicketsAfter,
      overs: formatOvers(legalAfter),
      runRate: legalAfter > 0 ? round2((totalRunsAfter * 6) / legalAfter) : 0,
    },
    createdAt: new Date().toISOString(),
  };

  const customCommentary = forced?.commentary?.trim();
  const wantsAi = forced?.generateAiCommentary !== false;
  const fullCommentary = customCommentary || (wantsAi ? commentaryForBall(partialBall) : null);
  const ball: Ball = {
    ...partialBall,
    aiCommentary: customCommentary ? customCommentary : deferCommentary ? null : fullCommentary,
  };

  state.inningsBalls.push(ball);
  state.allBalls.push(ball);

  const overCompleted = isLegal && legalAfter > 0 && legalAfter % 6 === 0;
  const totalLegalBalls = state.oversPerInnings * 6;
  const inningsCompleted =
    wicketsAfter >= 10 ||
    legalAfter >= totalLegalBalls ||
    (state.innings === 2 && state.target !== null && totalRunsAfter >= state.target);

  let leaderboardUpdated = false;
  if (overCompleted || inningsCompleted) {
    const runsByOver = new Map<number, number>();
    for (const ib of state.inningsBalls) {
      runsByOver.set(ib.over, (runsByOver.get(ib.over) || 0) + ib.totalRuns);
    }
    for (const p of state.predictions) {
      if (!p.scored && p.innings === state.innings && (p.over === over || inningsCompleted)) {
        const overRuns = runsByOver.get(p.over);
        if (overRuns !== undefined) {
          p.pointsAwarded = scoreBucket(p.bucket, overRuns);
          p.scored = true;
          leaderboardUpdated = true;
        }
      }
    }
    if (leaderboardUpdated) {
      const userPts = state.predictions
        .filter((p) => p.scored)
        .reduce((acc, p) => acc + p.pointsAwarded, 0);
      const userCorrect = state.predictions.filter((p) => p.scored && p.pointsAwarded === 10).length;
      const userTotal = state.predictions.filter((p) => p.scored).length;
      const withoutMe = state.leaderboard.filter((e) => e.userId !== "local-user");
      withoutMe.push({
        rank: 0,
        userId: "local-user",
        name: "You",
        points: userPts,
        correctPredictions: userCorrect,
        totalPredictions: userTotal,
      });
      withoutMe.sort((a, b) => b.points - a.points || b.correctPredictions - a.correctPredictions);
      state.leaderboard = withoutMe.map((e, idx) => ({ ...e, rank: idx + 1 }));
    }
  }

  let completedSummary: InningsSummary | null = null;
  const scBeforeReset = buildScorecard(
    state,
    state.innings,
    state.inningsBalls,
    Math.floor(legalAfter / 6) + 1,
    state.target
  );

  if (inningsCompleted) {
    const topBat = [...(scBeforeReset.batters || [])].sort((a, b) => b.runs - a.runs)[0];
    const topBowl = [...(scBeforeReset.bowlers || [])].sort(
      (a, b) => b.wickets - a.wickets || a.economy - b.economy
    )[0];
    completedSummary = {
      innings: state.innings,
      highlights: [
        `${scBeforeReset.battingTeam} posted ${scBeforeReset.runs}/${scBeforeReset.wickets} in ${scBeforeReset.overs} overs (RR ${scBeforeReset.runRate}).`,
        topBat
          ? `Top scorer: ${topBat.name} with ${topBat.runs} off ${topBat.balls} (${topBat.fours}x4, ${topBat.sixes}x6).`
          : `Strong boundary intent throughout the innings.`,
        topBowl
          ? `Pick of the bowlers: ${topBowl.name} (${topBowl.wickets}/${topBowl.runs}, Econ ${topBowl.economy}).`
          : `Tight bowling phases kept the run rate in check.`,
      ],
      createdAt: new Date().toISOString(),
    };
    state.summaries = [
      ...state.summaries.filter((s) => s.innings !== state.innings),
      completedSummary,
    ];

    if (state.innings === 1) {
      state.target = scBeforeReset.runs + 1;
      state.innings = 2;
      state.inningsBalls = [];
    } else if (state.mode === "MANUAL") {
      state.status = "COMPLETED";
    } else {
      state.innings = 1;
      state.target = null;
      state.inningsBalls = [];
      state.allBalls = [];
      state.summaries = [];
    }
  }

  const nextOver =
    inningsCompleted && state.status !== "COMPLETED"
      ? 1
      : Math.min(state.oversPerInnings, Math.floor(legalAfter / 6) + (overCompleted && inningsCompleted ? 0 : 1));
  // Switch emitted scorecard immediately when starting Innings 2 (or looping demo), keeping the completed innings score on the ball itself
  const emittedScorecard =
    inningsCompleted && state.status === "COMPLETED"
      ? scBeforeReset
      : buildScorecard(state, state.innings, state.inningsBalls, nextOver, state.target);
  const { battingTeam, bowlingTeam } = inningsTeams(state, state.innings);

  const match: MatchData = {
    id: state.matchId,
    teamA: state.teamA,
    teamB: state.teamB,
    status: state.status,
    currentInnings: state.innings,
    currentOver: nextOver,
    lastSeq: state.seq,
    oversPerInnings: state.oversPerInnings,
    battingTeam,
    bowlingTeam,
    mode: state.mode,
    simulatorPaused: state.simulatorPaused,
    teamASquad: state.teamASquad,
    teamBSquad: state.teamBSquad,
    teamARoles: state.teamARoles || {},
    teamBRoles: state.teamBRoles || {},
    scheduledAt: state.scheduledAt || null,
    tossInfo: state.tossInfo,
    venue: state.venue,
    result: computeMockResult(state, emittedScorecard),
    scorecard: emittedScorecard,
    inningsSummaries: state.summaries,
  };

  return {
    ball,
    scorecard: emittedScorecard,
    match,
    completedSummary,
    leaderboardUpdated,
    pendingCommentary: customCommentary ? null : fullCommentary,
  };
}

function computeMockResult(state: MockEngineState, sc: Scorecard): string | null {
  if (state.status.toUpperCase() !== "COMPLETED") return null;
  const team1 = state.battingFirstTeam;
  const team2 = team1.toLowerCase() === state.teamA.toLowerCase() ? state.teamB : state.teamA;
  if (state.innings < 2 || state.target == null) {
    return sc.runs > 0 ? `${team1} posted ${sc.runs} runs (Match ended)` : "Match completed";
  }
  const inn1Runs = state.target - 1;
  const inn2Runs = sc.runs;
  if (inn1Runs > inn2Runs) {
    const diff = inn1Runs - inn2Runs;
    return `${team1} won by ${diff} ${diff === 1 ? "run" : "runs"}`;
  }
  if (inn2Runs > inn1Runs) {
    const wicketsLeft = Math.max(0, 10 - sc.wickets);
    return `${team2} won by ${wicketsLeft} ${wicketsLeft === 1 ? "wicket" : "wickets"}`;
  }
  return "Match tied";
}

export function buildMatchSnapshot(state: MockEngineState): MatchData {
  const legalBalls = state.inningsBalls.filter((b) => b.isLegal).length;
  const currentOver = Math.floor(legalBalls / 6) + 1;
  const { battingTeam, bowlingTeam } = inningsTeams(state, state.innings);
  const scorecard = buildScorecard(state, state.innings, state.inningsBalls, currentOver, state.target);
  return {
    id: state.matchId,
    teamA: state.teamA,
    teamB: state.teamB,
    status: state.status,
    currentInnings: state.innings,
    currentOver,
    lastSeq: state.seq,
    oversPerInnings: state.oversPerInnings,
    battingTeam,
    bowlingTeam,
    mode: state.mode,
    simulatorPaused: state.simulatorPaused,
    teamASquad: state.teamASquad,
    teamBSquad: state.teamBSquad,
    teamARoles: state.teamARoles || {},
    teamBRoles: state.teamBRoles || {},
    scheduledAt: state.scheduledAt || null,
    tossInfo: state.tossInfo,
    venue: state.venue,
    result: computeMockResult(state, scorecard),
    scorecard,
    inningsSummaries: state.summaries,
  };
}

export function answerMockQuestion(state: MockEngineState, question: string): string {
  const q = question.toLowerCase();
  if (OUT_OF_SCOPE_RE.test(q)) {
    return MOCK_REFUSAL;
  }
  if (state.allBalls.length === 0) {
    return `Innings ${state.innings} is just starting — no deliveries have been recorded yet.`;
  }
  const activeBalls = state.inningsBalls.length > 0 ? state.inningsBalls : state.allBalls;
  const activeInnings = state.inningsBalls.length > 0 ? state.innings : activeBalls[activeBalls.length - 1].innings;
  const sc =
    state.inningsBalls.length > 0
      ? buildMatchSnapshot(state).scorecard
      : buildScorecard(state, activeInnings, activeBalls, Math.max(1, Math.ceil(activeBalls.filter((b) => b.isLegal).length / 6)), null);
  if (q.includes("top scorer") || q.includes("most runs") || q.includes("best batter")) {
    const top = [...(sc.batters || [])].sort((a, b) => b.runs - a.runs)[0];
    return top
      ? `${top.name} is the top scorer with ${top.runs} runs off ${top.balls} balls (${top.fours}x4, ${top.sixes}x6, SR ${top.strikeRate}).`
      : MOCK_REFUSAL;
  }
  if (q.includes("bowler") || q.includes("wicket")) {
    const best = [...(sc.bowlers || [])].sort(
      (a, b) => b.wickets - a.wickets || a.economy - b.economy
    )[0];
    return best
      ? `${best.name} has the best bowling figures: ${best.wickets}/${best.runs} in ${best.overs} overs (Econ ${best.economy}).`
      : MOCK_REFUSAL;
  }
  if (q.includes("six")) {
    const sixes = state.inningsBalls.filter((b) => b.runsBatter === 6).length;
    return `There have been ${sixes} six(es) hit in Innings ${state.innings}.`;
  }
  if (q.includes("four") || q.includes("boundar")) {
    const fours = state.inningsBalls.filter((b) => b.runsBatter === 4).length;
    const sixes = state.inningsBalls.filter((b) => b.runsBatter === 6).length;
    return `There have been ${fours} four(s) and ${sixes} six(es) in Innings ${state.innings}.`;
  }
  if (q.includes("venue") || q.includes("stadium") || q.includes("where")) {
    return state.venue
      ? `This match is being played at ${state.venue}.`
      : MOCK_REFUSAL;
  }
  if (q.includes("toss")) {
    return state.tossInfo ? `Toss update: ${state.tossInfo}.` : MOCK_REFUSAL;
  }
  if (q.includes("team") || q.includes("squad") || q.includes("player") || q.includes("playing")) {
    return `${state.teamA}: ${state.teamASquad.join(", ") || "TBD"}. ${state.teamB}: ${
      state.teamBSquad.join(", ") || "TBD"
    }.`;
  }
  if (q.includes("score") || q.includes("run rate") || q.includes("status") || q.includes("summary") || q.includes("explain")) {
    return `${state.teamA} vs ${state.teamB} (${state.status})${
      state.venue ? ` at ${state.venue}` : ""
    }: ${sc.battingTeam} are ${sc.runs}/${sc.wickets} in ${sc.overs} overs (CRR ${sc.runRate})${
      sc.target ? `, chasing target ${sc.target}.` : "."
    }`;
  }
  return MOCK_REFUSAL;
}

export function seedDefaultMockEngines(map: Map<string, MockEngineState>) {
  if (!map.has("demo")) {
    const liveDemo = createInitialMockState("demo");
    liveDemo.teamA = "India";
    liveDemo.teamB = "Australia";
    liveDemo.battingFirstTeam = "India";
    liveDemo.tossInfo = "India won the toss and elected to bat";
    liveDemo.teamARoles = {
      "R. Sharma": "BATTER", "V. Kohli": "BATTER", "S. Yadav": "BATTER", "K. Rahul": "BATTER",
      "R. Pant": "WICKET_KEEPER", "S. Gill": "BATTER", "H. Pandya": "ALL_ROUNDER", "R. Jadeja": "ALL_ROUNDER",
    };
    liveDemo.teamBRoles = {
      "M. Starc": "BOWLER", "P. Cummins": "BOWLER", "J. Hazlewood": "BOWLER",
      "A. Zampa": "BOWLER", "G. Maxwell": "ALL_ROUNDER",
    };
    map.set("demo", liveDemo);
  }
  if (!map.has("eng-vs-nz")) {
    map.set(
      "eng-vs-nz",
      createInitialMockState("eng-vs-nz", {
        id: "eng-vs-nz",
        teamA: "England",
        teamB: "New Zealand",
        battingFirst: "England",
        oversPerInnings: 20,
        venue: "Lord's, London",
        tossInfo: "Toss scheduled 30 mins before start",
        mode: "MANUAL",
        status: "UPCOMING",
        teamASquad: [
          "J. Buttler", "P. Salt", "W. Jacks", "J. Root", "H. Brook",
          "L. Livingstone", "M. Ali", "S. Curran", "J. Archer", "A. Rashid", "M. Wood",
        ],
        teamBSquad: [
          "D. Conway", "F. Allen", "K. Williamson", "R. Ravindra", "D. Mitchell",
          "G. Phillips", "M. Santner", "T. Southee", "T. Boult", "L. Ferguson", "M. Henry",
        ],
        teamARoles: {
          "J. Buttler": "WICKET_KEEPER", "P. Salt": "BATTER", "W. Jacks": "ALL_ROUNDER", "J. Root": "BATTER",
          "H. Brook": "BATTER", "L. Livingstone": "ALL_ROUNDER", "M. Ali": "ALL_ROUNDER",
          "S. Curran": "ALL_ROUNDER", "J. Archer": "BOWLER", "A. Rashid": "BOWLER", "M. Wood": "BOWLER",
        },
        teamBRoles: {
          "D. Conway": "WICKET_KEEPER", "F. Allen": "BATTER", "K. Williamson": "BATTER", "R. Ravindra": "ALL_ROUNDER",
          "D. Mitchell": "ALL_ROUNDER", "G. Phillips": "ALL_ROUNDER", "M. Santner": "ALL_ROUNDER",
          "T. Southee": "BOWLER", "T. Boult": "BOWLER", "L. Ferguson": "BOWLER", "M. Henry": "BOWLER",
        },
      })
    );
  }
  if (!map.has("sa-vs-pak")) {
    const done = createInitialMockState("sa-vs-pak", {
      id: "sa-vs-pak",
      teamA: "South Africa",
      teamB: "Pakistan",
      battingFirst: "South Africa",
      oversPerInnings: 1,
      venue: "Wanderers, Johannesburg",
      tossInfo: "South Africa won the toss and opted to bat",
      mode: "MANUAL",
      status: "LIVE",
      teamASquad: [
        "Q. de Kock", "R. Hendricks", "A. Markram", "H. Klaasen", "D. Miller",
        "T. Stubbs", "M. Jansen", "K. Maharaj", "K. Rabada", "A. Nortje", "T. Shamsi",
      ],
      teamBSquad: [
        "M. Rizwan", "B. Azam", "F. Zaman", "U. Khan", "I. Ahmed",
        "S. Khan", "I. Wasim", "S. Afridi", "N. Shah", "H. Rauf", "A. Ahmed",
      ],
      teamARoles: {
        "Q. de Kock": "WICKET_KEEPER", "R. Hendricks": "BATTER", "A. Markram": "ALL_ROUNDER", "H. Klaasen": "BATTER",
        "D. Miller": "BATTER", "T. Stubbs": "BATTER", "M. Jansen": "ALL_ROUNDER",
        "K. Maharaj": "BOWLER", "K. Rabada": "BOWLER", "A. Nortje": "BOWLER", "T. Shamsi": "BOWLER",
      },
      teamBRoles: {
        "M. Rizwan": "WICKET_KEEPER", "B. Azam": "BATTER", "F. Zaman": "BATTER", "U. Khan": "BATTER",
        "I. Ahmed": "ALL_ROUNDER", "S. Khan": "ALL_ROUNDER", "I. Wasim": "ALL_ROUNDER",
        "S. Afridi": "BOWLER", "N. Shah": "BOWLER", "H. Rauf": "BOWLER", "A. Ahmed": "BOWLER",
      },
    });
    const scripted: SimulateBallPayload[] = [
      // Innings 1: South Africa 21/1 (1.0 ov)
      { runsBatter: 4, extraType: "NONE", batterName: "Q. de Kock", nonStriker: "R. Hendricks", bowlerName: "S. Afridi" },
      { runsBatter: 6, extraType: "NONE", batterName: "Q. de Kock", nonStriker: "R. Hendricks", bowlerName: "S. Afridi" },
      { runsBatter: 1, extraType: "NONE", batterName: "Q. de Kock", nonStriker: "R. Hendricks", bowlerName: "S. Afridi" },
      { runsBatter: 0, extraType: "NONE", isWicket: true, wicketType: "BOWLED", batterName: "R. Hendricks", nonStriker: "Q. de Kock", playerOut: "R. Hendricks", bowlerName: "S. Afridi" },
      { runsBatter: 4, extraType: "NONE", batterName: "A. Markram", nonStriker: "Q. de Kock", bowlerName: "S. Afridi" },
      { runsBatter: 6, extraType: "NONE", batterName: "A. Markram", nonStriker: "Q. de Kock", bowlerName: "S. Afridi" },
      // Innings 2: Pakistan 15/1 (1.0 ov) => South Africa won by 6 runs
      { runsBatter: 2, extraType: "NONE", batterName: "M. Rizwan", nonStriker: "B. Azam", bowlerName: "K. Rabada" },
      { runsBatter: 4, extraType: "NONE", batterName: "M. Rizwan", nonStriker: "B. Azam", bowlerName: "K. Rabada" },
      { runsBatter: 1, extraType: "NONE", batterName: "M. Rizwan", nonStriker: "B. Azam", bowlerName: "K. Rabada" },
      { runsBatter: 0, extraType: "NONE", isWicket: true, wicketType: "CAUGHT", batterName: "B. Azam", nonStriker: "M. Rizwan", playerOut: "B. Azam", bowlerName: "K. Rabada" },
      { runsBatter: 4, extraType: "NONE", batterName: "F. Zaman", nonStriker: "M. Rizwan", bowlerName: "K. Rabada" },
      { runsBatter: 4, extraType: "NONE", batterName: "F. Zaman", nonStriker: "M. Rizwan", bowlerName: "K. Rabada" },
    ];
    for (const ball of scripted) {
      stepMockDelivery(done, ball, false);
    }
    done.status = "COMPLETED";
    done.simulatorPaused = true;
    map.set("sa-vs-pak", done);
  }
}

function extractMockHighlights(inningsBalls: Ball[]): MatchHighlight[] {
  const batterRuns = new Map<string, number>();
  const items: MatchHighlight[] = [];
  for (const b of inningsBalls) {
    const key = b.batterName.toLowerCase();
    const before = batterRuns.get(key) || 0;
    const after = before + b.runsBatter;
    const overLabel = `${b.over - 1}.${b.ballInOver}`;

    if (b.runsBatter === 4) {
      items.push({
        id: null, innings: b.innings, seq: b.seq, over: b.over, ballInOver: b.ballInOver,
        type: "FOUR", batterName: b.batterName, bowlerName: b.bowlerName, wicketType: null,
        runs: 4, description: `${overLabel} — FOUR by ${b.batterName} off ${b.bowlerName}`,
        createdAt: b.createdAt,
      });
    } else if (b.runsBatter === 6) {
      items.push({
        id: null, innings: b.innings, seq: b.seq, over: b.over, ballInOver: b.ballInOver,
        type: "SIX", batterName: b.batterName, bowlerName: b.bowlerName, wicketType: null,
        runs: 6, description: `${overLabel} — SIX by ${b.batterName} off ${b.bowlerName}`,
        createdAt: b.createdAt,
      });
    }
    if (before < 50 && after >= 50) {
      items.push({
        id: null, innings: b.innings, seq: b.seq, over: b.over, ballInOver: b.ballInOver,
        type: "HALF_CENTURY", batterName: b.batterName, bowlerName: b.bowlerName, wicketType: null,
        runs: after, description: `${overLabel} — FIFTY! ${b.batterName} reaches ${after} runs`,
        createdAt: b.createdAt,
      });
    }
    if (before < 100 && after >= 100) {
      items.push({
        id: null, innings: b.innings, seq: b.seq, over: b.over, ballInOver: b.ballInOver,
        type: "CENTURY", batterName: b.batterName, bowlerName: b.bowlerName, wicketType: null,
        runs: after, description: `${overLabel} — CENTURY! ${b.batterName} reaches ${after} runs`,
        createdAt: b.createdAt,
      });
    }
    if (b.isWicket) {
      const wt = (b.wicketType || "OUT").toUpperCase();
      const outName = b.playerOut?.trim() || b.batterName;
      const isCatch = wt === "CAUGHT" || wt === "CAUGHT_BEHIND" || wt === "CAUGHT_AND_BOWLED";
      items.push({
        id: null, innings: b.innings, seq: b.seq, over: b.over, ballInOver: b.ballInOver,
        type: isCatch ? "CATCH_OUT" : "WICKET", batterName: outName, bowlerName: b.bowlerName,
        wicketType: wt, runs: 0,
        description: `${overLabel} — ${isCatch ? "CAUGHT OUT! " : "OUT! "}${outName} (${wt.replaceAll("_", " ").toLowerCase()}) b ${b.bowlerName}`,
        createdAt: b.createdAt,
      });
    }
    batterRuns.set(key, after);
  }
  return items;
}

export function buildMockFullStats(state: MockEngineState): MatchFullStats {
  const inn1Balls = state.allBalls.filter((b) => b.innings === 1);
  const inn2Balls = state.allBalls.filter((b) => b.innings === 2);

  const buildInnings = (num: number, balls: Ball[], target: number | null): InningsFullStats => {
    let legalCount = 0;
    let extras = 0;
    let fours = 0;
    let sixes = 0;
    let dotBalls = 0;
    const byOver = new Map<number, OverSummary>();
    for (const b of balls) {
      if (b.isLegal) {
        legalCount++;
        if (b.totalRuns === 0) dotBalls++;
      }
      extras += b.runsExtras;
      if (b.runsBatter === 4) fours++;
      else if (b.runsBatter === 6) sixes++;
      const cur = byOver.get(b.over) || { over: b.over, runs: 0, wickets: 0, legalBalls: 0 };
      cur.runs += b.totalRuns;
      if (b.isWicket) cur.wickets++;
      if (b.isLegal) cur.legalBalls++;
      byOver.set(b.over, cur);
    }
    const lastOver = legalCount === 0 ? 1 : Math.floor(legalCount / 6) + (legalCount % 6 === 0 ? 0 : 1);
    const scorecard = buildScorecard(state, num, balls, lastOver, target);
    const highlights = extractMockHighlights(balls);
    return {
      scorecard,
      extras,
      fours,
      sixes,
      dotBalls,
      overSummaries: Array.from(byOver.values()).sort((a, b) => a.over - b.over),
      highlights,
    };
  };

  const inn1 = buildInnings(1, inn1Balls, null);
  const innList: InningsFullStats[] = [inn1];
  if (inn2Balls.length > 0 || state.innings === 2) {
    innList.push(buildInnings(2, inn2Balls, inn1.scorecard.runs + 1));
  }
  const allHighlights = innList.flatMap((i) => i.highlights).sort((a, b) => a.seq - b.seq);
  const snap = buildMatchSnapshot(state);

  return {
    matchId: state.matchId,
    teamA: state.teamA,
    teamB: state.teamB,
    status: state.status,
    venue: state.venue,
    tossInfo: state.tossInfo,
    oversPerInnings: state.oversPerInnings,
    currentInnings: state.innings,
    matchCycle: 1,
    result: snap.result ?? null,
    innings: innList,
    highlights: allHighlights,
    highlightsByCategory: {
      centuries: allHighlights.filter((h) => h.type === "CENTURY"),
      halfCenturies: allHighlights.filter((h) => h.type === "HALF_CENTURY"),
      wickets: allHighlights.filter((h) => h.type === "WICKET" || h.type === "CATCH_OUT"),
      catchOuts: allHighlights.filter((h) => h.type === "CATCH_OUT"),
      boundaries: allHighlights.filter((h) => h.type === "FOUR" || h.type === "SIX"),
    },
  };
}
