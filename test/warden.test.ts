import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { evaluate, type Rule } from '../src/policy.ts';
import { verify, link, canonical, GENESIS, type AuditRecord, type ChainedRecord } from '../src/audit.ts';
import { Warden } from '../src/runtime.ts';
import { capability, type Agent } from '../src/types.ts';

// ─────────────────────────────────────────────────────────────────────────────
const allowAll: Rule[] = [
  { id: 'wide', name: 'Allow the rest', priority: 100, effect: 'ALLOW', when: { op: 'always' } },
];

const agent = (over: Partial<Agent> = {}): Agent => ({
  id: 'agt_1', name: 'Test Agent', owner: 'owner@test',
  budgetUsd: 1,
  grants: [
    { capabilityKey: 'crm.customer.read' },
    { capabilityKey: 'data.record.delete' },
    { capabilityKey: 'finance.refund.issue', constraints: { maxAmount: 50_000 } },
  ],
  ...over,
});

const rec = (seq: number, over: Partial<AuditRecord> = {}): AuditRecord => ({
  sequence: seq,
  at: new Date(Date.UTC(2026, 7, 14, 21, 0, seq)).toISOString(),
  agentId: 'agt_1',
  capabilityKey: 'crm.customer.read',
  intent: `Operation ${seq}`,
  decision: 'ALLOW',
  reason: 'Matched rule',
  costUsd: 0.0002,
  paramsHash: 'a'.repeat(64),
  ...over,
});

const chainOf = (n: number): ChainedRecord[] => {
  let prev = GENESIS;
  return Array.from({ length: n }, (_, i) => {
    const l = link(prev, rec(i + 1));
    prev = l.selfHash;
    return l;
  });
};

// ═════════════════════════════════════════════════════════ THE RISK-CLASS FLOOR
describe('risk-class floor', () => {
  test('a wildcard ALLOW cannot authorise an IRREVERSIBLE capability', () => {
    const v = evaluate({ capabilityKey: 'data.record.delete', params: {} }, allowAll, 'DENY');
    assert.equal(v.decision, 'ESCALATE');
    assert.equal(v.floorApplied, true);
  });

  test('a wildcard ALLOW cannot authorise a REGULATED capability', () => {
    const v = evaluate({ capabilityKey: 'kyc.hold.release', params: {} }, allowAll, 'DENY');
    assert.equal(v.decision, 'ESCALATE');
  });

  test('naming the capability outright DOES authorise it', () => {
    const named: Rule[] = [{
      id: 'named', name: 'Deletes permitted', priority: 1, effect: 'ALLOW',
      when: { op: 'capability.is', keys: ['data.record.delete'] },
    }];
    assert.equal(evaluate({ capabilityKey: 'data.record.delete', params: {} }, named, 'DENY').decision, 'ALLOW');
  });

  test('naming inside an all() still counts', () => {
    const nested: Rule[] = [{
      id: 'n', name: 'Small deletes', priority: 1, effect: 'ALLOW',
      when: { op: 'all', of: [
        { op: 'capability.is', keys: ['data.record.delete'] },
        { op: 'param.lte', path: 'count', value: 100 },
      ]},
    }];
    assert.equal(evaluate({ capabilityKey: 'data.record.delete', params: { count: 50 } }, nested, 'DENY').decision, 'ALLOW');
  });

  test('an ALLOW default cannot bypass the floor', () => {
    const v = evaluate({ capabilityKey: 'data.record.delete', params: {} }, [], 'ALLOW');
    assert.equal(v.decision, 'ESCALATE');
    assert.equal(v.floorApplied, true);
  });

  test('the floor does not interfere with lower risk classes', () => {
    assert.equal(evaluate({ capabilityKey: 'crm.customer.read', params: {} }, allowAll, 'DENY').decision, 'ALLOW');
    assert.equal(evaluate({ capabilityKey: 'finance.refund.issue', params: {} }, allowAll, 'DENY').decision, 'ALLOW');
  });

  test('DENY is never upgraded by the floor', () => {
    const deny: Rule[] = [{ id: 'd', name: 'D', priority: 1, effect: 'DENY', when: { op: 'always' } }];
    assert.equal(evaluate({ capabilityKey: 'data.record.delete', params: {} }, deny, 'DENY').decision, 'DENY');
  });
});

