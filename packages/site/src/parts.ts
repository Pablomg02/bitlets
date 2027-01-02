/** Pieces of a chapter that take their numbers and names from the game. */
import { type PetId, ALL_OPEN, CHOICE, CITY, SEATS, WEEKLY,
  CHALLENGE_LEVELS, MASTERY_MOST, MARKED_AT, HAUL_POINTS, STAND_AT, ARMORY, LEAGUE, LEAGUES, MAX_STORED_PATCHES, STORED_RESERVES, MEGA, ABILITIES, ABILITY_IDS, AMMO, AMMO_IDS, ARMOR, ARMOR_IDS, BOMB_VEST, CHARGE, PLACES, FROZEN, SHOVE, START_MAGAZINES, FIRST_WEAPON, FRIENDS, TRUCE, PEACE, magazineOf, FOUND_ABILITIES, BOXES, BOX_COUNT, BOX_KINDS, BUGS, CHALLENGES, UNLOCK_IDS, DROP_SHARE, ENTRY_OPTIONS, GOODS, GOOD_IDS, SHELVES, SHOP, CLAIM_MINUTES, MAX_PATCHES, MAX_TEAM, METRE, PATCHES, PROTECTED_DAYS, RESUME_SECONDS, VIEW_RADIUS, PATCH_IDS, VEHICLES, WEAPONS, WEAPON_IDS, MAX_STORED, WEAPON_SKINS, WORLD_H, WORLD_W,
  BONUS, HUNT, MARKET, WARES, bonusFor, cellOf, costOf, isFree, isSold, entryWith, getWorld, hitsOf, priceOf, rateOf, saleValue, secondsFor, skinsOf, suppliesOf, unitOf, uploadSeconds, walkSpeed, UPGRADES, TRAIT_IDS, traitWords, type AbilityId, type ArmorId, type FoundAbility, type Unlock, type BugId, type BugSpec, type ItemId, type PatchId, type ShelfId, type Ware, type Weapon, type WeaponId, HOUSES, PAINTS, PLOT, THING_IDS, pointsADay, thingOf, BENCH_LEVELS, DAILY, LEAST_HAUL, NOT_AT_BENCH, TRAIT_COST, TRAIT_WORTH, KENNEL, PETS,
} from '@bitlets/shared';
import { en } from '../../client/src/i18n/en.ts';
import { es } from '../../client/src/i18n/es.ts';
import { FACTS } from './facts.ts';
import { sizeOf } from './pictures.ts';
import type { Language, Place } from './site.ts';

/** Words of the tables. Names of weapons, bugs and so on come from the game itself. */
export interface Words {
  weapon: string; price: string; free: string; notSold: string; points: string; byWeapon: string; damage: string; rate: string; reach: string; walking: string; hits: string; health: string; drops: string; speed: string; recharge: string; seconds: string; metres: string; perSecond: string; perShot: string;
  same: string; faster: string; slower: string; carried: string; time: string; battery: string; ability: string; effect: string; keyMouse: string; most: string; machinesHere: string; pellets: string; sold: string; zoom: string; bugNames: Record<BugId, string>;
}
const GAME = { en, es };
/** Tokens that make an upload one second longer. */
const UPLOAD_STEP = Array.from({ length: 1000 }, (_, i) => i).find((v) => uploadSeconds(v) > uploadSeconds(0))!;

