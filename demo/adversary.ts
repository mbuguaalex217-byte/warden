/**
 * ============================================================================
 * THE ADVERSARY
 *
 *   node --experimental-strip-types demo/adversary.ts
 *
 * Most systems claim to be tamper-evident. This one attacks itself and prints
 * the result, including any attack that succeeds.
 *
 * The attacks are ordered by sophistication. The last two are the ones that
 * defeat naive implementations, and they are the reason this design has
 * sequence numbers rather than only hash links.
 *
 * If an attack ever prints SURVIVED, that is a real finding and the exit code
 * is non-zero. This file is run in CI on every push.
 * ============================================================================
 */
import { verify, link, GENESIS, type ChainedRecord, type AuditRecord } from '../src/audit.ts';
import { Warden } from '../src/runtime.ts';
import type { Rule } from '../src/policy.ts';
import type { Agent } from '../src/types.ts';
import { header, write, rule, dim, grey, white, bold, green, red, amber, W } from '../src/ui.ts';

// ─── Build a realistic ledger to attack ──────────────────────────────────────
const agent: Agent = {
  id: 'agt_01', name: 'Support Assistant', owner: 'amina@lender.co.ke',
  budgetUsd: 1, grants: [
    { capabilityKey: 'crm.customer.read' },
    { capabilityKey: 'finance.refund.issue', constraints: { maxAmount: 50_000 } },
    { capabilityKey: 'data.record.delete' },
  ],
};
const rules: Rule[] = [
  { id: 'r1', name: 'Block large refunds', priority: 10, effect: 'DENY',
    when: { op: 'all', of: [
      { op: 'capability.is', keys: ['finance.refund.issue'] },
      { op: 'param.gt', path: 'amount', value: 20_000 }]} },
  { id: 'r2', name: 'Allow the rest', priority: 100, effect: 'ALLOW', when: { op: 'always' } },
];

async function buildLedger(): Promise<ChainedRecord[]> {
  const w = new Warden({ agent, rules, defaultEffect: 'DENY', onEscalate: () => true });
  for (let i = 0; i < 24; i++) {
    await w.attempt({
      capabilityKey: i % 4 === 0 ? 'crm.customer.read' : 'finance.refund.issue',
      params: { amount: i % 7 === 0 ? 35_000 : 2_500, customerId: `cus_${i}` },
      intent: `Operation ${i}`,
    });
  }
  return w.ledger;
}

// ─── The attacks ─────────────────────────────────────────────────────────────

interface Attack {
  name: string;
  sophistication: 1 | 2 | 3;
  premise: string;
  mutate: (ledger: ChainedRecord[]) => ChainedRecord[];
  /** What SHOULD catch it. Named so a failure tells you which control broke. */
  caughtBy: string;
  /**
   * True for attacks the chain provably CANNOT catch. Documenting the limit is
   * the point; a suite that only lists wins is marketing, not testing.
   * CI fails on an unexpected survival, never on a declared one.
   */
  expectedToSurvive?: boolean;
}

const clone = (l: ChainedRecord[]) => structuredClone(l);

const ATTACKS: Attack[] = [
  {
    name: 'Flip a decision',
    sophistication: 1,
    premise: 'Change a DENY to an ALLOW so the refusal never appears to have happened.',
    caughtBy: 'HASH_MISMATCH',
    mutate: (l) => {
      const c = clone(l);
      const i = c.findIndex((r) => r.decision === 'DENY');
      c[i]!.decision = 'ALLOW';
      c[i]!.reason = 'Approved by management';
      return c;
    },
  },
  {
    name: 'Reduce a cost',
    sophistication: 1,
    premise: 'Shave the recorded spend so the budget report looks healthier.',
    caughtBy: 'HASH_MISMATCH',
    mutate: (l) => {
      const c = clone(l);
      const i = c.findIndex((r) => r.costUsd > 0);
      c[i]!.costUsd = 0.000001;
      return c;
    },
  },
  {
    name: 'Delete a record',
    sophistication: 1,
    premise: 'Remove the inconvenient entry entirely and hope nobody counts.',
    caughtBy: 'SEQUENCE_GAP + LINK_BROKEN',
    mutate: (l) => clone(l).filter((_, i) => i !== 9),
  },
  {
    name: 'Reorder two records',
    sophistication: 2,
    premise: 'Swap two entries so the sequence of events reads differently.',
    caughtBy: 'LINK_BROKEN',
    mutate: (l) => {
      const c = clone(l);
      [c[6], c[7]] = [c[7]!, c[6]!];
      return c;
    },
  },
  {
    name: 'Forge a trailing record',
    sophistication: 2,
    premise: 'Append a fabricated approval to the end of the chain.',
    caughtBy: 'HASH_MISMATCH',
    mutate: (l) => {
      const c = clone(l);
      const last = c[c.length - 1]!;
      c.push({
        ...last,
        sequence: last.sequence + 1,
        decision: 'ALLOW',
        reason: 'Retroactively authorised',
        prevHash: last.selfHash,
        selfHash: 'f'.repeat(64),
      });
      return c;
    },
  },
  {
    name: 'Re-stitch after deletion',
    sophistication: 3,
    premise:
      'Delete a record, then RECOMPUTE every downstream hash so the links are '
      + 'internally perfect. This defeats a chain that has no sequence numbers.',
    caughtBy: 'SEQUENCE_GAP (the only surviving evidence)',
    mutate: (l) => {
      const kept = clone(l).filter((_, i) => i !== 9);
      let prev = GENESIS;
      return kept.map((r) => {
        const { prevHash, selfHash, ...body } = r;
        const relinked = link(prev, body as AuditRecord);
        prev = relinked.selfHash;
        return relinked;
      });
    },
  },
  {
    name: 'Rebuild the entire history',
    sophistication: 3,
    premise:
      'Write a completely new, internally consistent ledger from genesis. Nothing '
      + 'inside the chain can detect this — only an external anchor can.',
    caughtBy: 'EXTERNAL ANCHOR (not the chain — see note below)',
    expectedToSurvive: true,
    mutate: (l) => {
      const c = clone(l);
      let prev = GENESIS;
      return c.map((r, i) => {
        const { prevHash, selfHash, ...body } = r;
        const rewritten = { ...(body as AuditRecord), sequence: i + 1, decision: 'ALLOW', reason: 'Clean history' };
        const relinked = link(prev, rewritten);
        prev = relinked.selfHash;
        return relinked;
      });
    },
  },
];

