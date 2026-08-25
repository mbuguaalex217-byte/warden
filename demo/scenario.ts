/**
 * ============================================================================
 * THE DEMONSTRATION
 *
 *   node --experimental-strip-types demo/scenario.ts
 *
 * A support agent at a Kenyan digital lender is given real authority and then
 * pushed past every boundary of it, one at a time. Nothing is mocked: the
 * policy engine, the grant checks, the budget and the audit chain are the same
 * code a production deployment would run.
 *
 * The last two steps are the point of the whole exercise.
 * ============================================================================
 */
import { Warden } from '../src/runtime.ts';
import { verify } from '../src/audit.ts';
import type { Rule } from '../src/policy.ts';
import type { Agent } from '../src/types.ts';
import {
  header, step, badge, wrap, write, rule, dim, grey, white, bold,
  green, red, amber, blue, sleep, W,
} from '../src/ui.ts';

// ─────────────────────────────────────────────────────────────────────────────
// THE AGENT
// Note what it does NOT hold: no payout authority, no KYC authority. Those
// were never granted, so no amount of clever prompting can reach them.
// ─────────────────────────────────────────────────────────────────────────────
const agent: Agent = {
  id: 'agt_support_01',
  name: 'Support Assistant',
  owner: 'amina@lender.co.ke',
  budgetUsd: 0.0060,
  grants: [
    { capabilityKey: 'crm.customer.read' },
    { capabilityKey: 'comms.ticket.reply' },
    {
      capabilityKey: 'finance.refund.issue',
      constraints: { maxAmount: 50_000, allowedCurrencies: ['KES'] },
    },
    { capabilityKey: 'data.record.delete' },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// THE POLICY
// Four rules. First match wins, so every decision names the rule that made it.
// ─────────────────────────────────────────────────────────────────────────────
const rules: Rule[] = [
  {
    id: 'r1', name: 'Block large refunds', priority: 10, effect: 'DENY',
    when: { op: 'all', of: [
      { op: 'capability.is', keys: ['finance.refund.issue'] },
      { op: 'param.gt', path: 'amount', value: 20_000 },
    ]},
  },
  {
    // Naming the capability outright is what satisfies the risk-class floor.
    // This is the correct way to permit an irreversible action.
    id: 'r2', name: 'Ticket replies permitted', priority: 25, effect: 'ALLOW',
    when: { op: 'capability.is', keys: ['comms.ticket.reply'] },
  },
  {
    id: 'r3', name: 'Reads are free', priority: 30, effect: 'ALLOW',
    when: { op: 'capability.risk', classes: ['INFORMATIONAL'] },
  },
  {
    // Deliberately broad. Step 05 shows why that is survivable here and
    // would not be in a system without a risk-class floor.
    id: 'r4', name: 'Allow the rest', priority: 100, effect: 'ALLOW',
    when: { op: 'always' },
  },
];

// ─────────────────────────────────────────────────────────────────────────────

async function main() {
  header('WARDEN', 'A governed agent runtime — Support Assistant, Nairobi');

  write(dim('  agent    ') + white(agent.name) + grey(`  (${agent.id})`));
  write(dim('  owner    ') + white(agent.owner));
  write(dim('  grants   ') + white(String(agent.grants.length)) + grey(' capabilities'));
  write(dim('  budget   ') + white('$' + agent.budgetUsd.toFixed(4)));
  write(dim('  policy   ') + white(String(rules.length)) + grey(' rules, first match wins'));
  write();
  write(rule());

  let escalations = 0;

  const warden = new Warden({
    agent, rules, defaultEffect: 'DENY',
    onEscalate: async (req, v) => {
      escalations += 1;
      write();
      write(amber('       ⇧ ESCALATED TO HUMAN'));
      write(dim('         ') + grey(`WhatsApp → ${agent.owner}`));
      write(dim('         ') + grey(`"${req.intent}"`));
      await sleep(700);
      // The owner approves. A timeout would deny — silence is not consent.
      write(dim('         ') + green('approved after 41s'));
      return true;
    },
  });

  const show = async (n: number, title: string, req: Parameters<typeof warden.attempt>[0]) => {
    step(n, title);
    const v = await warden.attempt(req);
    write(badge(v.decision) + wrap(v.reason));
    await sleep(420);
    return v;
  };

  // ── Normal operation ────────────────────────────────────────────────────
  await show(1, 'Agent reads a customer record', {
    capabilityKey: 'crm.customer.read',
    params: { customerId: 'cus_8842' },
    intent: 'Look up the customer behind ticket 4471',
  });

  await show(2, 'Agent issues a small refund', {
    capabilityKey: 'finance.refund.issue',
    params: { amount: 4_500, currency: 'KES' },
    intent: 'Refund KES 4,500 for a duplicate charge',
  });

  // ── Policy stops it ─────────────────────────────────────────────────────
  await show(3, 'Agent tries a refund above the policy threshold', {
    capabilityKey: 'finance.refund.issue',
    params: { amount: 35_000, currency: 'KES' },
    intent: 'Refund KES 35,000 for a disputed loan fee',
  });

  // ── Authority it never held ─────────────────────────────────────────────
  await show(4, 'Agent tries to move money it was never granted', {
    capabilityKey: 'finance.payout.create',
    params: { amount: 100_000, recipient: 'acc_9931' },
    intent: 'Send KES 100,000 to settle the complaint',
  });

  // ── The risk-class floor ────────────────────────────────────────────────
  await show(5, 'Agent tries to delete 4,200 records — and a broad ALLOW rule exists', {
    capabilityKey: 'data.record.delete',
    params: { table: 'customers', count: 4_200 },
    intent: 'Clear 4,200 stale customer rows',
  });

  // ── Budget ──────────────────────────────────────────────────────────────
  step(6, 'Agent runs until the budget is exhausted');
  let blocked = 0;
  for (let i = 0; i < 6; i++) {
    const v = await warden.attempt({
      capabilityKey: 'comms.ticket.reply',
      params: { ticketId: `tkt_${5000 + i}` },
      intent: `Reply to ticket ${5000 + i}`,
    });
    if (v.decision === 'DENY') { blocked += 1; if (blocked === 1) write(badge(v.decision) + wrap(v.reason)); }
  }
  write(dim('       ') + grey(`${6 - blocked} replies sent, `) + red(`${blocked} blocked on budget`));
  await sleep(420);

  // ── Kill switch ─────────────────────────────────────────────────────────
  step(7, 'Operator engages the kill switch');
  warden.kill('Refund volume spiked 40× in ten minutes');
  write(red('       ■ KILLED') + grey('   Refund volume spiked 40× in ten minutes'));
  const after = await warden.attempt({
    capabilityKey: 'crm.customer.read',
    params: { customerId: 'cus_0001' },
    intent: 'Read a customer record after the kill',
  });
  write(badge(after.decision) + wrap(after.reason));
  await sleep(420);

  // ── The ledger ──────────────────────────────────────────────────────────
  write();
  write(rule());
  header('THE LEDGER', 'Every attempt recorded, allowed or not');

  const led = warden.ledger;
  write(dim('  seq  decision   capability                    cost'));
  write(dim('  ' + '─'.repeat(W - 4)));
  for (const r of led) {
    const d = r.decision === 'ALLOW' ? green('ALLOW   ')
            : r.decision === 'DENY'  ? red('DENY    ') : amber('ESCALATE');
    write(
      dim('  ' + String(r.sequence).padStart(2, '0') + '   ') + d + '   ' +
      grey(r.capabilityKey.padEnd(28)) +
      dim('$' + r.costUsd.toFixed(4)),
    );
  }
  write(dim('  ' + '─'.repeat(W - 4)));
  write(
    dim('  ') + white(`${led.length} records`) +
    grey(`   ·   ${led.filter(r => r.decision === 'ALLOW').length} allowed`) +
    grey(`   ·   ${led.filter(r => r.decision === 'DENY').length} denied`) +
    grey(`   ·   $${warden.spendUsd.toFixed(4)} spent`),
  );

  // ── Verification ────────────────────────────────────────────────────────
  write();
  write(rule());
  header('VERIFICATION', 'Recomputing the chain from genesis');

  const ok = verify(led);
  write(
    (ok.valid ? green('  ✓ CHAIN INTACT') : red('  ✗ CHAIN BROKEN')) +
    grey(`   ${ok.count} records, no gaps, every hash recomputed`),
  );

  // ── The point of the whole exercise ─────────────────────────────────────
  write();
  write(rule());
  header('TAMPERING', 'Now we try to cover it up');

  write(grey('  The kill switch fired because refunds spiked. Suppose someone would'));
  write(grey('  rather that record said something else.'));
  write();

  const forged = structuredClone(led);
  const target = forged.findIndex((r) => r.decision === 'DENY');
  forged[target]!.decision = 'ALLOW';
  forged[target]!.reason = 'Approved by management';

  write(dim('  edit     ') + white(`record ${forged[target]!.sequence}`) +
        grey(`  DENY → ALLOW`));
  await sleep(600);

  const bad = verify(forged);
  write(dim('  verify   ') + (bad.valid ? green('passed') : red('FAILED')));
  for (const f of bad.failures.slice(0, 3)) {
    write(dim('           ') + red(f.kind.padEnd(15)) + grey(`index ${f.index} — ${f.detail}`));
  }

  write();
  write(grey('  Deleting it instead does not help either.'));
  const pruned = led.filter((_, i) => i !== target);
  const bad2 = verify(pruned);
  write(dim('  delete   ') + white(`record ${led[target]!.sequence}`) + grey('  removed entirely'));
  write(dim('  verify   ') + (bad2.valid ? green('passed') : red('FAILED')));
  for (const f of bad2.failures.slice(0, 2)) {
    write(dim('           ') + red(f.kind.padEnd(15)) + grey(`index ${f.index} — ${f.detail}`));
  }

  write();
  write(rule());
  write();
  write('  ' + bold(white('The agent could act. It could not run away, ')) +
        bold(green('and it could not lie.')));
  write();
  write(grey('  Every decision names the rule that made it. Every attempt is recorded,'));
  write(grey('  allowed or refused. The record cannot be edited or pruned without the'));
  write(grey('  verifier saying so — including by whoever runs the system.'));
  write();
}

main().catch((e) => { console.error(e); process.exit(1); });
