import type { Vendor } from '../contracts/activity.ts';
import { OWN_VENDORS, type OwnLimits, type OwnVendor } from '../contracts/own-settings.ts';
import type { OwnSettingsStore } from '../storage/own-settings.ts';
import { Unusable } from './adapter.ts';

export type OwnGate = Pick<OwnSettingsStore, 'shutBut'>;

const usesUnasked = (vendor: Vendor): vendor is OwnVendor => OWN_VENDORS.some((one) => one === vendor);

/**
 * What this vendor's program is to be kept from, asked right before it is started. Null: it may use what the project
 * brings along that acts by itself. Else it is to be started without that, but for these limits. Throws an `Unusable`
 * for the one that has no way to be started without (Antigravity: none was found on 2026-12-24). When it cannot be found
 * out, it is to be kept from it.
 */
export async function shutFor(gate: OwnGate, vendor: Vendor, folder: string): Promise<OwnLimits | null> {
  if (!usesUnasked(vendor)) return null;
  const limits = await gate.shutBut(folder, vendor).catch((): OwnLimits => ({ deny: [], ask: [] }));
  if (limits !== null && vendor === 'gemini') throw new Unusable('own-settings');
  return limits;
}