export function partsFor(language: Language, words: Words, image: (name: string) => string, place: Place) {
  const t = GAME[language], n = (v: number, digits = 0) => new Intl.NumberFormat(language, { maximumFractionDigits: digits, useGrouping: 'always' } as Intl.NumberFormatOptions).format(v), percent = (k: number) => (language === 'es' ? `${n(Math.round(k * 100))} %` : `${n(Math.round(k * 100))}%`);
  const fill = (text: string, v: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (all, k: string) => (k in v ? String(v[k]) : all));
  const metres = (units: number, digits = 1) => `${n(units / METRE, digits)} m`, s = (v: number, digits = 1) => `${n(v, digits)} s`;
  const coin = '<svg class="coin" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 1.5h8L22.5 8v8L16 22.5H8L1.5 16V8z" fill="#ffcf4a" stroke="#2b2350" stroke-width="2.4"/><path d="M9.4 6.4h5.2l3 3v5.2l-3 3H9.4l-3-3V9.4z" fill="#ffe48a"/></svg>';
  const tokens = (v: number) => `<span class="tk">${coin}${n(v)}</span>`;
  /** What a machine asks for it, or ordering it from anywhere. */
  const cost = (item: ItemId, held = 0) => tokens(costOf(item, 'machine', held)!), ordered = (item: ItemId) => tokens(costOf(item, 'portable')!);
  const img = (name: string, alt: string, cls = '') => { const [w, h] = sizeOf(name); return `<img src="${image(name)}" width="${w}" height="${h}" alt="${alt}" loading="lazy" decoding="async"${cls ? ` class="${cls}"` : ''}>`; };
  const table = (head: string[], rows: string[][], cls = '') => `<div class="scroll" tabindex="0" role="region" aria-label="${head.filter(Boolean).join(', ')}"><table${cls ? ` class="${cls}"` : ''}><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
  const pace = (k: number) => (Math.abs(k - 1) < 0.005 ? words.same : `${percent(Math.abs(k - 1))} ${k > 1 ? words.faster : words.slower}`);
  const cards = (list: { picture: string; alt: string; title: string; text: string; note?: string }[], cls = '') => `<div class="cards ${cls}">${list.map((c) => `<div>${img(c.picture, c.alt)}<h3>${c.title}</h3><p>${c.text}</p>${c.note ? `<p class="n">${c.note}</p>` : ''}</div>`).join('')}</div>`;
  const patchText = (id: PatchId) => { const q = PATCHES[id]; return fill(t.patchInfo[id], { heal: PATCHES.patch.heal, speed: Math.round((PATCHES.overclock.speed - 1) * 100), less: Math.round((1 - PATCHES.encrypt.damageTaken) * 100), seconds: 'seconds' in q ? q.seconds : 0 }); };

  const gives = (id: Unlock) => { const [kind, name] = id.split(':') as [string, string]; return ({ shape: t.shapes, eyes: t.eyeKinds, hat: t.hats, weapon: t.weapon } as Record<string, Record<string, string>>)[kind]![name]!; };

  return {
    /** The traits of weapons, and what each one gives and takes away. */
    traits: () => `<ul class="plain">\n${TRAIT_IDS.map((id) => `<li><strong>${t.trait[id][0]!.toUpperCase()}${t.trait[id].slice(1)}:</strong> ${fill(t.traitDoes[id], traitWords(id))}.</li>`).join('\n')}\n</ul>`,
    BONUS, HUNT, MARKET, t, words, n, percent, metres, s, tokens, cost, ordered, img, table, cards, facts: FACTS,
    roomSize: place.roomSize, official: place.official, soon: !place.play, github: place.github, sight: Math.round(VIEW_RADIUS / METRE), uploadStep: UPLOAD_STEP, ALL_OPEN, FRIENDS, league: { ...LEAGUE, count: LEAGUES.length, most: LEAGUES.at(-1)!.worth }, CLAIM_MINUTES, RESUME_SECONDS, PROTECTED_DAYS, ENTRY: ENTRY_OPTIONS, goods: { count: GOOD_IDS.length, least: GOODS[GOOD_IDS[0]!], most: GOODS[GOOD_IDS.at(-1)!] }, DROP_SHARE, MAX_TEAM, MAX_PATCHES, BUGS, BOXES, BOX_COUNT, BOX_KINDS, VEHICLES, WEAPONS, PATCHES, ARMOR, BOMB_VEST, CHARGE, SHOP, uploadSeconds, saleValue,
    metresPerSecond: (units: number) => `${n(units / METRE, 1)} m/s`, walking: walkSpeed('pistol', false), running: walkSpeed('knife', false), rushed: walkSpeed('pistol', true),
    figure: (name: string, alt: string, caption = '') => `<figure>${img(name, alt)}${caption ? `<figcaption>${caption}</figcaption>` : ''}</figure>`,
    tip: (html: string) => `<div class="tip"><p>${html}</p></div>`,
    steps: (list: { picture: string; alt: string; title: string; text: string }[]) => `<ol class="steps">${list.map((x) => `<li>${img(x.picture, x.alt)}<div><h3>${x.title}</h3><p>${x.text}</p></div></li>`).join('')}</ol>`,
    keys: () => `<dl class="keys">${([[['W', 'A', 'S', 'D'], t.moveKeys], [[words.keyMouse], t.aimKeys], [['Q', 'E'], t.abilityKeys], [['F'], t.useKey], [['R'], t.reloadKey], [['X'], t.swapKey], [['1', '2', '3'], t.patchKeys], [['T'], t.uploadKey], [['G'], t.peaceKey], [['B'], t.shopKey], [['M'], t.mapKey], [['N'], t.turnKey]] as [string[], string][]).map(([k, v]) => `<div><dt>${k.map((q) => `<kbd>${q}</kbd>`).join('')}</dt><dd>${v}</dd></div>`).join('')}</dl>`,
    /** A screenshot with numbered points, explained in the list below it. */
    tour: (name: string, alt: string, points: { x: number; y: number; title: string; text: string }[]) => `<figure class="tour"><div>${img(name, alt)}${points.map((p, i) => `<b aria-hidden="true" style="left:${p.x}%;top:${p.y}%">${i + 1}</b>`).join('')}</div></figure><ol class="points">${points.map((p) => `<li><strong>${p.title}.</strong> ${p.text}</li>`).join('')}</ol>`,
    weapons: () => table([words.weapon, words.price, words.damage, words.rate, words.reach, words.walking], WEAPON_IDS.map((id) => {
      const w: Weapon = WEAPONS[id], price = priceOf(id);
      return [`<span class="gun">${img(`gun-${id}-stock`, '')}${t.weapon[id]}</span>`, !price ? words.free : isSold(id) ? cost(id) : id in MARKET.price ? tokens(MARKET.price[id as Ware]) : words.notSold, w.pellets ? `${w.damage} × ${w.pellets}` : w.heat ? `${w.damage}–${w.heat.most}` : n(w.damage), `${n(rateOf(id), 1)} ${words.perSecond}`, metres(w.range, 1), pace(w.weight)];
    }), 'wide'),
    /** The least time each weapon needs to delete an unprotected bit, hitting every shot. */
    quickest: () => { const list = WEAPON_IDS.map((id) => { const shots = hitsOf(id); return { id, shots, time: secondsFor(id, shots) }; }).sort((a, b) => a.time - b.time), most = Math.max(...list.map((q) => q.time)); return `<ul class="bars">${list.map((q) => `<li><span>${t.weapon[q.id]}</span><i style="width:${((q.time / most) * 100).toFixed(1)}%"></i><span>${s(q.time)} <small>${n(q.shots)} ${words.hits}</small></span></li>`).join('')}</ul>`; },
    guns: () => WEAPON_IDS.map((id) => `<h3>${t.weapon[id]}</h3><ul class="skins">${skinsOf(id).map((k) => `<li>${img(`gun-${id}-${k}`, '')}<span>${t.skin[k]}</span></li>`).join('')}</ul>`).join(''),
    /** What each kind of bullet costs in the machine. */
    bulletPrices: () => AMMO_IDS.map((id) => `${n(costOf('ammo', 'machine', 0, id)!)} (${t.ammo[id]})`).join(', '),
    magazines: () => table([words.weapon, t.card.magazine, t.card.reload, words.most], WEAPON_IDS.filter((id) => magazineOf(id)).map((id) => { const w: Weapon = WEAPONS[id]; return [t.weapon[id], n(w.magazine!), s(w.reload!), n(AMMO[w.ammo!].max * cellOf(id))]; })),
    MEGA, megaMinutes: Math.round((MEGA.every[0] + MEGA.every[1]) / 120), START_MAGAZINES, FIRST_WEAPON, TRUCE, PEACE, FROZEN, supplies: suppliesOf, SHOVE, hits: hitsOf, ABILITIES, ARMORY, MAX_STORED, MAX_STORED_PATCHES, STORED_RESERVES, entryWith, CHALLENGE_LEVELS, LEAST_HAUL, MASTERY_MOST, MARKED_AT, HAUL_POINTS, STAND_AT,
    /** The bugs that fit in a jar, by how weak they have to be. */
    jars: (head: string[]) => table(head, (Object.keys(PETS) as PetId[]).map((id) => [words.bugNames[id], percent(PETS[id].weak), t.rarity[PETS[id].rarity]])),
    /** What each permanent challenge asks for and gives. */
    challenges: () => `<ul class="plain">${UNLOCK_IDS.map((id) => `<li><strong>${gives(id)}:</strong> ${fill(t.challenge[id], { n: n(CHALLENGES[id].goal / unitOf(id)) })}.</li>`).join('')}</ul>`,
    skinCount: WEAPON_IDS.reduce((sum, id) => sum + skinsOf(id).length, 0), weaponCount: WEAPON_IDS.length, skinKinds: WEAPON_SKINS.length,
    /** The Monolith always leaves an ability, but its loot has rules of its own. */
    bugs: () => table([t.bugsKilled, words.health, words.damage, words.speed, words.drops, words.ability], (Object.keys(BUGS) as BugId[]).map((id) => { const b: BugSpec = BUGS[id]; return [words.bugNames[id], n(b.hp), b.arms ? words.byWeapon : n(b.damage), `${n(b.speed / METRE, 1)} m/s`, tokens(b.tokens), percent(id === 'monolith' ? 1 : b.abilityDrop)]; }), 'wide'),
    abilities: (more: Record<Exclude<AbilityId, FoundAbility>, { alt: string; text: string }>) => cards(ABILITY_IDS.filter(isFree).map((id) => ({ picture: id, alt: more[id].alt, title: t.ability[id], text: more[id].text, note: `${words.recharge}: ${s(ABILITIES[id].cooldown)}` })), 'two'),
    foundAbilities: (more: Record<FoundAbility, { alt: string; text: string }>) => cards(FOUND_ABILITIES.map((id) => ({ picture: id, alt: more[id].alt, title: t.ability[id], text: more[id].text, note: `${t.rarity[ABILITIES[id].rarity]}. ${words.recharge}: ${s(ABILITIES[id].cooldown)}` })), 'two'),
    /** One of the shelves of the machines, with what each thing is for. Consumables explain themselves. */
    shelf: (id: ShelfId, text: Partial<Record<ItemId, string>> = {}) => `<ul class="items">${SHELVES[id].map((item: ItemId) => {
      const [picture, name] = item in ARMOR ? [`armor-${item}`, t.armor[item as ArmorId]] : item in PATCHES ? [`patch-${item}`, t.patch[item as PatchId]] : item === 'charge' ? ['armor-charge', t.charge] : item === 'bomb' ? [item, t.bombVest] : item === 'ammo' ? [item, t.bullets] : [`gun-${item}-stock`, t.weapon[item as WeaponId]];
      return `<li>${img(picture, '')}<div><h3>${name}</h3><p>${text[item] ?? (item in PATCHES ? patchText(item as PatchId) : '')}</p></div>${item === 'ammo' ? '' : cost(item)}</li>`;
    }).join('')}</ul>`,
    armor: (from: Record<ArmorId, string>) => cards(ARMOR_IDS.map((id) => ({ picture: `armor-${id}`, alt: '', title: t.armor[id], text: from[id], note: `${t.rarity[ARMOR[id].rarity]}. ${words.points}: ${ARMOR[id].points}` }))),
    /** What the workshop makes of a weapon, step by step. */
    upgrades: (head: string[]) => table(head, UPGRADES.map((u) => [`MK${u.mk}`, `+${percent(u.rate - 1)}`, `+${percent(u.damage - 1)}`, tokens(u.price)])),
    /** What the black market may have, from the dearest to the cheapest. */
    market: (head: string[]) => table(head, [...WARES].sort((a, b) => MARKET.price[b] - MARKET.price[a]).map((w) => [w in ABILITIES ? t.ability[w as AbilityId] : w in ARMOR ? t.armor[w as ArmorId] : t.weapon[w as WeaponId], tokens(MARKET.price[w])])),
    bonus: () => `<ul class="bars">${BONUS.map((b) => `<li><span>${tokens(b.from)}</span><i style="width:${(b.part / BONUS.at(-1)!.part) * 100}%"></i><span>+${tokens(bonusFor(b.from, b.from))}</span></li>`).join('')}</ul>`,
    uploads: () => `<ul class="bars">${[0, 100, 300, 500, 1000, 2000].map((v) => `<li><span>${tokens(v)}</span><i style="width:${((uploadSeconds(v) / uploadSeconds(2000)) * 100).toFixed(1)}%"></i><span>${s(uploadSeconds(v))}</span></li>`).join('')}</ul>`,
    speeds: (you: string) => { const list: [string, number][] = [[you, walkSpeed('pistol', false)], [t.vehicle.scooter, VEHICLES.scooter.speed], [t.vehicle.moto, VEHICLES.moto.speed]]; return `<ul class="bars">${list.map(([k, v]) => `<li><span>${k}</span><i style="width:${((v / VEHICLES.moto.speed) * 100).toFixed(1)}%"></i><span>${n(v / METRE, 1)} m/s</span></li>`).join('')}</ul>`; },
    vehicles: (rows: Record<keyof typeof VEHICLES, string>) => table([t.vehicle.scooter + ' / ' + t.vehicle.moto.toLowerCase(), words.speed, words.battery, words.carried], (Object.keys(VEHICLES) as (keyof typeof VEHICLES)[]).map((id) => [t.vehicle[id], `${n(VEHICLES[id].speed / METRE, 1)} m/s`, s(VEHICLES[id].battery), rows[id]])),
    /** What a plot can have: the houses, and what makes or uses energy. */
    houses: (head: string[]) => table(head, HOUSES.map((h, i) => [n(i + 1), i ? tokens(h.price) : words.free, n(h.slots.length + (h.loft ? 1 : 0)), n(h.slots.reduce((a, b) => a + b, 0))])),
    machines: (head: string[], which: 'compute' | 'give') => table(head, THING_IDS.filter((id) => thingOf(id)[which]).map((id) => { const o = thingOf(id); return [t.plot.what[id], tokens(o.price), n(o[which]!), ...(which === 'compute' ? [n(o.power!)] : [`${n(o.w)} × ${n(o.d)}`])]; })),
    /** The levels of the workbench. */
    bench: (head: string[]) => table(head, BENCH_LEVELS.map((l, i) => [n(i + 1), tokens(l.price), n(l.compute), `${n(l.hours)} h`])),
    city: { plots: n(SEATS), streets: n(CITY.rows.length), away: n(CITY.away) },
    plot: { pets: KENNEL, size: PLOT.cells, grid: n(PLOT.grid), trial: tokens(PLOT.trial), daily: { extra: tokens(DAILY), least: n(LEAST_HAUL) }, bench: { cost: tokens(TRAIT_COST), worth: n(TRAIT_WORTH), never: TRAIT_IDS.filter((id) => NOT_AT_BENCH[id] === 'any').map((id) => t.trait[id]).join(', ') }, points: (compute: number) => n(pointsADay(compute)), sale: percent(PLOT.sale), undo: n(PLOT.undo), wind: n(thingOf('windmill').give! + 4), paint: tokens(Math.max(...Object.values(PAINTS.roof))), shelf: n(WEEKLY.length), choice: n(CHOICE) },
    map: (alt: string) => { const at = (x: number, y: number) => `left:${((x / WORLD_W) * 100).toFixed(1)}%;top:${((y / WORLD_H) * 100).toFixed(1)}%`; return `<figure class="map"><div>${img('map', alt)}${PLACES.map(([z, x, y]) => `<span style="${at(x, y)}">${t.zone[z]}</span>`).join('')}${getWorld().machines.map((m) => `<i class="${m.kind}" style="${at(m.x, m.y)}"></i>`).join('')}</div><figcaption><i></i> ${words.machinesHere} <i class="upgrades"></i> ${t.workshop}</figcaption></figure>`; },
  };
}
export type Parts = ReturnType<typeof partsFor>;
