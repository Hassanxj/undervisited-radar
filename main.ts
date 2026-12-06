// Undervisited Radar — rank the eligible games most likely to pass
// 100,000 total visits within 30 days of the snapshot.
// Node 22, stdlib only. Reads /input/<id>.in, writes {"ranked": [...]} to
// /output/<id>.out. Deterministic: no randomness, fixed tie-breaks.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

type Game = {
  id: string;
  visits: number;
  favorites: number;
  avg_session_min: number;
  days_since_release: number;
  daily_visits: number[];
};

function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  let s = 0;
  for (const x of xs) s += x;
  return s / xs.length;
}

// Least-squares slope of log(y) against index, over the trailing run of
// non-zero daily visits. Returns 0 when there is no usable tail.
function logSlope(daily: number[]): number {
  let start = daily.length;
  while (start > 0 && daily[start - 1] > 0) start--;
  const tail = daily.slice(start);
  if (tail.length < 2) return 0;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let i = 0; i < tail.length; i++) {
    const y = Math.log(tail[i]);
    sx += i; sy += y; sxx += i * i; sxy += i * y;
  }
  const n = tail.length;
  const den = n * sxx - sx * sx;
  if (den === 0) return 0;
  return (n * sxy - sx * sy) / den;
}

function rankGames(games: Game[]): string[] {
  if (games.length === 0) return [];

  // 1. Week gate: platform-wide drift between the two halves of the window.
  // No-breakout weeks sit near 1.0; breakout weeks run 1.09+.
  let firstSum = 0, secondSum = 0;
  for (const g of games) {
    const d = g.daily_visits;
    const half = Math.floor(d.length / 2);
    firstSum += mean(d.slice(0, half)) * half;
    secondSum += mean(d.slice(half)) * (d.length - half);
  }
  const gate = firstSum > 0 ? secondSum / firstSum : (secondSum > 0 ? Infinity : 1);
  if (gate < 1.07) return [];

  const picks: { id: string; weight: number }[] = [];
  for (const g of games) {
    if (g.visits >= 25000) continue;
    const d = g.daily_visits;
    if (d.length === 0) continue;
    const last = d[d.length - 1];
    if (last <= 0) continue;

    // 3a. Already peaked: last day well under the window max.
    let max = 0;
    for (const v of d) if (v > max) max = v;
    if (last < 0.6 * max) continue;

    // 3b. One-day spike: top recent day more than 2x the next.
    const recent = d.slice(-7).slice().sort((a, b) => b - a);
    if (recent.length >= 2 && recent[0] > 2 * recent[1]) continue;

    // 3c. No longer rising: last-3 mean well under last-7 mean.
    if (mean(d.slice(-3)) < 0.7 * mean(d.slice(-7))) continue;

    // 2. 30-day projection: log-slope growth, capped at 1.30x/day,
    // for 10 days, then flat for the remaining 20.
    const slope = Math.min(logSlope(d), Math.log(1.3));
    const growth = Math.exp(slope);
    let future = 0;
    let level = last;
    for (let k = 0; k < 10; k++) { level *= growth; future += level; }
    future += 20 * level;
    const projected = g.visits + future;
    if (projected < 100000) continue;

    // 4. Ranking weight: projection x staying power x reliability.
    const favShare = g.visits > 0 ? Math.min(1, Math.max(0, g.favorites / g.visits)) : 0;
    const session = 0.5 + Math.min(10, Math.max(0, g.avg_session_min)) / 10;
    const observed = Math.min(g.days_since_release, d.length) / d.length;
    const weight = projected * (0.5 + favShare) * session * observed;
    picks.push({ id: g.id, weight });
  }

  // 5. Likeliest first, at most 10. Id tie-break keeps output byte-stable.
  picks.sort((a, b) => (b.weight - a.weight) || (a.id < b.id ? -1 : 1));
  return picks.slice(0, 10).map((p) => p.id);
}

function main(): void {
  // The grader mounts the case at /input and expects the answer at /output;
  // under the process driver those mounts stand in as host directories named
  // by MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR.
  const inDir = process.env.MAKEFUN_INPUT_DIR ?? "/input";
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  const files = readdirSync(inDir).filter((f) => f.endsWith(".in")).sort();
  if (files.length === 0) throw new Error("no .in file in input dir");
  const id = files[0].slice(0, -3);
  const snap = JSON.parse(readFileSync(`${inDir}/${files[0]}`, "utf8"));
  const ranked = rankGames(snap.games ?? []);
  if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
  writeFileSync(`${outDir}/${id}.out`, JSON.stringify({ ranked }) + "\n");
}

main();
