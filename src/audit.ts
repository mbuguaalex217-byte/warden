/**
 * ============================================================================
 * TAMPER-EVIDENT AUDIT CHAIN
 *
 *   selfHash[n] = SHA256( prevHash[n-1] || canonical(record[n]) )
 *
 * The chain catches edits. The SEQUENCE catches deletions — an attacker who
 * removes a record and recomputes every downstream hash produces a chain that
 * verifies perfectly, and only the gap in the numbering gives it away. That is
 * why sequence numbers exist here, and why they have their own test.
 * ============================================================================
 */
import { createHash } from 'node:crypto';

export const GENESIS = '0'.repeat(64);

export interface AuditRecord {
  sequence: number;
  at: string;              // ISO-8601
  agentId: string;
  capabilityKey: string;
  intent: string;
  decision: string;
  reason: string;
  costUsd: number;
  /** Hash of the parameters. We record the fingerprint, never the payload. */
  paramsHash: string;
}

export interface ChainedRecord extends AuditRecord {
  prevHash: string;
  selfHash: string;
}

/**
 * Deterministic serialisation. Two independent implementations must produce
 * byte-identical output or the chain cannot be verified by anyone but us —
 * which would defeat the purpose. Keys sorted, no whitespace, fixed precision.
 */
export function canonical(r: AuditRecord): string {
  const keys = Object.keys(r).sort() as (keyof AuditRecord)[];
  const parts = keys.map((k) => {
    const v = r[k];
    const out = typeof v === 'number' ? v.toFixed(6) : JSON.stringify(v);
    return `${JSON.stringify(k)}:${out}`;
  });
  return `{${parts.join(',')}}`;
}

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export const fingerprint = (v: unknown) => sha256(JSON.stringify(v ?? null));

export function link(prevHash: string, record: AuditRecord): ChainedRecord {
  return { ...record, prevHash, selfHash: sha256(prevHash + canonical(record)) };
}

export type FailureKind = 'HASH_MISMATCH' | 'LINK_BROKEN' | 'SEQUENCE_GAP';

export interface Failure {
  kind: FailureKind;
  index: number;
  detail: string;
}

export interface Verification {
  valid: boolean;
  count: number;
  failures: Failure[];
}

export function verify(chain: ChainedRecord[]): Verification {
  const failures: Failure[] = [];
  let prev = GENESIS;
  let prevSeq: number | null = null;

  chain.forEach((r, i) => {
    if (prevSeq !== null && r.sequence !== prevSeq + 1) {
      failures.push({
        kind: 'SEQUENCE_GAP', index: i,
        detail: `${r.sequence - prevSeq - 1} record(s) missing between ${prevSeq} and ${r.sequence}`,
      });
    }
    prevSeq = r.sequence;

    if (r.prevHash !== prev) {
      failures.push({ kind: 'LINK_BROKEN', index: i, detail: 'prevHash does not match its predecessor' });
    }

    const { prevHash, selfHash, ...body } = r;
    if (sha256(prevHash + canonical(body as AuditRecord)) !== selfHash) {
      failures.push({ kind: 'HASH_MISMATCH', index: i, detail: 'record content was altered after it was written' });
    }
    prev = r.selfHash;
  });

  return { valid: failures.length === 0, count: chain.length, failures };
}
