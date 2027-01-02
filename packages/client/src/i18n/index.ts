import { type MonumentId, type Upgrade, type Mk, ABILITIES, AMMO, AMMO_IDS, ARMOR, GOODS, PATCH_IDS, type Supplies, CHARGE, METRE, PATCHES, gunStats, hitsOf, rateOf, unitOf, unitOfStat, partsOf, goalOf, LEAST_HAUL, DEEP_HAUL, type Ability, type AbilityId, type AmmoId, type ArmorId, type Extra, type Good, type ItemId, type Part, type PatchId, type Unlock, type Ware, type Reward, type TimedStat, type Gun, type WeaponId, type WeaponSkin, traitWords, type TraitId } from '@bitlets/shared';
import { en, type Texts } from './en.ts';
import { es } from './es.ts';

export const LANGUAGES = { en: 'English', es: 'Español' } as const;
export type Language = keyof typeof LANGUAGES;
const texts: Record<Language, Texts> = { en, es };

let current: Language = 'en';
export const language = () => current;
export function setLanguage(l: Language) { current = l; document.documentElement.lang = l; }
export const guessLanguage = (): Language => (navigator.languages.find((l) => /^(es|en)\b/.test(l))?.startsWith('es') ? 'es' : 'en');

/** The score and the labels use these on every frame. Create each formatter only for languages that have been used. */
function byLanguage<T>(create: (lang: Language) => T) {
  const made: Partial<Record<Language, T>> = {};
  return () => (made[current] ??= create(current));
}
const grouped = byLanguage((lang) => new Intl.NumberFormat(lang, { useGrouping: 'always' } as Intl.NumberFormatOptions));
const tenths = byLanguage((lang) => new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }));
const hundredths = byLanguage((lang) => new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }));
const namesOf = byLanguage((lang) => new Intl.ListFormat(lang));
const past = byLanguage((lang) => new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }));
const future = byLanguage((lang) => new Intl.RelativeTimeFormat(lang));

