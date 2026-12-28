# Spec: Time Trial records and Championship

Status: implementation authorized with the playable prototype. Release remains blocked.

This slice adds two original race modes on top of the existing Practice / Qualifying / Race loop. It does not change vehicle physics, AI pace, garage filtering, or HUD layout beyond a small personal-best note.

## Problem

The prototype can run a single session, but it does not keep per-track personal bests and it cannot progress a multi-round series. Circuit tracks and point-to-point Rally Special Stages need different timing records.

## Solution

1. **Time Trial** — clean solo sessions. Circuits record the best valid lap and sector splits when checkpoints exist. Rally stages record the best stage time.
2. **Local records** — personal bests and a short leaderboard persist through a storage adapter (`localStorage` in the browser, memory in Node/Vitest).
3. **Championship** — presets for GT/WEC, Formula, Rally, or a custom round list. Points, standings, save, and resume stay local.

## Units and provenance

- Times are seconds (`s`). Display formatting may use `m:ss.sss`.
- Championship points, round counts, and AI names are **estimated** original rules, not FIA tables.
- Track geometry used by a round keeps the existing estimated / incomplete labels.

## Time Trial

- Session mode `time_trial` starts immediately, with no start lights and no AI field.
- Circuit: a lap counts only when it is valid. Sector splits are stored when the three sector checkpoints fire.
- Rally: the stage time is the finish time after the required checkpoints.
- Invalid or non-finite times are rejected.
- A faster valid time replaces the personal best for that track and car. Class bests are tracked separately.
- Delta to personal best is `attempt_s - previous_best_s` (negative means faster).
- A clear notification is produced for a first best, a new best, or a slower attempt.

## Championship

- Presets:
  - GT/WEC: closed endurance-style circuits
  - Formula: Formula pack circuits
  - Rally: one available Special Stage from distinct events
  - Custom: caller-supplied track ids, at least two rounds
- Each round is a Race (or a one-stage Rally). Results award estimated points `25-18-15-12-10-8-6-4-2-1`.
- Standings sort by points, then wins, then name.
- Progress saves after each completed round and can be resumed or reset.

## Storage

- Keys: `diao.records.v1`, `diao.championship.v1`
- Corrupt or missing payloads load as empty / null
- Reset clears the matching key

## Out of scope

- Online leaderboards, accounts, or anti-cheat
- Physics, Rally surface, or AI pace retuning
- Garage search/filter or HUD visual polish
- Release, merge, or deploy

## Acceptance

- Vitest covers circuit and Rally record persistence, Championship points/standings/progression, and serialize/reset
- `tsc`, `npm run test:web`, and `npm run build` pass
