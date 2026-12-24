// Sound for the run. One file holds every sound; sfx.json says where each one sits.
// Each event type has its own default; e.p.snd overrides it ('' = silent) and e.p.vol is 0.4, 1 or 1.6.
const SFX = {
  siren: ['Siren', 1, .5], drive: ['Car, racing', 1, .8], calm: ['Car, cruising', 1, .7], garage: ['Garage hum', 1, .6], street: ['Street at night', 1, .7], voices: ['Argument behind a door', 1, .75], crowd: ['Hostile crowd', 1, .8], score: ['Tension score', 1, .7], steps: ['Footsteps', 1, .6],
  cardoor: ['Car door', 0, .9], poddoor: ['Pod door', 0, 1], radio: ['Radio call', 0, .8], ping: ['Tablet chime', 0, .5], lamp: ['Lamp clunk', 0, .6], roller: ['Roller door', 0, .9], buzz: ['Doorbell and buzzer', 0, .8]
};
const SCENE_SND = {};
// The private data adds its own sounds: name, loops or not, volume, the sound to use while it isn't in the file yet, and where it comes from.
if (typeof MORE_SFX !== 'undefined') { Object.assign(SFX, MORE_SFX); Object.assign(SCENE_SND, MORE_SND); }
const Sound = (() => {
  let ctx, out, buf, vbuf, vraw, map, state = 'none', muted = false, last = null, spatial = false, listen = null; const loops = {}, recent = {};
  const q = Math.SQRT1_2, w = (u, v, y) => [4.85 - q * u + q * v, y, -4.85 - q * u - q * v];
  const AZ = { N: 0, NE: 45, E: 90, SE: 135, S: 180, D: 225, W: 270, NW: 315 };
  // Marks where each visitor event starts from, so getting in and out of the car can be told from staying put.
  const prep = abs => { let pl = 'out'; for (const e of abs) if (e.tr === 'visitors') { e.prev = pl; pl = e.p.place; } return abs; };
  function auto(e) { const n = e.name.toLowerCase(), l = e.p.look;
    if (e.tr === 'visitors') return !e.p.place || e.prev === e.p.place ? '' : e.p.place === 'car' || e.prev === 'car' ? 'cardoor' : 'steps';
    if (e.tr === 'doors') return 'poddoor'; if (e.tr === 'radio') return 'radio'; if (e.tr === 'voices') return ''; if (e.tr === 'tablets') return /^nav/.test(e.p.ui) || e.p.ui === 'scene' ? '' : 'ping';
    if (e.tr === 'projection') return SCENE_SND[l] ? SCENE_SND[l] : l === 'crowd' ? 'crowd' : l === 'door' || l === 'window' ? 'voices' : '';
    if (/roller/.test(n)) return 'roller'; if (/doorbell|buzz/.test(n)) return 'buzz'; if (e.tr === 'light') return l === 'siren' ? 'siren' : l === 'interior' ? '' : 'lamp';
    if (/garage/.test(n)) return 'garage'; if (/crowd|score at/.test(n)) return 'score'; if (/comes down|quiet|calm|cruis/.test(n)) return 'calm'; if (/engine|siren|car|drive/.test(n)) return 'drive'; if (/street|voices|city/.test(n)) return 'street'; return 'score'; }
  const pick = e => e.p.snd === undefined || e.p.snd === 'auto' ? auto(e) : e.p.snd;
  function where(e, id) { if (e.tr === 'projection') { let x = 0, z = 0; for (const k of e.p.walls || []) { x += Math.sin(AZ[k] * Math.PI / 180); z -= Math.cos(AZ[k] * Math.PI / 180); } const l = Math.hypot(x, z) || 1; return (e.p.walls || []).length > 7 ? null : id === 'crowd' ? w(0, -5.4, 1.5) : [4 + x / l * 3.8, 1.5, -4 + z / l * 3.8]; } if (id === 'siren') return w(.4, -1.5, 1.7); if (id === 'poddoor') return w(0, -5.8, 1.4); if (id === 'lamp') return w(0, -1.5, 3); if (id === 'steps') return w(0, -4.6, .2); if (id === 'cardoor') return w(1.1, 0, 1); if (id === 'roller') return w(0, 5.4, 1.6); if (id === 'buzz') return w(-1.5, -4.9, 1.4); return SFX[id] && SFX[id][4] ? w(...SFX[id][4]) : null; }
  // Voices and music come in a second file, a moment later. Until then the stand-ins play.
  const real = id => map && (!map[id] || map[id][2] && !vbuf) && SFX[id] && SFX[id][3] ? SFX[id][3] : id, from = id => map[id][2] ? vbuf : buf;
  const more = p => p && p.then(a => { if (!a) return; vraw = a; if (ctx) dec(); }), dec = () => { const a = vraw; vraw = null; if (a) ctx.decodeAudioData(a).then(b => vbuf = b, () => { }); };
  function load(a, m) { map = m; load.raw = a; return state = 'ready'; }
  // Browsers only allow sound after a tap, so this runs from the Play button.
  async function unlock() { if (state !== 'ready') return; if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 8; out = ctx.createGain(); out.gain.value = muted ? 0 : .9; out.connect(lim).connect(ctx.destination); ctx.decodeAudioData(load.raw).then(b => buf = b, () => state = 'missing'); dec(); } if (ctx.state === 'suspended') ctx.resume(); }
  function chain(gain, pos) { const g = ctx.createGain(); g.gain.value = gain; if (spatial && pos) { const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 2; p.rolloffFactor = .8; p.positionX.value = pos[0]; p.positionY.value = pos[1]; p.positionZ.value = pos[2]; g.connect(p).connect(out); return [g, p]; } g.connect(out); return [g, null]; }
  function shot(id, vol = 1, pos, delay = 0) { if (!buf || !map[id] || !from(id)) return; const now = ctx.currentTime; if (recent[id] > now - .5) return; recent[id] = now; const s = ctx.createBufferSource(); s.buffer = from(id); const [g] = chain(SFX[id][2] * vol, pos); s.connect(g); s.start(now + delay, map[id][0], Math.min(map[id][1], SFX[id][1] ? 4 : 9)); return s; }
  function loop(id, vol, pos) { const now = ctx.currentTime; let l = loops[id]; if (vol > 0 && !l) { const s = ctx.createBufferSource(); s.buffer = from(id); s.loop = true; s.loopStart = map[id][0]; s.loopEnd = map[id][0] + map[id][1]; const [g, p] = chain(0, pos); s.connect(g); s.start(now, map[id][0]); l = loops[id] = { s, g, p }; } if (!l) return; if (vol > 0) { l.g.gain.setTargetAtTime(SFX[id][2] * vol, now, .25); if (l.p && pos) { l.p.positionX.value = pos[0]; l.p.positionY.value = pos[1]; l.p.positionZ.value = pos[2]; } } else { l.g.gain.setTargetAtTime(0, now, .12); l.s.stop(now + .8); delete loops[id]; } }
  // Spoken lines. The file holds one clip per line, found by who says what; change the text and only the caption is left.
  const key = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h.toString(36); }, now = {};
  const clip = e => { if ((e.tr !== 'radio' && e.tr !== 'voices') || !map || !map.v || !vbuf || typeof Play === 'undefined') return null; const x = Play.line(e); return x && map.v[key(e.p.who + '|' + x)] || null; };
  const hush = id => { const n = now[id]; delete now[id]; n.g.gain.setTargetAtTime(0, ctx.currentTime, .04); n.s.stop(ctx.currentTime + .25); };
  // Starts each line on time, also when you jump into the middle of it. Only at normal speed: faster, it would be noise.
  function speak(A, t, on) { const live = {}; if (on) for (const e of A.abs) { if (e.start > t || t > e.start + 14) continue; const c = clip(e); if (!c || e.p.snd === '-' || t >= e.start + c[1]) continue; const id = e.id + c[0]; live[id] = 1; if (now[id]) continue; const s = ctx.createBufferSource(); s.buffer = vbuf; const [g] = chain((e.tr === 'radio' ? 1.5 : spatial ? 2.8 : 1.7) * (e.p.vol || 1), Play.from(e, A.abs, t)); s.connect(g); s.start(ctx.currentTime, c[0] + t - e.start, c[1] - t + e.start); now[id] = { s, g }; }
    for (const id in now) if (!live[id]) hush(id); return Object.keys(now).length; }
  function tick(A, t, playing, speed) { if (!ctx || !buf) { last = t; return; } const want = {}, d = last === null ? 0 : t - last, run = playing && d > 0 && d < speed * .4 + .2, busy = speak(A, t, playing && speed <= 1.01), duck = busy ? .45 : 1;
    if (playing) for (const e of A.abs) { if ((e.tr === 'radio' || e.tr === 'voices') && speed <= 1.01 && clip(e) || e.p.stand && map.v && vbuf) continue; const own = pick(e), id = real(own); if (!id || !SFX[id] || !map[id]) continue; const v = e.p.vol || 1, end = e.start + e.dur, pos = where(e, own);
      if (SFX[id][1]) { if (e.start <= t && t < (id === 'steps' ? Math.min(end, e.start + 9) : end)) { const k = Math.min(1, (t - e.start) / Math.min(1.5 * speed, e.dur / 3), (end - t) / Math.min(1.5 * speed, e.dur / 3)); if (!want[id] || want[id][0] < v * k) want[id] = [Math.max(.02, v * k), pos]; } }
      else if (run && speed <= 10) { const at = e.start + (id === 'cardoor' && e.p.place === 'car' ? Math.min(4, e.dur / 2) : 0), hit = x => x > last && x <= t || (x === 0 && last === 0); if (hit(at) || (e.tr === 'doors' && hit(end - 1))) shot(id, v, pos); } }
    for (const id in SFX) if (SFX[id][1]) loop(id, want[id] ? want[id][0] * duck : 0, want[id] && want[id][1]); last = t; }
  function setMuted(m) { muted = m; if (out) out.gain.setTargetAtTime(m ? 0 : .9, ctx.currentTime, .05); }
  function hear(p, f) { if (!ctx) return; const l = ctx.listener; if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); } }
  return { len: e => { const c = clip(e); return c ? c[1] : 0; }, load, more, unlock, tick, prep, auto, pick, setMuted, hear, preview: async id => { await unlock(); for (let i = 0; i < 40 && !buf; i++) await new Promise(r => setTimeout(r, 50)); shot(real(id), 1, null); }, set spatial(v) { spatial = v; }, get state() { return state; }, get muted() { return muted; }, get debug() { return { ctx: ctx?.state, buf: buf?.duration, loops: Object.keys(loops), voices: Object.keys(now).length, recent: { ...recent } }; } };
})();
