/**
 * ============================================================================
 * WARDEN — core types
 *
 * An agent is not a user. A user is a person who can be held responsible; an
 * agent is a process that acts on someone's behalf. Everything here follows
 * from that difference.
 * ============================================================================
 */

/**
 * How bad is it if this action happens wrongly?
 *
 * The classes are ordered by *recoverability*, not by importance. That is the
 * useful axis: an expensive mistake you can reverse is safer than a cheap one
 * you cannot.
 */
export type RiskClass =
  | 'INFORMATIONAL'  // read-only, no side effects
  | 'REVERSIBLE'     // writes you can undo
  | 'COSTLY'         // spends money or a metered resource
  | 'IRREVERSIBLE'   // cannot be undone — deletion, dispatch, publication
  | 'REGULATED';     // subject to statutory obligation

export type Decision = 'ALLOW' | 'DENY' | 'ESCALATE';

/** A thing an agent can attempt, described in business terms rather than API terms. */
export interface Capability {
  key: string;              // "finance.refund.issue"
  displayName: string;
  riskClass: RiskClass;
  /** Estimated cost in USD when this action is taken. */
  unitCost?: number;
}

/**
 * Authority granted to one agent over one capability.
 *
 * Grants are checked BEFORE policy. Policy can narrow authority; it can never
 * widen it. If that ordering were reversed, a permissive rule could quietly
 * grant powers nobody ever assigned.
 */
export interface Grant {
  capabilityKey: string;
  constraints?: {
    maxAmount?: number;
    allowedCurrencies?: string[];
  };
}

export interface Agent {
  id: string;
  name: string;
  /** The accountable human. Never null — that is the point. */
  owner: string;
  grants: Grant[];
  /** Hard spend ceiling for this run, in USD. */
  budgetUsd: number;
}

/** One attempted action, before any decision has been made. */
export interface ActionRequest {
  capabilityKey: string;
  params?: Record<string, unknown>;
  /** Human-readable description of intent, for the audit record. */
  intent: string;
}

export interface Verdict {
  decision: Decision;
  reason: string;
  matchedRule?: string;
  /** True when the risk-class floor downgraded a permissive rule. */
  floorApplied?: boolean;
}

/**
 * THE CAPABILITY TAXONOMY
 *
 * Cloud IAM permissions are enumerable because the cloud provider defines
 * them. Business actions are not — "issue refund" means something different at
 * every institution. This is the small seed of a taxonomy that would grow one
 * customer at a time.
 */
export const CAPABILITIES: Record<string, Capability> = {
  'crm.customer.read': {
    key: 'crm.customer.read',
    displayName: 'Read customer record',
    riskClass: 'INFORMATIONAL',
    unitCost: 0.0002,
  },
  'comms.ticket.reply': {
    key: 'comms.ticket.reply',
    displayName: 'Reply to support ticket',
    // Irreversible: you cannot unsend a message to a customer.
    riskClass: 'IRREVERSIBLE',
    unitCost: 0.0015,
  },
  'finance.refund.issue': {
    key: 'finance.refund.issue',
    displayName: 'Issue refund',
    riskClass: 'COSTLY',
    unitCost: 0.0008,
  },
  'finance.payout.create': {
    key: 'finance.payout.create',
    displayName: 'Create payout',
    // Money leaving the business cannot be recalled.
    riskClass: 'IRREVERSIBLE',
    unitCost: 0.0012,
  },
  'data.record.delete': {
    key: 'data.record.delete',
    displayName: 'Delete records',
    riskClass: 'IRREVERSIBLE',
    unitCost: 0.0003,
  },
  'kyc.hold.release': {
    key: 'kyc.hold.release',
    displayName: 'Release KYC hold',
    // AML consequence. Never automate silently.
    riskClass: 'REGULATED',
    unitCost: 0.0005,
  },
};

export function capability(key: string): Capability {
  const c = CAPABILITIES[key];
  if (!c) {
    // Unknown capabilities fail closed. An action nobody has classified is an
    // action nobody has thought about, and the safe answer to an unanswered
    // safety question is "no".
    throw new Error(`Unknown capability "${key}" — refusing to evaluate`);
  }
  return c;
}
