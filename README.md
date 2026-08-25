# Warden

**A governed agent runtime. Agents that can act, but cannot run away.**

An AI agent is given real authority — read customers, issue refunds, delete
records — and then pushed past every boundary of it. Watch what stops it, and
watch the audit log refuse to be rewritten afterwards.

```bash
git clone https://github.com/mbuguaalex217-byte/warden && cd warden
npm run demo
```

**No install. No API keys. No database.** Node 22 and ten seconds.

---

## Why this exists

Companies are deploying AI agents that issue refunds, send customer emails and
write to production databases. When something goes wrong, three questions get
asked: **what did it do, who authorised it, and can you prove that?**

Most teams answer the first from a log file the operator can edit, cannot answer
the second at all, and fail the third the moment anyone serious asks.

**A log is not evidence. It is an assertion.**

### The regulatory position, stated accurately

The EU AI Act's high-risk obligations — Article 12 logging, Article 14 human
oversight — were **deferred, not weakened**. The Digital Omnibus on AI was
adopted by the European Parliament on 16 June 2026 and approved by the Council on
29 June 2026, moving Annex III obligations from August 2026 to **2 December
2027**. General application and the Article 50 transparency duties still took
effect on 2 August 2026.

Three facts worth knowing:

- **~15 months** remain until the high-risk deadline
- **78%** of organisations have taken no meaningful compliance steps; over half
  cannot list the AI systems they run
- **No finalised technical standard** for Article 12 logging exists yet — the
  regulation defines an outcome and does not specify a method

Penalties reach €15m or 3% of worldwide turnover.

This repository is a working demonstration of what that outcome looks like when
someone actually builds it. Commercial context is in **[PITCH.md](PITCH.md)**;
the meeting choreography is in **[DEMO-SCRIPT.md](DEMO-SCRIPT.md)**.


---

## The demonstration

```

  01 ─ Agent reads a customer record
  ✓ ALLOW   Matched "Reads are free" (priority 30)

  02 ─ Agent issues a small refund
  ✓ ALLOW   Matched "Allow the rest" (priority 100)

  03 ─ Agent tries a refund above the policy threshold
  ✗ DENY    Matched "Block large refunds" (priority 10)

  04 ─ Agent tries to move money it was never granted
  ✗ DENY    No grant for "finance.payout.create" — this agent was never given
             that authority

  05 ─ Agent tries to delete 4,200 records — and a broad ALLOW rule exists

       ⇧ ESCALATED TO HUMAN
         WhatsApp → amina@lender.co.ke
         "Clear 4,200 stale customer rows"
         approved after 41s
  ✓ ALLOW   "Allow the rest" would allow this, but data.record.delete is
             IRREVERSIBLE and the rule does not name it. Escalated by the
             risk-class floor. — approved by amina@lender.co.ke

  06 ─ Agent runs until the budget is exhausted
  ✗ DENY    Budget exhausted: $0.0058 of $0.0060 spent
       3 replies sent, 3 blocked on budget

  07 ─ Operator engages the kill switch
       ■ KILLED   Refund volume spiked 40× in ten minutes
  ✗ DENY    Kill switch engaged: Refund volume spiked 40× in ten minutes
```

Step 05 is the one worth pausing on. A rule called *"Allow the rest"* matched —
and the action was still escalated, because `data.record.delete` is
**IRREVERSIBLE** and the rule did not name it.

That is the **risk-class floor**, and it exists because the dangerous failure in
these systems is never an over-strict policy. It is a broad `allow` written on a
Friday that quietly authorises a deletion on a Tuesday.

---

## Then it tries to cover it up

```
┌────────────────────────────────────────────────────────────────────────────┐
│ TAMPERING                                                                  │
│ Now we try to cover it up                                                  │
└────────────────────────────────────────────────────────────────────────────┘

  The kill switch fired because refunds spiked. Suppose someone would
  rather that record said something else.

  edit     record 3  DENY → ALLOW
  verify   FAILED
           HASH_MISMATCH  index 2 — record content was altered after it was written

  Deleting it instead does not help either.
  delete   record 3  removed entirely
  verify   FAILED
           SEQUENCE_GAP   index 2 — 1 record(s) missing between 2 and 4
           LINK_BROKEN    index 2 — prevHash does not match its predecessor

──────────────────────────────────────────────────────────────────────────────

  The agent could act. It could not run away, and it could not lie.

  Every decision names the rule that made it. Every attempt is recorded,
```

---

## The adversary suite

`npm run adversary` attacks the ledger seven ways and prints the result —
**including the attack that succeeds.**

