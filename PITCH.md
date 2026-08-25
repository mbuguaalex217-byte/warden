# Warden — the commercial case

*Last verified: 25 August 2026. Every regulatory claim below was checked against
primary reporting on that date. If you are reading this more than a quarter
later, re-check before you quote it.*

---

## The problem, in one paragraph

Companies are deploying AI agents that take real actions — issuing refunds,
sending customer emails, writing to production databases, moving money. When
something goes wrong, three questions get asked: *what did it do, who authorised
it, and can you prove that?* Most teams can answer the first from a log file the
operator can edit, cannot answer the second at all, and fail the third the moment
anyone serious asks. **A log is not evidence. It is an assertion.**

---

## Why now — and the honest version of the timeline

Most vendors selling AI governance right now are quoting a deadline that moved.
Here is what actually happened, because a compliance officer will know and you
lose the room if you get it wrong.

**The EU AI Act's high-risk obligations were deferred.** The Digital Omnibus on
AI was adopted by the European Parliament on 16 June 2026 and approved by the
Council on 29 June 2026. Annex III high-risk obligations — Article 12 logging,
Article 14 human oversight, conformity assessment — moved from 2 August 2026 to
**2 December 2027**. Product-embedded systems under Annex I moved to August 2028.

**What did *not* move:** general application of the Act and the Article 50
transparency duties still landed on **2 August 2026**. Those are in force now.

**Why the deferral is good news, not bad.** This is the distinction that matters
commercially:

| | EUDR (deforestation) | EU AI Act |
|---|---|---|
| What happened | **De-scoped ~75%**, compliance cost cut from €8.1bn to €2.0bn | **Deferred 16 months**, obligations intact |
| Substance | Gutted — most operators now file a one-time declaration | Unchanged — logging and oversight still required in full |
| Verdict | The market shrank | The market moved right, and got a runway |

A regulation that is delayed but not weakened is the best possible selling
condition: the requirement is certain, the deadline is far enough away that
budget exists, and near enough that procurement has started.

**Three facts to open a meeting with:**

- **~15 months** until 2 December 2027
- **78%** of organisations have taken no meaningful compliance steps; over half
  lack even a basic AI inventory
- **No finalised technical standard** for Article 12 logging exists. Two drafts —
  prEN 18229-1 and ISO/IEC DIS 24970 — are incomplete.

That last one is the opening. **The regulation defines an outcome and does not
specify a method.** Teams that build logging now are ahead when the standard
lands; teams that wait retrofit under deadline pressure. And a tool that
*demonstrably achieves the outcome* has room to define what good looks like.

Penalties for high-risk non-compliance run to **€15m or 3% of worldwide
turnover**, whichever is higher.

---

## Who buys this

Ranked by how acute the pain is today.

**1. Financial services deploying agents — the strongest buyer.**
Digital lenders, payment processors, insurers. They already live under a
supervisor, already have an audit function, already know what evidence means.
When an agent issues a refund or releases a hold, the regulator's question is not
"did you log it" but "prove nobody could have altered that log."
*Kenya: CBK-supervised digital credit providers. Nairobi has dozens.*

**2. BPO and shared services running agents on client data.**
Their contracts already carry audit clauses. An agent acting on a client's
customers creates a liability they cannot currently evidence away.
*Kenya has a real BPO sector, and this is an underserved buyer.*

**3. Enterprises with an AI inventory problem.**
Over half of organisations cannot list the AI systems they run. Before you can
govern agents you must enumerate them — and the registry is the wedge.

**4. AI platform vendors.**
Companies selling agents to regulated buyers get asked governance questions they
cannot answer. They embed rather than build.

**Who does not buy:** startups with no compliance obligation, anyone whose agents
only read, and anyone still in pilot. Do not waste calls there.

---

## What is actually being sold

Warden is **open source, MIT.** It is not the product. It is the proof.

| | Warden (free, MIT) | Infinite Control (commercial) |
|---|---|---|
| Policy engine, risk-class floor | ✓ | ✓ |
| Hash-chained audit | ✓ in memory | ✓ durable, Postgres, append-only |
| **External anchoring** | ✗ *(documented limit)* | ✓ Merkle roots to WORM + RFC 3161 |
| Human approvals | callback only | WhatsApp / Slack / email, with expiry |
| Agent registry, kill switch UI | ✗ | ✓ |
| Spend attribution | ✗ | ✓ per agent, per capability |
| Evidence packs for auditors | ✗ | ✓ signed, third-party verifiable |
| Multi-tenant, SSO, RBAC | ✗ | ✓ |

