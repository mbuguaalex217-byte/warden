/**
 * ============================================================================
 * POLICY ENGINE
 *
 * evaluate() performs zero I/O. Budget state is resolved by the caller and
 * passed in. That purity is what makes a decision reproducible six months
 * later, against the policy as it stood at the time — which is the difference
 * between an audit trail and a pile of logs.
 * ============================================================================
 */
import { capability, type Decision, type RiskClass, type Verdict } from './types.ts';

export interface Rule {
  id: string;
  name: string;
  /** Lower runs first. FIRST MATCH WINS — so a decision is always explainable. */
  priority: number;
  effect: Decision;
  when: Condition;
}

export type Condition =
  | { op: 'always' }
  | { op: 'capability.is';    keys: string[] }
  | { op: 'capability.risk';  classes: RiskClass[] }
  | { op: 'param.gt';         path: string; value: number }
  | { op: 'param.lte';        path: string; value: number }
  | { op: 'all';              of: Condition[] };

export interface EvalContext {
  capabilityKey: string;
  params: Record<string, unknown>;
}

/** Capabilities that a broad rule may never authorise on its own. */
const FLOOR: ReadonlySet<RiskClass> = new Set(['IRREVERSIBLE', 'REGULATED']);

function matches(c: Condition, ctx: EvalContext): boolean {
  switch (c.op) {
    case 'always': return true;
    case 'capability.is': return c.keys.includes(ctx.capabilityKey);
    case 'capability.risk': return c.classes.includes(capability(ctx.capabilityKey).riskClass);
    case 'param.gt': {
      const v = Number(ctx.params[c.path]);
      return Number.isFinite(v) && v > c.value;
    }
    case 'param.lte': {
      const v = Number(ctx.params[c.path]);
      return Number.isFinite(v) && v <= c.value;
    }
    case 'all': return c.of.every((x) => matches(x, ctx));
  }
}

/** Does this rule name the capability outright, rather than matching broadly? */
function namesExplicitly(c: Condition, key: string): boolean {
  if (c.op === 'capability.is') return c.keys.includes(key);
  if (c.op === 'all') return c.of.some((x) => namesExplicitly(x, key));
  return false;
}

export function evaluate(ctx: EvalContext, rules: Rule[], defaultEffect: Decision): Verdict {
  const ordered = [...rules].sort((a, b) => a.priority - b.priority);
  const risk = capability(ctx.capabilityKey).riskClass;

  for (const rule of ordered) {
    if (!matches(rule.when, ctx)) continue;

    // ── THE RISK-CLASS FLOOR ────────────────────────────────────────────
    // The dangerous failure is never an over-strict policy. It is a broad
    // `allow` written for convenience that silently authorises a deletion.
    // A rule may only permit an irreversible action if it says so by name.
    if (rule.effect === 'ALLOW' && FLOOR.has(risk) && !namesExplicitly(rule.when, ctx.capabilityKey)) {
      return {
        decision: 'ESCALATE',
        reason: `"${rule.name}" would allow this, but ${ctx.capabilityKey} is ${risk} `
              + `and the rule does not name it. Escalated by the risk-class floor.`,
        matchedRule: rule.id,
        floorApplied: true,
      };
    }

    return {
      decision: rule.effect,
      reason: `Matched "${rule.name}" (priority ${rule.priority})`,
      matchedRule: rule.id,
    };
  }

  // No rule matched. The floor applies to the default too, or an ALLOW default
  // would be a hole straight through the whole mechanism.
  if (defaultEffect === 'ALLOW' && FLOOR.has(risk)) {
    return {
      decision: 'ESCALATE',
      reason: `No rule matched. Default is ALLOW but ${ctx.capabilityKey} is ${risk}.`,
      floorApplied: true,
    };
  }
  return { decision: defaultEffect, reason: `No rule matched. Default: ${defaultEffect}.` };
}
