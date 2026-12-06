[![bounty](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![rank](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/Hassanxj/undervisited-radar/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![reward](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/Hassanxj/undervisited-radar/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)

# Undervisited Radar

Entry for the [make.fun Undervisited Radar bounty](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4).

A single-file Node program (`main.ts`, plain JavaScript, stdlib only) that ranks the Roblox games most likely to break out past 100,000 visits in the following month, from a snapshot of games under 25,000 total visits.

It ranks by the ramp, not the spike: sustained multi-day growth (log-linear slope and fit quality of daily visits over 14 days), recent-3-day vs prior-11-day mean, favorites-per-visit and session length, with a penalty for one-day jumps that fade. It returns a short list (3–9 high-confidence picks) and an empty list on quiet weeks when no game clears a strong breakout threshold.

Practice set (12 snapshots + ex1, kit checker): 9.2193 / 13 — 8.2193 / 12 on practice alone. Naive baselines on the same practice set: empty list 3.000, top-10 by last-day visits 0.767, top-10 by total visits 0.553. Runtime 373–767 ms per test (cap 2 s); two runs byte-identical.