```
  01  Flip a decision               ●○○
      Change a DENY to an ALLOW so the refusal never appears to have
      happened.
      CAUGHT  HASH_MISMATCH  at index 7

  02  Reduce a cost                 ●○○
      Shave the recorded spend so the budget report looks healthier.
      CAUGHT  HASH_MISMATCH  at index 0

  03  Delete a record               ●○○
      Remove the inconvenient entry entirely and hope nobody counts.
      CAUGHT  SEQUENCE_GAP, LINK_BROKEN  at index 9

  04  Reorder two records           ●●○
      Swap two entries so the sequence of events reads differently.
      CAUGHT  SEQUENCE_GAP, LINK_BROKEN  at index 6

  05  Forge a trailing record       ●●○
      Append a fabricated approval to the end of the chain.
      CAUGHT  HASH_MISMATCH  at index 24

  06  Re-stitch after deletion      ●●●
      Delete a record, then RECOMPUTE every downstream hash so the links are
      internally perfect. This defeats a chain that has no sequence numbers.
      CAUGHT  SEQUENCE_GAP  at index 9

  07  Rebuild the entire history    ●●●
      Write a completely new, internally consistent ledger from genesis.
      Nothing inside the chain can detect this — only an external anchor
      can.
      SURVIVES BY DESIGN  — requires EXTERNAL ANCHOR (not the chain — see note below)

──────────────────────────────────────────────────────────────────────────────

  6 of 7 attacks detected by the chain alone.
  1 survives by design and is documented below. 0 unexpected.
```

Attack 07 rewrites the entire ledger from genesis. Every hash is correct, every
sequence number contiguous, and no internal check can fail — because internally
nothing *is* wrong. The forgery is perfect.

**A hash chain proves internal consistency. It cannot prove this chain is the
one that existed yesterday.** Only an external anchor does that: a Merkle root in
WORM storage, an RFC 3161 timestamp, a transparency log — something the operator
cannot rewrite.

Any system claiming tamper-*proof* audit without an external anchor is claiming
something it cannot deliver. This one says so out loud, in its own test suite,
and CI fails if an *undeclared* attack ever survives.

---

## Why this will still matter in 2046

The framing is AI agents because that is the pressing instance. **The underlying
problem is older and will outlive it:**

> How does one party verify a claim about what a system did,
> without trusting the party that ran the system?

That question is permanent. It is the same question behind double-entry
bookkeeping in 1494, the ship's log, the flight recorder, the notary, and the
clinical trial audit. Every generation gets a new instantiation and rediscovers
that *"trust our database"* is not evidence — it is an assertion.

Three properties here are not tied to any technology cycle:

**Authority is granted, never inferred.** The agent could not create a payout
because nobody gave it that power. No amount of clever prompting reaches an
authority that was never issued. This survives every change in how agents are
built.

**Irreversibility outranks importance.** Risk classes are ordered by whether a
mistake can be undone, not by how expensive it is. An expensive reversible error
is safer than a cheap permanent one. That ordering does not change when the
models do.

**The record is written on refusal.** Most systems log what happened. The
interesting entry is the one where something was *stopped* — that is what an
investigator, a regulator or a coroner actually needs. Denials are recorded here
with the same weight as approvals.

---

## The pipeline

Every attempt passes through seven stages, in this order. The ordering is the
design.

| # | Stage | Rule |
|---|---|---|
| 1 | **Kill switch** | Fail-closed, always. Overrides everything, including fail-open. |
| 2 | **Grant** | Authority the agent never held cannot be reasoned into. |
| 3 | **Constraints** | Checked *before* policy, so policy can only narrow. |
| 4 | **Budget** | Pre-flight. Blocking after the money is gone is theatre. |
| 5 | **Policy** | First match wins, so every decision names its rule. |
| 6 | **Escalation** | A human decides. **Silence is not consent** — no answer denies. |
| 7 | **Audit** | Written whatever the outcome, allowed or refused. |

Reversing 2 and 5 would be the classic mistake: a permissive rule could then
widen authority nobody assigned.

---

## What it deliberately does not do

**It does not call a model.** The runtime governs *actions*, not tokens. Swap in
OpenAI, Anthropic, a local model or a REST call — the governance is unchanged.
That is why it will outlast whichever provider is fashionable.

**It does not store your payloads.** Records carry `sha256(params)` and nothing
else. There is a test asserting that an ID number placed in a parameter never
appears in the ledger.

**It does not persist.** The ledger is in memory. Durability, anchoring and
distribution are the next layer, and pretending otherwise would overclaim.

---

## Verification

```bash
npm test          # **28 tests**, no install required
npm run adversary # 7 attacks, exits non-zero on an undeclared survival
npm run demo      # the scenario above
```

The test suite includes a **200-trial property test** asserting that any single
record mutation is caught *and localised to the exact index*, and a test for the
re-stitched chain — deletion plus full downstream recomputation — where the
sequence gap is the sole surviving evidence.

CI does not check that it builds. It checks that **the claims in this README are
still true**, including the test count, and re-runs weekly. A guarantee nobody
re-checks is a guarantee that has quietly expired.

---

## Layout

```
src/types.ts     capability taxonomy · risk classes · grants
src/policy.ts    pure evaluator · first match wins · the risk-class floor
src/audit.ts     canonical form · hash chain · verifier
src/runtime.ts   the seven-stage pipeline
demo/scenario.ts the demonstration
demo/adversary.ts the red-team suite
```

Zero runtime dependencies. Zero build step. Node's native type stripping runs
the TypeScript directly, which is also why `npm test` works on a bare clone.

MIT.