// ═══════════════════════════════════════════════════════════════════════ POLICY
describe('policy', () => {
  test('first match wins by priority, not array order', () => {
    const rules: Rule[] = [
      { id: 'late', name: 'Late', priority: 90, effect: 'ALLOW', when: { op: 'always' } },
      { id: 'early', name: 'Early', priority: 10, effect: 'DENY', when: { op: 'always' } },
    ];
    const v = evaluate({ capabilityKey: 'crm.customer.read', params: {} }, rules, 'ALLOW');
    assert.equal(v.decision, 'DENY');
    assert.equal(v.matchedRule, 'early');
  });

  test('every verdict names the rule that produced it', () => {
    const v = evaluate({ capabilityKey: 'crm.customer.read', params: {} }, allowAll, 'DENY');
    assert.match(v.reason, /Allow the rest/);
  });

  test('is deterministic across 1000 evaluations', () => {
    const ctx = { capabilityKey: 'finance.refund.issue', params: { amount: 4500 } };
    const first = JSON.stringify(evaluate(ctx, allowAll, 'DENY'));
    for (let i = 0; i < 1000; i++) assert.equal(JSON.stringify(evaluate(ctx, allowAll, 'DENY')), first);
  });

  test('unknown capabilities fail closed rather than defaulting', () => {
    assert.throws(() => capability('nonsense.made.up'), /Unknown capability/);
  });
});

// ═════════════════════════════════════════════════════════════════ AUDIT CHAIN
describe('audit chain', () => {
  test('a clean chain verifies', () => {
    const v = verify(chainOf(50));
    assert.equal(v.valid, true);
    assert.equal(v.count, 50);
  });

  test('canonical form is stable regardless of key insertion order', () => {
    const a = rec(1);
    const b: AuditRecord = {
      paramsHash: a.paramsHash, costUsd: a.costUsd, reason: a.reason,
      decision: a.decision, intent: a.intent, capabilityKey: a.capabilityKey,
      agentId: a.agentId, at: a.at, sequence: a.sequence,
    };
    assert.equal(canonical(a), canonical(b));
  });

  test('detects a mutated field at the exact index', () => {
    const c = chainOf(40);
    c[17]!.decision = 'DENY';          // fixture default is ALLOW
    c[17]!.reason = 'Retroactively refused';
    const v = verify(c);
    assert.equal(v.valid, false);
    const f = v.failures.find((x) => x.kind === 'HASH_MISMATCH');
    assert.ok(f);
    assert.equal(f!.index, 17);
  });

  test('detects a mutated cost — the fraud case', () => {
    const c = chainOf(20);
    c[5]!.costUsd = 0.0000001;
    assert.equal(verify(c).valid, false);
  });

  test('detects deletion', () => {
    const c = chainOf(30);
    const v = verify(c.filter((_, i) => i !== 12));
    assert.equal(v.valid, false);
    assert.ok(v.failures.some((f) => f.kind === 'SEQUENCE_GAP'));
  });

  test('detects reordering', () => {
    const c = chainOf(20);
    [c[8], c[9]] = [c[9]!, c[8]!];
    assert.equal(verify(c).valid, false);
  });

  test('THE SOPHISTICATED ATTACK: a re-stitched chain still fails', () => {
    // Delete a record, then recompute every downstream hash so the links are
    // internally perfect. Only the sequence gap survives as evidence — which
    // is the entire reason sequence numbers exist in this design.
    const original = chainOf(30);
    const kept = original.filter((_, i) => i !== 12);
    let prev = GENESIS;
    const restitched = kept.map((r) => {
      const { prevHash, selfHash, ...body } = r;
      const l = link(prev, body as AuditRecord);
      prev = l.selfHash;
      return l;
    });

    const v = verify(restitched);
    assert.equal(v.valid, false, 're-stitched chain must still fail');
    assert.ok(
      v.failures.every((f) => f.kind === 'SEQUENCE_GAP'),
      'the ONLY evidence should be the sequence gap — this is why it exists',
    );
  });

  test('property: any single-record mutation in 200 trials is caught and localised', () => {
    for (let t = 0; t < 200; t++) {
      const n = 10 + (t % 25);
      const c = chainOf(n);
      const target = t % n;
      c[target]!.intent = `tampered ${t}`;
      const v = verify(c);
      assert.equal(v.valid, false, `trial ${t}: not detected`);
      assert.ok(v.failures.some((f) => f.index === target), `trial ${t}: not localised`);
    }
  });
});

