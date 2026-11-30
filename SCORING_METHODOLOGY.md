# MuloCoin — SOLMINER Validator Intelligence Score Methodology

> Scoring engine used by the validator intelligence panel on MuloCoin's
> `/staking` page. It is one subsystem of the MuloCoin Dashboard.

Version: **SOLMINER-SCORE-1.0**

The version string is stamped on every score and every snapshot. When weights
or formulas change, a new version must be introduced; historical scores must
never be rewritten in place.

## 1. Total score

Every validator receives a score out of 100, built from seven independently
calculated categories:

| Category | Max points | Primary evidence |
|---|---:|---|
| Reliability and uptime | 25 | uptime, delinquency |
| Voting performance | 20 | skip rate, vote success, epoch credits |
| Net staking reward competitiveness | 20 | gross APY, commission |
| Commission competitiveness and stability | 15 | current commission, recorded commission changes |
| Historical consistency | 10 | variance of stored snapshots |
| Network decentralisation contribution | 5 | relative activated stake |
| Operational quality indicators | 5 | identity, Jito/MEV, source diversity |

Categories are computed independently, rounded to two decimals, then summed.
The total is clamped to 0–100.

## 2. Category formulas (v1.0)

### 2.1 Reliability — 25 points

- Delinquent validator ⇒ 0.
- If `uptimePct` exists, use `uptimePct / 100`.
- Otherwise derive uptime from skip rate (`100 − skip`), or neutral `99.5` if
  neither is available.

### 2.2 Voting — 20 points

- Skip rate is taken from enrichment when present, otherwise derived from
  `epochCredits` over the last up-to-10 epochs:
  `success = avg(credits − previousCredits) / 432000`.
- Vote success = `100 − skip` when no direct `voteSuccessPct` exists.
- Missing evidence ⇒ neutral 0.85 normalised, with a warning.

Raw vote-credit totals are never used alone; they are normalised against the
per-epoch maximum (432,000 credits).

### 2.3 Net rewards — 20 points

- `grossApy = estimatedApyPct ?? baseNetworkYield (7.0%)`.
- `netApy = grossApy × (1 − commission / 100)`.
- Normalised against the base network yield.

Commission is applied **exactly once**. `estimatedApyPct` is treated as gross
(pre-commission).

### 2.4 Commission — 15 points

Piecewise mapping of current commission:

| Commission | Normalised |
|---:|---:|
| 0% | 1.00 |
| 5% | 0.85 |
| 10% | 0.70 |
| 20% | 0.45 |
| 50% | 0.10 |
| 100% | 0.00 |

If recorded history shows an increase of ≥ 2 points, the category is
multiplied by 0.8 and a warning is raised. A decrease is noted, not rewarded
twice. A 0% validator is not automatically ranked above a more reliable one —
commission is only 15 points of 100.

### 2.5 Historical consistency — 10 points

- Requires at least three stored snapshots.
- Uses score variance when ≥ 3 score points exist, otherwise uptime variance.
- `normalised = 1 − stddev / 10` (score points).
- With insufficient history the category is neutral at 0.6 and a warning is
  added. Missing history is never treated as a perfect record.

### 2.6 Decentralisation — 5 points

- `share = activatedStake / networkStake`.
- `normalised = 1 − log10(1 + share × 1000) / 3`.

Small validators gain a modest advantage, but the category is capped at 5
points so it cannot dominate reliability. A warning is added above 10% network
share.

### 2.7 Operational quality — 5 points

Starts at 0.5 neutral. Adds evidence only when verifiable:

- Jito participation: +0.2
- MEV commission reported: +0.1
- Valid validator identity present: +0.1
- Two or more independent sources: +0.1

Nothing is invented when evidence is absent.

## 3. Confidence (separate from risk)

Confidence describes *evidence quality*, not safety.

Five signals are counted:

1. uptime available (direct or derivable),
2. skip rate available (direct or derivable),
3. estimated APY available,
4. historical coverage (snapshots or commission history),
5. evidence freshness ≤ 24 hours.

- 4–5 signals ⇒ **HIGH**
- 2–3 signals ⇒ **MEDIUM**
- 0–1 signals ⇒ **LOW**

Stale evidence caps confidence at MEDIUM. A high score never implies high
confidence by itself.

## 4. Risk

Risk is a coarse operational flag derived from hard evidence:

- **HIGH**: delinquent, commission ≥ 50%, low confidence, skip > 10%,
  uptime < 95%, or non-positive net APY.
- **MEDIUM**: commission ≥ 20%, medium confidence, skip > 3%, uptime < 99%.
- **LOW**: none of the above.

## 5. Personalised profiles

Base scores are re-weighted for recommendation ranking. Weights always sum to
100 and are applied to the normalised (0–1) category values:

| Category | Conservative | Balanced | Reward-focused | Decentralisation-focused |
|---|---:|---:|---:|---:|
| Reliability | 35 | 25 | 15 | 20 |
| Voting | 20 | 20 | 15 | 15 |
| Net rewards | 10 | 20 | 35 | 10 |
| Commission | 5 | 15 | 20 | 5 |
| Consistency | 20 | 10 | 5 | 10 |
| Decentralisation | 5 | 5 | 5 | 30 |
| Operational | 5 | 5 | 5 | 10 |

`BALANCED` is the default. Profiles are preferences, not guarantees.

## 6. Recommendation guard

A validator is eligible for recommendation only when:

- not delinquent,
- `epochVoteAccount === true`,
- commission between 0 and 100,
- valid-looking vote public key,
- activated stake > 0.

A high APY or 0% commission can never bypass these checks.

## 7. Rewards estimation

- `netApy = grossApy × (1 − commission/100)`
- Annual = amount × netApy, Monthly = annual / 12, Weekly = annual / 52.
- USD values are only produced when a SOL price is supplied.
- Every response carries the disclaimer that rewards are variable and not
  guaranteed.

## 8. Reproducibility and history

- Inputs, breakdown, total, confidence, risk and methodology version are stored
  in each snapshot.
- Scores are recomputed from stored raw evidence, never copied from a third
  party.
- A new methodology requires a new version string and parallel storage; v1.0
  records remain valid under v1.0.

## 9. What this methodology does not do

- It does not consume or blend Stakewiz, Validators.app or other proprietary
  scores.
- It does not predict future returns.
- It does not treat a high score as proof of safety.
- It does not use an LLM to generate numbers; explanations are templates.

## 10. Improvement workflow (documented, not automated)

1. Propose a change with rationale.
2. Replay historical snapshots under the proposed weights.
3. Compare with v1.0 on stability and outcome metrics.
4. Record the comparison and administrator approval.
5. Publish a new version string. Never mutate historical scores.
