import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ABILITY_IDS, DEFAULT_LOOK, PATCH_IDS, WEAPON_IDS, getWorld, type FxEvent } from '@bitlets/shared';
import { Demo, PLACE, type Shown } from '../src/demo.ts';

/** Watches a demonstration for a few seconds. */
function watch(shown: Shown, seconds = 6) {
  const demo = new Demo(shown, DEFAULT_LOOK), seen = new Set<FxEvent['k']>(); let flags = { shield: false, cloak: false, repair: false, blades: false, helper: false, overclock: false, encrypt: false }, hurt = false, inside = true, me = 0, far = 0, frozen = false, healed = false, low = 100, cloud = false, left = Infinity, right = -Infinity; const flashes = new Set<object>();
  for (let i = 0; i < seconds * 60; i++) {
    const before = demo.match; demo.update(1 / 60); if (demo.match !== before) low = 100; const { scene } = demo.match; for (const f of scene.fx) seen.add(f.e.k); if (scene.bullets.length) seen.add('shot'); cloud ||= scene.smokes.length > 0; for (const f of scene.fx) if (f.e.k === 'flash' && f.e.o === demo.match.id) flashes.add(f);
    for (const b of scene.bits) { if (b.id === demo.match.id) { left = Math.min(left, b.x); right = Math.max(right, b.x); flags = { shield: flags.shield || b.shield, cloak: flags.cloak || b.cloak, repair: flags.repair || !!b.repair, blades: flags.blades || !!b.blades, helper: flags.helper || scene.bugs.some((m) => m.helper === 'ours'), overclock: flags.overclock || b.overclock, encrypt: flags.encrypt || b.encrypt }; if (me) far = Math.max(far, Math.abs(b.x - me)); me = b.x; } else { hurt ||= b.flash > 0; frozen ||= !!b.frost; } healed ||= b.id === demo.match.id && b.hp > low + 30; low = b.id === demo.match.id ? b.hp : low; inside &&= Math.abs(b.x - PLACE.x) <= PLACE.wide && Math.abs(b.y - PLACE.y) <= PLACE.deep; }
  }
  return { seen, hurt, inside, ...flags, far, frozen, healed, cloud, covered: right - left, shots: flashes.size };
}

test('nothing gets in the way where the demonstrations happen', () => {
  const w = getWorld(); for (let x = -PLACE.wide; x <= PLACE.wide; x += 20) for (let y = -PLACE.deep; y <= PLACE.deep; y += 20) assert.ok(w.free(PLACE.x + x, PLACE.y + y, 20) && !w.inPond(PLACE.x + x, PLACE.y + y), `${x}, ${y}`);
});

test('every ability shows what it does, inside the picture', () => {
  for (const ability of ABILITY_IDS) {
    const d = watch({ ability }); assert.ok(d.inside, `${ability} leaves the picture`);
    assert.ok({ dash: d.seen.has('ghost'), blink: d.far > 60, shield: d.shield && d.seen.has('guard'), pulse: d.seen.has('ring') && d.hurt, hook: d.seen.has('hook') && d.hurt, cloak: d.cloak, repair: d.repair, blades: d.blades && d.hurt, meteors: d.seen.has('meteor') && d.hurt, helper: d.helper && d.hurt }[ability], ability);
  }
});

/** Without the consumable there is a single dash, and a single shot each time it starts over. */
test('every consumable shows what it does, inside the picture', () => {
  for (const patch of PATCH_IDS) {
    const d = watch({ patch }); assert.ok(d.inside, `${patch} leaves the picture`);
    assert.ok({ patch: d.healed, overclock: d.overclock, encrypt: d.encrypt, reboot: d.covered > 300, bullets: d.shots > 3 && d.seen.has('slash'), frost: d.seen.has('frost') && d.frozen, smoke: d.cloud && d.cloak, jar: d.seen.has('jar') }[patch], patch);
  }
});

test('every weapon hits someone', () => { for (const weapon of WEAPON_IDS) { const d = watch({ weapon }); assert.ok(d.hurt && d.inside, weapon); } });