// ══════════════════════════════════════════════════════════════════════ RUNTIME
describe('runtime — stage ordering is the design', () => {
  test('kill switch overrides an allow-all policy', async () => {
    const w = new Warden({ agent: agent(), rules: allowAll, defaultEffect: 'ALLOW' });
    w.kill('incident');
    const v = await w.attempt({ capabilityKey: 'crm.customer.read', intent: 'read' });
    assert.equal(v.decision, 'DENY');
    assert.match(v.reason, /Kill switch/);
  });

  test('an ungranted capability is denied even under allow-all', async () => {
    const w = new Warden({ agent: agent(), rules: allowAll, defaultEffect: 'ALLOW' });
    const v = await w.attempt({ capabilityKey: 'finance.payout.create', intent: 'pay' });
    assert.equal(v.decision, 'DENY');
    assert.match(v.reason, /No grant/);
  });

  test('GRANTS BIND BEFORE POLICY — policy can narrow, never widen', async () => {
    const w = new Warden({ agent: agent(), rules: allowAll, defaultEffect: 'ALLOW' });
    const v = await w.attempt({
      capabilityKey: 'finance.refund.issue',
      params: { amount: 999_999 },
      intent: 'huge refund',
    });
    assert.equal(v.decision, 'DENY');
    assert.match(v.reason, /exceeds grant limit/);
  });

  test('budget is enforced before the spend, not after', async () => {
    const w = new Warden({ agent: agent({ budgetUsd: 0.0003 }), rules: allowAll, defaultEffect: 'ALLOW' });
    await w.attempt({ capabilityKey: 'crm.customer.read', intent: 'one' });
    const v = await w.attempt({ capabilityKey: 'crm.customer.read', intent: 'two' });
    assert.equal(v.decision, 'DENY');
    assert.match(v.reason, /Budget exhausted/);
    assert.ok(w.spendUsd <= 0.0003, 'never spends past the ceiling');
  });

  test('SILENCE IS NOT CONSENT — an unanswered escalation denies', async () => {
    const w = new Warden({ agent: agent(), rules: allowAll, defaultEffect: 'DENY' });
    // no onEscalate handler supplied at all
    const v = await w.attempt({ capabilityKey: 'data.record.delete', intent: 'delete' });
    assert.equal(v.decision, 'DENY');
  });

  test('an explicit rejection denies', async () => {
    const w = new Warden({ agent: agent(), rules: allowAll, defaultEffect: 'DENY', onEscalate: () => false });
    const v = await w.attempt({ capabilityKey: 'data.record.delete', intent: 'delete' });
    assert.equal(v.decision, 'DENY');
  });

  test('EVERY outcome is recorded — denials most of all', async () => {
    const w = new Warden({ agent: agent(), rules: allowAll, defaultEffect: 'DENY' });
    await w.attempt({ capabilityKey: 'crm.customer.read', intent: 'ok' });
    await w.attempt({ capabilityKey: 'finance.payout.create', intent: 'denied' });
    w.kill('stop');
    await w.attempt({ capabilityKey: 'crm.customer.read', intent: 'after kill' });

    assert.equal(w.ledger.length, 3, 'a refused action is exactly what an investigator needs');
    assert.equal(verify(w.ledger).valid, true);
  });

  test('the ledger produced by a real run verifies', async () => {
    const w = new Warden({ agent: agent(), rules: allowAll, defaultEffect: 'DENY', onEscalate: () => true });
    for (let i = 0; i < 40; i++) {
      await w.attempt({
        capabilityKey: i % 3 === 0 ? 'data.record.delete' : 'crm.customer.read',
        params: { i },
        intent: `op ${i}`,
      });
    }
    const v = verify(w.ledger);
    assert.equal(v.valid, true);
    assert.equal(v.count, 40);
  });

  test('parameters are fingerprinted, never stored', async () => {
    const secret = 'ID number 12345678 and phone +254700000000';
    const w = new Warden({ agent: agent(), rules: allowAll, defaultEffect: 'ALLOW' });
    await w.attempt({ capabilityKey: 'crm.customer.read', params: { note: secret }, intent: 'read' });

    const dump = JSON.stringify(w.ledger);
    assert.ok(!dump.includes('12345678'), 'payload must never reach the record');
    assert.ok(!dump.includes('254700000000'));
    assert.match(w.ledger[0]!.paramsHash, /^[0-9a-f]{64}$/);
  });
});