/** Names one after another, such as "Ana and Leo". */
export const list = (names: readonly string[]) => namesOf().format(names);
/** So much of what a monument asks for, in words. */
export const broughtText = (id: MonumentId, n: number) => { const [one, many] = t().city.monument.units[id]; return n === 1 ? one! : fill(many!, { n: number(n) }); };
/** The texts of the current language. */
export const t = (): Texts => texts[current];
/** Fills in the {placeholders} of a text. */
export const fill = (text: string, values: Record<string, string | number> = {}) => text.replace(/\{(\w+)\}/g, (all, k: string) => (k in values ? String(values[k]) : all));
export const number = (n: number) => grouped().format(Math.floor(n));
export function duration(seconds: number): string {
  const s = Math.floor(seconds), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h} h ${m} min` : m ? `${m} min` : `${s} s`;
}
/** How long ago something happened, in its largest unit. */
export function ago(time: number): string {
  const s = Math.max(0, (Date.now() - time) / 1000), f = past();
  return s < 60 ? f.format(0, 'second') : s < 3600 ? f.format(-Math.floor(s / 60), 'minute') : s < 86_400 ? f.format(-Math.floor(s / 3600), 'hour') : f.format(-Math.floor(s / 86_400), 'day');
}
/** How long until something, rounded up so nobody tries too early. */
export function soon(time: number): string {
  const minutes = Math.max(1, Math.ceil((time - Date.now()) / 60_000)), f = future();
  return minutes < 60 ? f.format(minutes, 'minute') : f.format(Math.ceil(minutes / 60), 'hour');
}
/** The same in days when there are some left. `now` is the clock that it goes by. */
export const within = (time: number, now = Date.now()): string => (time - now < 2 * 86_400_000 ? soon(Date.now() + time - now) : future().format(Math.floor((time - now) / 86_400_000), 'day'));
/** A day of the year, such as 12 January. */
export const dayOf = (time: number) => new Intl.DateTimeFormat(current, { day: 'numeric', month: 'long' }).format(time);
/** A period in whole years when it can be, such as 730 days. */
export const days = (n: number) => { const years = n % 365 === 0; return new Intl.NumberFormat(current, { style: 'unit', unit: years ? 'year' : 'day', unitDisplay: 'long' }).format(years ? n / 365 : n); };

const percent = (k: number) => Math.round(k * 100);
export function itemName(id: ItemId | Ware): string {
  if (id in ABILITIES) return t().ability[id as AbilityId];
  if (id in PATCHES) return t().patch[id as PatchId];
  if (id in ARMOR) return t().armor[id as ArmorId];
  if (id === 'charge') return t().charge;
  if (id === 'bomb') return t().bombVest;
  if (id === 'ammo') return t().bullets;
  return t().weapon[id as WeaponId];
}
/** The numbers that the texts about a consumable may ask for. */
const patchWords = (id: PatchId) => { const p = PATCHES[id], { frost } = PATCHES; return { heal: PATCHES.patch.heal, speed: percent(PATCHES.overclock.speed - 1), less: percent(1 - PATCHES.encrypt.damageTaken), slow: percent(1 - frost.speed), reach: decimal(frost.reach / METRE), radius: decimal(frost.radius / METRE), width: decimal((PATCHES.smoke.radius * 2) / METRE), seconds: 'seconds' in p ? p.seconds : 0 }; };
export const patchDoes = (id: PatchId) => fill(t().patchDoes[id], patchWords(id)), patchMore = (id: PatchId) => fill(t().patchMore[id], patchWords(id));
/** Descriptions take their numbers from the balance data, so they never go stale. */
/** The numbers that the texts about a weapon may need. */
function weaponFacts(gun: Gun) { const { pellets = 1, magazine = 0, burst, chill } = gunStats(gun); return { hits: hitsOf(gun), pellets, magazine, burst: burst?.shots ?? 1, chills: chill?.hits ?? 0, rate: Math.round(rateOf(gun)) }; }
export function itemInfo(id: ItemId | Ware, bullets: AmmoId | null = null): string {
  if (id in ABILITIES) return t().abilityInfo[id as AbilityId];
  if (id === 'ammo') return bullets ? fill(t().bulletsInfo, { n: AMMO[bullets].pack * 2, kind: t().ammo[bullets] }) : t().bulletsAny;
  if (id in PATCHES) return fill(t().patchInfo[id as PatchId], patchWords(id as PatchId));
  if (id in ARMOR) return fill(t().armorInfo, { points: ARMOR[id as ArmorId].points });
  if (id === 'charge') return fill(t().chargeInfo, { points: CHARGE.points });
  if (id === 'bomb') return t().bombVestInfo;
  return fill(t().weaponInfo[id as WeaponId], weaponFacts(id as WeaponId));
}
export const decimal = (n: number) => tenths().format(n);
export const metres = (units: number) => fill(t().card.metres, { n: decimal(units / METRE) }), seconds = (n: number) => fill(t().card.seconds, { n: hundredths().format(n) }), perSecond = (n: number) => decimal(n);
/** The long descriptions of the cards. */
export function abilityMore(id: AbilityId): string { const a: Ability = ABILITIES[id]; return fill(t().abilityMore[id], { seconds: decimal(a.seconds ?? 0), reach: decimal((a.reach ?? 0) / METRE), damage: a.damage ?? 0, heal: a.heal ?? 0, count: a.count ?? 0 }); }
/** With a trait, only the short one: the long ones tell how the ordinary one is used. */
export const weaponMore = (id: WeaponId, trait?: TraitId) => (trait ? fill(t().weaponInfo[id], weaponFacts({ id, trait })) : fill(t().weaponMore[id], weaponFacts(id)));

/** How many of each thing there are, in words. */
export const suppliesNames = ({ patches, ammo }: Supplies) => [
  ...PATCH_IDS.map((p) => { const n = patches.filter((q) => q === p).length; return n > 1 ? `${t().patch[p]} ×${n}` : n ? t().patch[p] : ''; }),
  ...AMMO_IDS.map((k) => (ammo[k] ? fill(t().bulletsFor, { n: number(ammo[k]), kind: t().ammo[k] }) : '')),
].filter(Boolean);

/** With its skin, when it has a special one. */
export const weaponName = (id: WeaponId, skin: WeaponSkin, trait?: TraitId, mk?: Mk) => [t().weapon[id] + (mk ? ` MK${mk}` : ''), ...(skin === 'stock' ? [] : [t().skin[skin]]), ...(trait ? [t().trait[trait]] : [])].join(', ');
/** What a step of the upgrades makes of a weapon, compared with how it came. */
export const upgradeDoes = ({ rate, damage }: Upgrade) => fill(t().upgrade.does, { rate: percent(rate - 1), damage: percent(damage - 1) });
/** What a trait gives and takes away, with its numbers. */
export const traitDoes = (id: TraitId) => fill(t().traitDoes[id], traitWords(id));

/* ---------- Challenges ---------- */
export const challengeText = (id: Unlock, level = 1) => fill(id === 'hat:duck' && level > 1 ? t().timed.bug_goose[1]! : t().challenge[id], { n: decimal(goalOf(id, level) / unitOf(id)) });
/** How far along it is. Rounded down, so it never looks finished before it is. */
export const challengeCount = (id: Unlock, done: number, level = 1) => { const u = unitOf(id); return fill(t().inventory.count, { n: decimal(Math.floor((done / u) * 10) / 10), total: decimal(goalOf(id, level) / u) }); };
/** The same for a challenge with a deadline: they are told apart by what they count. */
export const timedText = ({ stat, goal }: { stat: TimedStat; goal: number }) => { const n = goal / unitOfStat(stat), [one, many] = t().timed[stat as keyof ReturnType<typeof t>['timed']]; return fill(n === 1 ? one! : many!, { n: decimal(n), least: stat === 'deep_haul' ? DEEP_HAUL : LEAST_HAUL }); };
export const timedCount = ({ stat, goal, value }: { stat: TimedStat; goal: number; value: number }) => { const u = unitOfStat(stat); return fill(t().inventory.count, { n: decimal(Math.floor((value / u) * 10) / 10), total: decimal(goal / u) }); };
export const rewardName = (r: Reward) => { const p = partsOf(r); return p.kind === 'ability' ? t().ability[p.ability] : weaponName(p.weapon, p.skin); };
/** The name of anything that a bit can wear or start with. */
export function partName(id: Part): string {
  const x = t(), [kind, name] = id.split(':') as [string, string], one = (list: object) => (list as Record<string, string>)[name];
  return one(kind === 'shape' ? x.shapes : kind === 'eyes' ? x.eyeKinds : kind === 'hat' ? x.hats : kind === 'color' ? x.colors : kind === 'weapon' ? x.weapon : x.extras[kind as Extra]) ?? `${x.color} ${Number(name) + 1}`;
}
export const wareText = (id: Good) => fill(t().wares[id], { n: number(GOODS[id]) });
