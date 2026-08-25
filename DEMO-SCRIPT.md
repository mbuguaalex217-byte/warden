# The seven-minute demo

Choreography for a live meeting. Rehearse it three times before you use it —
the pauses are load-bearing and they only work if you are not reading.

**Setup:** terminal, dark background, font at 16pt or larger. Test the projector
before they walk in. `npm run demo` runs with deliberate pacing; add
`WARDEN_FAST=1` only if you are cut short.

---

## Before you type anything — 45 seconds

Do not open with the product. Open with the question.

> "Before I show you this — how many AI agents are running inside your business
> right now?"

**Then stop talking.** Let it be uncomfortable.

They will not know. Almost nobody does. They will say something like *"a few
teams are experimenting"* or turn to a colleague. That hesitation is the entire
problem you are selling into, and you want them to feel it rather than hear you
describe it.

Follow with:

> "And of the ones you do know about — which can spend money, or do something
> that can't be undone?"

Now open the terminal.

---

## Minute 1–3 · The agent runs

```bash
npm run demo
```

Narrate only at the marked points. The output does the work; talking over it
makes it look like a slideshow.

**At step 03** *(refund blocked by policy)* —
> "That's a policy rule. Normal. Every vendor demos this part."

**At step 04** *(payout denied — no grant)* —
> "This one's different. The agent didn't lack permission because a rule said no.
> It lacked permission because nobody ever gave it that authority. There's no
> prompt clever enough to reach a power that was never issued."

**At step 05 — slow down. This is the one they remember.**

> "Look at the rule that matched: *Allow the rest*. A catch-all. Somebody wrote
> it on a Friday to unblock a deploy."
>
> *(pause)*
>
> "And it still didn't go through. Deleting records is irreversible, and the rule
> doesn't name it, so the system escalated to a human instead. That's a floor —
> a broad allow can never authorise something you can't undo."

Then the line that lands it:

> "Every incident I've read about starts with a permission that was broader than
> anyone intended. This makes that specific mistake structurally impossible."

**At step 07** *(kill switch)* —
> "One call. No confirmation dialog. In an incident, friction costs money."

---

## Minute 4–5 · The ledger, then the tamper

Let the ledger render. Point at the DENY rows.

> "Twelve records. Six allowed, six refused — and the refusals are recorded with
> the same weight as the approvals. When an investigator arrives, the entry they
> need is usually the one where something got *stopped*."

Then the turn:

> "Now. Suppose I'd rather that kill switch record said something else."

Watch the tamper section run. Say nothing until it finishes. Then:

> "Edited — caught, and it names the exact record. Deleted instead — caught, and
> the only evidence is the gap in the sequence numbers. That's why they're there.
> An attacker who deletes a row and recomputes every hash downstream produces a
> chain that verifies perfectly. Only the numbering gives it away."

---

## Minute 6 · The question that does the selling

Close the terminal. Look at them.

> "Your current audit log. Could your own DBA edit it tonight, and would anyone
> know tomorrow?"

**Say nothing else.** The answer is yes, and they know it's yes, and the silence
is where they arrive at that themselves.

If they try to answer with "well, we have access controls" — nod, and say:

> "Right. So the protection is that you trust your own people. That's fine until
> the day you need to prove something to someone who doesn't."

---

## Minute 7 · Hand them the keyboard

This is the move nobody else makes.

> "Don't take my word for any of it. It's MIT-licensed — clone it and try to
> break it. There's a suite in there that attacks the audit log seven different
> ways and prints the results, including the one attack that actually works."

Run it if there's time:

```bash
npm run adversary
```

> "Attack seven wins. It rebuilds the whole ledger from scratch and no internal
> check can catch it, because internally nothing's wrong. That needs an external
> anchor — a Merkle root written somewhere I can't reach. That's in the
> commercial product, and it's the honest limit of what you're seeing here."

**Volunteering the limitation is the strongest move available.** Every vendor
they've seen this quarter claimed to be tamper-proof. You just told them where
yours stops, in your own test suite, in public.

---

## The ask

Never ask for a purchase. Ask for the next thirty minutes.

> "Two things I'd like. First — a list of the agents you're running, or the
> honest admission that nobody has one. Second — thirty minutes with whoever
> owns your audit function, because they'll ask better questions than either of
> us just did."

Then stop.

---

## Rules

**Do not oversell the deadline.** Say plainly that high-risk obligations were
deferred to December 2027. They may already know, and if you fudge it you lose
the room permanently. The correct framing: *"delayed, not weakened — which is
why now is when the work actually gets done."*

**Do not promise compliance.** You support their obligations. You do not
discharge them. Saying so is what a serious vendor sounds like.

**Do not demo features they did not ask about.** The temptation after a good
reaction is to keep going. Stop while they still have questions.

**If they say their agents only read data** — tell them they don't need this yet
and end the meeting early. You will get the call back when one starts writing,
and you will get it because you didn't sell them something.

---

## After

Same day, three sentences:

> Thanks for the time. The repo is at *[link]* — the adversary suite is the part
> worth ten minutes, it's the one that attacks itself.
>
> You mentioned *[the specific thing they said]*. That's the case I'd want to
> work through properly.
>
> Thirty minutes with *[audit person]* whenever suits.

No attachment. No deck. The repo is the artefact.
