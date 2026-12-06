// Undervisited Radar: rank the next Roblox breakout.
//
// Idea: a breakout ramps over several days. Rank by the ramp, not the spike.
// For each eligible game (< 25,000 visits) compute a score from its last 14
// days of daily visits, then take a short list of the highest scorers.
//   score = L * exp(min(slope, 0.20) * 10) * corr^3
//             * jumpPenalty * launchFactor * favFactor * sessFactor
//   L            median of the last 5 nonzero daily visits (robust level:
//                a one-day spike cannot inflate it)
//   slope, corr  log-linear fit of ln(visits + 1) against day over the game's
//                nonzero days: sustained multi-day growth, with corr^3
//                demanding the growth be steady, not noisy
//   jumpPenalty  4 / jump when the last 3 days jump more than 4x over the
//                median of the earlier nonzero days: a spike that fades
//   launchFactor 0.3 for games with 4 or fewer nonzero days: a 2-3 day burst
//                is mostly noise (only ~1 in 10 such launches breaks out)
//   favFactor    1 + (favorites / visits - 0.06): staying power, per the kit
//   sessFactor   1 + 0.3 * (min(session, 25) - 12) / 12: longer sessions last
//
// Week handling: the whole platform's drift shows the kind of week. When
// total visits fall and the median game falls too, nothing is breaking out
// and the answer is the empty list (worth 1 point on a no-breakout week).
// Otherwise the list length follows how many strong candidates the week
// holds: 3 when few, 6 normally, 9 when the platform is surging. Extra
// picks past the number of breakouts only dilute the score, so short lists.
// Only games scoring at least 1200 are ever named.
//
// Plain JavaScript in a .ts file (no type annotations), stdlib only, fully
// deterministic: ties break by game id, no randomness, no clock, no I/O
// beyond /input/<id>.in -> /output/<id>.out.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const INPUT_DIR = '/input';
const OUTPUT_DIR = '/output';
const MAX_VISITS = 25000;
const FLOOR = 1200;

function median(values) {
  const a = values.slice().sort((x, y) => x - y);
  const n = a.length;
  if (n === 0) return 0;
  return n % 2 === 1 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
}

// Ordinary least squares of y on x; returns [slope, correlation].
function loglin(xs, ys) {
  const n = xs.length;
  if (n < 2) return [0, 0];
  let mx = 0, my = 0;
  for (let i = 0; i < n; i++) { mx += xs[i]; my += ys[i]; }
  mx /= n; my /= n;
  let cov = 0, vx = 0, vy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx, dy = ys[i] - my;
    cov += dx * dy; vx += dx * dx; vy += dy * dy;
  }
  if (vx === 0 || vy === 0) return [0, 0];
  return [cov / vx, cov / Math.sqrt(vx * vy)];
}

// Per-game features from one snapshot record.
function features(g) {
  const d = g.daily_visits;
  const nz = [];
  for (let i = 0; i < d.length; i++) if (d[i] > 0) nz.push([i, d[i]]);
  const nnz = nz.length;
  // Robust recent level: median of the last 5 nonzero days.
  const last5 = nz.slice(-5).map((p) => p[1]);
  const L = median(last5);
  // Sustained growth: log-linear fit over the nonzero days only, so a
  // launch's 0 -> plateau step does not masquerade as growth.
  let slope = 0, corr = 0;
  if (nnz >= 3) {
    const r = loglin(nz.map((p) => p[0]), nz.map((p) => Math.log(p[1] + 1)));
    slope = r[0]; corr = r[1];
  }
  // Spike check: the biggest of the last 3 days over the median of the
  // nonzero days before them. A launch has no earlier days: jump is 1.
  const pre = d.slice(0, Math.max(0, d.length - 3)).filter((v) => v > 0);
  const last3max = Math.max.apply(null, d.slice(-3));
  const jump = pre.length > 0 && median(pre) > 0 ? last3max / median(pre) : 1;
  return {
    id: g.id, L, slope, corr, jump, nnz,
    fav: g.favorites / Math.max(g.visits, 1),
    sess: g.avg_session_min, visits: g.visits,
  };
}

function score(f) {
  const s = Math.max(-0.03, Math.min(f.slope, 0.20));
  let v = f.L * Math.exp(s * 10) * Math.pow(Math.max(f.corr, 0), 3);
  if (f.jump > 4) v *= 4 / f.jump;
  if (f.nnz <= 4) v *= 0.3;
  v *= 1 + (f.fav - 0.06);
  v *= 1 + 0.3 * (Math.min(f.sess, 25) - 12) / 12;
  return v;
}

// Platform drift over the snapshot: total visits on the last day vs the
// first, and the median game's own last-day vs first-day ratio (log).
function weekStats(games) {
  let first = 0, last = 0;
  const ratios = [];
  for (const g of games) {
    const d = g.daily_visits;
    first += d[0]; last += d[d.length - 1];
    ratios.push(Math.log((d[d.length - 1] + 1) / (d[0] + 1)));
  }
  return {
    drift: Math.log(last / Math.max(first, 1)),
    medLogRatio: median(ratios),
  };
}

function rank(snapshot) {
  const games = snapshot.games;
  const eligible = games.filter((g) => g.visits < MAX_VISITS);
  const scored = eligible.map((g) => {
    const f = features(g);
    return { id: g.id, s: score(f), f };
  });
  // Strong candidates set the list length: the more there are, the more
  // breakouts the week is likely to hold.
  const strong = scored.filter(
    (r) => r.f.slope > 0.08 && r.f.corr >= 0.85 && r.f.L >= 300
  ).length;
  const maxPicks = strong <= 4 ? 3 : strong <= 11 ? 6 : 9;
  scored.sort((a, b) => (b.s - a.s) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const w = weekStats(games);
  // Nothing-breakout week: the platform is falling on both measures.
  if (w.drift < 0.05 && w.medLogRatio < -0.05) return [];
  const picks = [];
  for (const r of scored) {
    if (picks.length >= maxPicks) break;
    if (r.s < FLOOR) break;
    picks.push(r.id);
  }
  return picks;
}

function main() {
  const files = readdirSync(INPUT_DIR).filter((n) => n.endsWith('.in')).sort();
  if (files.length === 0) throw new Error('no .in file in /input');
  const name = files[0];
  const id = name.slice(0, -3);
  const snapshot = JSON.parse(readFileSync(INPUT_DIR + '/' + name, 'utf8'));
  const ranked = rank(snapshot);
  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(OUTPUT_DIR + '/' + id + '.out', JSON.stringify({ ranked }) + '\n', 'utf8');
}

main();