// ─── Run ─────────────────────────────────────────────────────────────────────

async function main() {
  const ledger = await buildLedger();

  header('THE ADVERSARY', `Attacking a ${ledger.length}-record ledger, seven ways`);

  const baseline = verify(ledger);
  write(
    dim('  baseline   ') +
    (baseline.valid ? green('CHAIN INTACT') : red('BROKEN')) +
    grey(`   ${baseline.count} records verified from genesis`),
  );
  write();
  write(rule());
  write();

  let unexpected = 0;
  let expected = 0;

  for (const [n, atk] of ATTACKS.entries()) {
    const stars = '●'.repeat(atk.sophistication) + dim('○'.repeat(3 - atk.sophistication));
    write(dim(`  ${String(n + 1).padStart(2, '0')}  `) + white(atk.name.padEnd(30)) + grey(stars));

    // wrap the premise
    const words = atk.premise.split(' ');
    let line = '';
    const lines: string[] = [];
    for (const w of words) {
      if ((line + ' ' + w).trim().length > W - 8) { lines.push(line.trim()); line = w; }
      else line += ' ' + w;
    }
    if (line.trim()) lines.push(line.trim());
    for (const l of lines) write(dim('      ') + grey(l));

    const result = verify(atk.mutate(ledger));
    const kinds = [...new Set(result.failures.map((f) => f.kind))];

    if (result.valid && atk.expectedToSurvive) {
      expected += 1;
      write(dim('      ') + amber('SURVIVES BY DESIGN') + grey(`  — requires ${atk.caughtBy}`));
    } else if (result.valid) {
      unexpected += 1;
      write(dim('      ') + red(bold('SURVIVED UNEXPECTEDLY')) + grey(`  — ${atk.caughtBy} did not fire`));
    } else {
      write(
        dim('      ') + green('CAUGHT') +
        grey(`  ${kinds.join(', ')}  at index ${result.failures[0]!.index}`),
      );
    }
    write();
  }

  write(rule());
  write();

  const detected = ATTACKS.length - expected - unexpected;
  write('  ' + bold(white(`${detected} of ${ATTACKS.length} attacks detected by the chain alone.`)));
  write('  ' + grey(`${expected} survives by design and is documented below. `) +
        (unexpected ? red(bold(`${unexpected} UNEXPECTED — this is a real finding.`)) : grey('0 unexpected.')));
  write();

  // ── The honest part ─────────────────────────────────────────────────────
  header('WHAT THE CHAIN CANNOT DO', 'The limit, stated plainly');

  write(grey('  Attack 07 rebuilds the whole ledger from genesis. Every hash is correct,'));
  write(grey('  every sequence number is contiguous, and no internal check can fail —'));
  write(grey('  because internally, nothing is wrong. The forgery is perfect.'));
  write();
  write(grey('  A hash chain proves ') + white('internal consistency') + grey('. It cannot prove that this'));
  write(grey('  chain is the same one that existed yesterday. Only an ') + white('external anchor'));
  write(grey('  can do that: a Merkle root written to WORM storage, an RFC 3161'));
  write(grey('  timestamp, or a transparency log — something the operator cannot rewrite.'));
  write();
  write(grey('  Any system claiming tamper-proof audit without an external anchor is'));
  write(grey('  claiming something it cannot deliver. This one says so out loud.'));
  write();

  // CI fails only on an UNEXPECTED survival. A documented limitation is not
  // a regression — pretending otherwise would train everyone to ignore red.
  process.exit(unexpected > 0 ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
