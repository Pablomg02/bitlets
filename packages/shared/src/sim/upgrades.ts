/** What the machines do to the weapon in the hands. It is for that life: the weapon goes home as it was found, and whoever deletes its owner gets it as it is. See UPGRADES in content.ts. */
import { UPGRADES, UPGRADE_BACK, type Mk, type Upgrade, type WeaponId } from '../content.ts';
import { backOf, type Held } from '../gun.ts';
import type { NoticeCode } from '../protocol.ts';
import { getWorld, ringAt } from '../world.ts';
import { wonOf } from './brought.ts';
import { machineBeside } from './shop.ts';
import type { Sim } from './sim.ts';
import type { Bit } from './types.ts';

/** What comes next for it, if there is anything left. */
export const nextFor = ({ mk }: Pick<Held, 'mk'>): Upgrade | null => UPGRADES[mk ? mk - 1 : 0] ?? null;
/** Whether the machine with that place in the list of the island can do it. */
export function doesUpgrade(machine: number, step: Upgrade): boolean { const m = getWorld().machines[machine]; return !!m && (!step.middle || ringAt(m.x, m.y) === 'middle'); }

/** What uploading with its weapons gives back. It is paid to whoever has them, like selling them. */
export const refundOf = (b: Bit) => UPGRADES.reduce((n, u) => n + [b.weapon, backOf(b)].reduce((q, w) => q + (w?.mk && u.mk <= w.mk ? u.price * UPGRADE_BACK : 0), 0), 0);

/** The best step among its weapons, or 0. */
export const bestMk = (b: Bit) => Math.max(b.weapon.mk ?? 0, backOf(b)?.mk ?? 0);

/** The weapon and the step that somebody had in front of them when they asked. */
export interface Asked { weapon: WeaponId; mk: Mk }

/** What it pays with was won in this life, so what it brought stays as it is. With `asked`, nothing else is done: two quick clicks are not two steps, nor does it go to the other weapon if it has just changed. */
export function upgrade(sim: Sim, b: Bit, asked?: Asked): boolean {
  const machine = b.gone ? null : machineBeside(b); if (machine === null) return false; const step = nextFor(b.weapon); if (asked && (asked.weapon !== b.weapon.id || (step && asked.mk !== step.mk))) return false;
  const no: NoticeCode | null = !step ? 'upgrade_most' : !doesUpgrade(machine, step) ? 'upgrade_middle' : b.tokens < step.price ? 'not_enough' : wonOf(b.life, b.tokens) < step.price ? 'market_won' : null;
  if (!step || no) { sim.events.notice(b, no!); return false; }
  b.weapon.mk = step.mk; b.tokens -= step.price;
  sim.events.flow('machine', step.price, b.bot); sim.events.bought(b, `mk${step.mk}`, step.price); sim.events.notice(b, 'upgraded', { weapon: b.weapon.id, mk: step.mk }); sim.halo(b, 50 + step.mk * 8, '#ffcf5a');
  return true;
}
