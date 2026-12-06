# Undervisited Radar — rebuild

One Node 22 `main.ts`, stdlib only. Reads `/input/<id>.in`, writes
`{"ranked": [...]}` (at most 10 eligible game ids) to `/output/<id>.out`.

Approach:

1. **Week gate.** Sum every game's mean daily visits over the second half
   of the 14-day window and divide by the same sum over the first half.
   Below 1.07 the week is a no-breakout week: answer `[]`.
2. **30-day projection.** Fit the log-slope over each game's trailing
   non-zero daily-visits tail (growth capped at 1.30x/day), grow the last
   day's level at that rate for 10 days, then hold flat for 20. A game
   whose projected total reaches 100,000 is a candidate.
3. **Rejects.** Already peaked (last day under 60% of the 14-day max),
   one-day spikes (top recent day over 2x the next), no longer rising
   (last-3 mean under 70% of last-7 mean).
4. **Ranking.** Projection x staying power (favorites share, session
   length) x reliability (fraction of the window observed).
5. **Picks.** Candidates with projection >= 100,000, likeliest first,
   max 10.

Practice score: 8.9552 / 13 (7.9552 / 12 practice-only, ex1 1.0000),
11 of 13 cases passed at the 0.4 bar (p02 and p04 fail). Baselines on
the same set: empty list 4.000 total (3.000 practice-only), top-10
last-day visits 0.767, top-10 total visits 0.553. Runtime ~140 ms/test
(cap 2 s); two runs byte-identical.
