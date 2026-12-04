import {createHash} from 'node:crypto';

/** The expected digest is obtained directly from the billing-verified Google project. */
export function matchesKampusKey(key: string, expected?: string): boolean {
  return Boolean(key && expected && /^[a-f0-9]{64}$/.test(expected) &&
    createHash('sha256').update(key).digest('hex') === expected);
}