**Open core is the right model here** for a reason specific to this product: the
whole claim is *"you do not have to trust the vendor."* A closed-source audit
verifier is a contradiction. Publishing the verifier is not generosity, it is the
only coherent position — and it doubles as distribution.

---

## Pricing hypothesis

Untested. Treat as a starting point to be corrected by the first ten
conversations, not as a price list.

| Tier | Monthly | For |
|---|---|---|
| **Design partner** | Free, 3 months | First 5 customers. Trades price for access to their capability taxonomy. |
| **Growth** | $600 | Up to 10 agents, 1 workspace, 90-day retention |
| **Business** | $2,400 | Up to 50 agents, evidence packs, WhatsApp approvals, 1-year retention |
| **Enterprise** | From $7,500 | Unlimited, in-perimeter deployment, 7-year retention, SSO |

**Anchor against the alternative, never against other software.** The comparison
is not a competing tool — it is one incident. A single agent-caused refund error
at a mid-sized lender, plus the investigation, plus the regulator's follow-up,
costs more than a year of the Business tier.

---

## The demo that closes

Seven minutes. See `DEMO-SCRIPT.md` for the choreography.

The mechanism: you hand them a terminal and let them try to falsify the claim
themselves. Nobody in enterprise software does this, and it is disarming
precisely because it is falsifiable. **You are not asking them to believe you.
You are inviting them to check.**

Then you say the sentence the whole thing is built around:

> *Your current audit log — could your own DBA edit it tonight without anyone
> knowing tomorrow?*

The answer is yes. It is always yes. That question is the sale.

---

## Objections, and honest answers

**"We already log everything."**
So does everyone. The question is not whether you have records, it is whether you
can prove they were not altered. Run the adversary suite against your logging
stack conceptually — how many of those seven attacks would you catch?

**"The deadline moved. We have time."**
Fifteen months, and the conformity assessment alone takes months. 78% of firms
have not started. The teams that build logging before the technical standard
lands will be ahead of it; the ones that wait retrofit under pressure. And the
work is not wasted even if the date moves again — it is engineering that improves
the system regardless.

**"Can't we build this ourselves?"**
Yes, and the runtime is MIT-licensed so you should take it. What you would be
buying is the durable append-only store, the external anchoring, the approvals
transport, and the evidence pack an auditor accepts. That is roughly nine months
of engineering, and the audit chain is the part where a subtle mistake makes the
whole guarantee false without anyone noticing.

**"Our agents only read data."**
Then you do not need this yet, and I would rather tell you that than sell you
something. Come back when one of them starts writing. *(Say this. It buys more
credibility than any feature.)*

**"You're a solo founder in Nairobi."**
Correct — which is why the verifier is open source and the guarantees are
testable rather than promised. You are not being asked to trust my company's
longevity. Clone the repo, run the adversary suite, and check the claims
yourself. If I disappear tomorrow, the code and your evidence packs still work.

---

## What this is not

Stating limits plainly is a sales asset, not a weakness. It is also the fastest
way to find out whether someone is a real buyer.

- **Warden does not persist.** In-memory ledger. Durability is the commercial layer.
- **The chain has no external anchor.** A perfect rebuild from genesis defeats it.
  This is demonstrated in the adversary suite rather than hidden.
- **It does not call models.** It governs actions, not tokens.
- **It is not certified.** No SOC 2, no ISO 42001. Compliance work supports your
  obligations; it does not discharge them.

---

## The next ten conversations

Do not pitch. Ask these, write down the answers verbatim, and change this
document afterwards.

1. How many AI agents are running in your organisation right now? *(Watch them
   struggle. That struggle is the wedge.)*
2. Which of them can take an action that costs money or cannot be undone?
3. Who is the named human accountable for each one?
4. If one did something wrong last Tuesday, how would you find out what and when?
5. Could someone with database access alter that record without detection?
6. Who asks you these questions — and when do they next ask?
7. What is your December 2027 plan?

**Question 1 is the whole discovery call.** Nobody can answer it. The inability to
answer is the problem you are selling into, and hearing them fail to answer it
converts better than any slide you could build.
