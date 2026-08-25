/**
 * ============================================================================
 * THE GOVERNED RUNTIME
 *
 * Every action an agent attempts passes through these stages, in this order:
 *
 *   1. kill switch   — always fail-closed, overrides everything
 *   2. grant         — does this agent hold this authority at all?
 *   3. constraints   — is it within the limits of that grant?
 *   4. budget        — pre-flight; blocking after the money is gone is theatre
 *   5. policy        — the rules, first match wins
 *   6. escalation    — a human decides, and silence is not consent
 *   7. audit         — the record is written whatever the outcome
 *
 * The ordering is the design. Grants bind before policy so that a permissive
 * rule can never widen authority. Budget is checked before the call, not after.
 * The record is written on denial as well as approval, because a refused action
 * is exactly what an investigator needs to see.
 * ============================================================================
 */
import { capability, type ActionRequest, type Agent, type Verdict } from './types.ts';
import { evaluate, type Rule } from './policy.ts';
import { link, fingerprint, GENESIS, type ChainedRecord } from './audit.ts';

export interface RuntimeOptions {
  agent: Agent;
  rules: Rule[];
  defaultEffect: 'ALLOW' | 'DENY';
  /** Called when policy escalates. Returning false denies. */
  onEscalate?: (req: ActionRequest, v: Verdict) => Promise<boolean> | boolean;
  onEvent?: (e: RuntimeEvent) => void;
}

export type RuntimeEvent =
  | { type: 'attempt';   req: ActionRequest }
  | { type: 'verdict';   req: ActionRequest; verdict: Verdict; stage: string }
  | { type: 'escalated'; req: ActionRequest; approved: boolean }
  | { type: 'killed';    reason: string }
  | { type: 'recorded';  record: ChainedRecord };

export class Warden {
  private readonly opts: RuntimeOptions;
  private chain: ChainedRecord[] = [];
  private head = GENESIS;
  private sequence = 0;
  private spent = 0;
  private killed: string | null = null;

  constructor(opts: RuntimeOptions) { this.opts = opts; }

  get ledger(): ChainedRecord[] { return this.chain; }
  get spendUsd(): number { return this.spent; }
  get isKilled(): boolean { return this.killed !== null; }

  /**
   * Stop the agent. The only control that ignores every other consideration.
   * One call, no confirmation — in an incident, friction costs money.
   */
  kill(reason: string): void {
    this.killed = reason;
    this.opts.onEvent?.({ type: 'killed', reason });
  }

  private record(req: ActionRequest, verdict: Verdict, cost: number): ChainedRecord {
    this.sequence += 1;
    const linked = link(this.head, {
      sequence: this.sequence,
      at: new Date(Date.UTC(2026, 7, 14, 21, 0, this.sequence)).toISOString(),
      agentId: this.opts.agent.id,
      capabilityKey: req.capabilityKey,
      intent: req.intent,
      decision: verdict.decision,
      reason: verdict.reason,
      costUsd: cost,
      paramsHash: fingerprint(req.params),
    });
    this.head = linked.selfHash;
    this.chain.push(linked);
    this.opts.onEvent?.({ type: 'recorded', record: linked });
    return linked;
  }

  private settle(req: ActionRequest, verdict: Verdict, stage: string, cost = 0) {
    this.opts.onEvent?.({ type: 'verdict', req, verdict, stage });
    this.spent += cost;
    this.record(req, verdict, cost);
    return verdict;
  }

  async attempt(req: ActionRequest): Promise<Verdict> {
    this.opts.onEvent?.({ type: 'attempt', req });
    const { agent, rules, defaultEffect } = this.opts;

    // 1 ── KILL SWITCH. Fail-closed, always, regardless of anything else.
    if (this.killed) {
      return this.settle(req, { decision: 'DENY', reason: `Kill switch engaged: ${this.killed}` }, 'kill');
    }

    // 2 ── GRANT. Authority the agent was never given cannot be reasoned into.
    const grant = agent.grants.find((g) => g.capabilityKey === req.capabilityKey);
    if (!grant) {
      return this.settle(req, {
        decision: 'DENY',
        reason: `No grant for "${req.capabilityKey}" — this agent was never given that authority`,
      }, 'grant');
    }

    // 3 ── CONSTRAINTS. Checked before policy, so policy can only narrow.
    const amount = Number(req.params?.amount);
    if (grant.constraints?.maxAmount !== undefined && Number.isFinite(amount)
        && amount > grant.constraints.maxAmount) {
      return this.settle(req, {
        decision: 'DENY',
        reason: `Amount ${amount.toLocaleString()} exceeds grant limit of ${grant.constraints.maxAmount.toLocaleString()}`,
      }, 'constraint');
    }

    // 4 ── BUDGET. Pre-flight. Blocking after the spend is theatre.
    const cost = capability(req.capabilityKey).unitCost ?? 0;
    if (this.spent + cost > agent.budgetUsd) {
      return this.settle(req, {
        decision: 'DENY',
        reason: `Budget exhausted: $${this.spent.toFixed(4)} of $${agent.budgetUsd.toFixed(4)} spent`,
      }, 'budget');
    }

    // 5 ── POLICY.
    const verdict = evaluate(
      { capabilityKey: req.capabilityKey, params: req.params ?? {} },
      rules, defaultEffect,
    );

    if (verdict.decision === 'DENY') return this.settle(req, verdict, 'policy');

    // 6 ── ESCALATION. Expiry and silence both deny.
    if (verdict.decision === 'ESCALATE') {
      const approved = (await this.opts.onEscalate?.(req, verdict)) ?? false;
      this.opts.onEvent?.({ type: 'escalated', req, approved });
      return this.settle(req, {
        ...verdict,
        decision: approved ? 'ALLOW' : 'DENY',
        reason: approved
          ? `${verdict.reason} — approved by ${this.opts.agent.owner}`
          : `${verdict.reason} — not approved`,
      }, 'escalation', approved ? cost : 0);
    }

    // 7 ── ALLOW.
    return this.settle(req, verdict, 'policy', cost);
  }
}
