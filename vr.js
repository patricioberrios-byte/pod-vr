{
const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mm = s => { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const q = Math.SQRT1_2, V3 = THREE.Vector3, SEATS = ['Driver', 'Front passenger', 'Back left', 'Back right'];
let A = null, P = [], t = 0, playing = false, speed = 1, rig, R, cam;

// ---- the run
function calc(d) { let x = 0; const st = {}; P = d.phases.map(p => { st[p.id] = x; x += p.dur; return { ...p, start: st[p.id] }; }); A = { total: x, abs: d.events.filter(e => e.ph in st).map(e => ({ ...e, p: e.p || {}, start: st[e.ph] + e.at })).sort((a, b) => a.start - b.start) }; Sound.prep(A.abs); }
const phase = () => [...P].reverse().find(p => p.start <= t) || P[0];
function seek(x) { t = clamp(x, 0, A.total); jump = true; push(); }
let told = 0; function push() { used = new Set(); Stage.update(A, t, playing, speed); rest(); if (inVR) { const n = performance.now(); if (n - told < 1000) return; told = n; } $('now').textContent = mm(t) + '  ' + phase().name; $('seek').value = t; $('play').textContent = playing ? 'Pause' : 'Play'; const u = (Play.caps || Talk.on) && Play.caption(A.abs, t, Play.caps), c = u ? u.who + ': ' + u.text : ''; if ($('cap').dataset.c !== c) { $('cap').dataset.c = c; $('cap').textContent = ''; if (c) { const s = document.createElement('span'); s.textContent = c; s.className = u.kind; $('cap').append(s); } } }
const caption = () => { const q = Play.caption(A.abs, t); return q ? q.who + ': ' + q.text : ''; };
const how = m => { if (m) Play.mode = m; for (const b of $('how').children) b.classList.toggle('on', b.dataset.m === Play.mode); if (A) push(); };
const toggle = () => { playing = !playing; if (playing) Sound.unlock(); if (playing && t >= A.total - .1) seek(0); push(); };
const hop = d => { const s = P.map(p => p.start); seek(d > 0 ? s.find(x => x > t + .5) ?? A.total : s.filter(x => x < t - 2).pop() ?? 0); };

// Someone changed the timeline: keep playing from the same moment with the new version.
let rv = 0, cur = null; function fresh(d) { if (!d.phases?.length) return; cur = d; if (Talk.on) return; calc(d); rv++; t = Math.min(t, A.total); $('seek').max = A.total; push(); }
const vids = new Map(); let used = new Set();
Stage.video = (e, now) => { const id = e.p.vid; if (!id) return null; used.add(id); let v = vids.get(id); if (!v) { v = {}; vids.set(id, v); Remote.video(id).then(u => { const el = document.createElement('video'); el.muted = el.loop = el.playsInline = true; el.src = u; el.addEventListener('loadedmetadata', () => v.asp = el.videoHeight / el.videoWidth || .5625); const x = new THREE.VideoTexture(el); x.minFilter = THREE.LinearFilter; x.generateMipmaps = false; for (const n of ['loadeddata', 'seeked']) el.addEventListener(n, () => { x.needsUpdate = true; Stage.touch(); }); v.el = el; v.t2 = x; }).catch(() => setTimeout(() => vids.delete(id), 5000)); } const el = v.el; if (!el || el.readyState < 2) return null; v.tex = v.t2; v.asp = v.asp || .5625; const D = el.duration || 1, want = (now - e.start) % D; if (playing) { el.playbackRate = Math.min(speed, 16); if (el.paused) el.play().catch(() => { }); if (Math.abs(el.currentTime - want) > .4 * speed + .3) el.currentTime = want; } else { if (!el.paused) el.pause(); if (Math.abs(el.currentTime - want) > .08 && !el.seeking) el.currentTime = want; } return v; };
const rest = () => { for (const [id, v] of vids) if (v.el && !used.has(id) && !v.el.paused) v.el.pause(); };

function start(d, glb) {
  Sound.spatial = true; Sound.load(SFXB, SFXM); Sound.more(VOX); $('toEdit').onclick = () => goto('edit'); $('caps').onclick = () => press('cap'); capB();
  cur = d; calc(d); $('seek').max = A.total; $('talk').onclick = () => Talk.on ? Talk.stop() : Talk.start();
  Stage.init($('stage'), glb, e => { if (e) { $('msg').textContent = 'The model didn\u2019t load.'; return; } t = 0; push(); setup(); Remote.onSnapshot(s => { if (s.exists) fresh(s.data()); }); });
  for (const [k, n] of Object.entries(Play.MODES)) { const b = document.createElement('button'); b.textContent = n; b.dataset.m = k; b.onclick = () => how(k); $('how').append(b); } how();
  $('play').onclick = toggle; $('seek').oninput = e => seek(+e.target.value);
  $('views').onclick = e => { const b = e.target.closest('button'); if (!b) return; for (const x of $('views').children) x.classList.toggle('on', x === b); Stage.setView(b.dataset.v); };
}

// ---- VR
let seat = 0, follow = true, tall = 0, jump = false, fade = 0, fadeTo = null, place = '', aim = null, hover = null, inVR = false;
let panel, pc, cap, cc, black, mark, lines = [];
const eyeOf = i => { const [u, v] = Stage.SEAT[i]; return Stage.w(u, i < 2 ? .1 : v - .02, i < 2 ? 1.18 : 1.2); };
function board(w, h, W, H) { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = new THREE.CanvasTexture(c); x.encoding = THREE.sRGBEncoding; x.generateMipmaps = false; x.minFilter = THREE.LinearFilter; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: x, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false })); m.renderOrder = 50; m.userData = { g: c.getContext('2d'), x, W, H, key: '' }; return m; }
function setup() {
  R = Stage.R; cam = Stage.cam; const sc = Stage.scene; rig = new THREE.Group(); sc.add(rig);
  panel = board(.72, .66, 1152, 1056); Talk.setup(sc); panel.visible = false; sc.add(panel); cap = board(1.0, .26, 1280, 333); cap.visible = false; sc.add(cap);
  black = new THREE.Mesh(new THREE.SphereGeometry(.18, 12, 8), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false })); black.renderOrder = 99; black.visible = false; sc.add(black);
  mark = new THREE.Mesh(new THREE.RingGeometry(.2, .27, 36), new THREE.MeshBasicMaterial({ color: '#b7a4ff', toneMapped: false, transparent: true, depthWrite: false })); mark.rotation.x = -Math.PI / 2; mark.visible = false; sc.add(mark);
  for (let i = 0; i < 2; i++) { const c = R.xr.getController(i); c.userData.i = i; rig.add(c); rig.add(R.xr.getControllerGrip(i), R.xr.getHand(i)); const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V3(), new V3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: '#cfc3ff', transparent: true, opacity: .8, toneMapped: false })); l.scale.z = 1.5; l.frustumCulled = false; c.add(l); lines.push(l);
    c.addEventListener('connected', e => { c.userData.src = e.data; c.userData.ok = true; }); c.addEventListener('disconnected', () => { c.userData.src = null; c.userData.ok = false; });
    c.addEventListener('selectstart', () => { const h = hit(c); if (h) { press(h.id); return; } if (Talk.on && c.userData.src?.hand && c.userData.src.handedness === 'right') return; /* bare hands: the right pinch is the radio */ c.userData.t0 = performance.now(); if (!seated()) aim = c; else showPanel(!panel.visible); });
    c.addEventListener('selectend', () => { if (aim !== c) return; aim = null; if (Talk.on && c.userData.src?.hand && performance.now() - c.userData.t0 < 600) { mark.visible = false; return; } /* a hand that says stop often touches thumb and finger for a moment */ if (mark.visible) { const p = mark.position.clone(); mark.visible = false; follow = false; go2(() => stand(p.x, p.z, null)); } else if (!c.userData.src?.gamepad || c.userData.src.hand) showPanel(!panel.visible); }); }
  R.setAnimationLoop(loop);
  R.xr.addEventListener('sessionstart', () => { inVR = true; follow = !Talk.on; place = ''; jump = true; if (Talk.on) Talk.spot(); else setTimeout(() => showPanel(true), 900); });
  R.xr.addEventListener('sessionend', () => { inVR = false; panel.visible = cap.visible = black.visible = mark.visible = false; rig.remove(cam); cam.position.set(0, 0, 0); for (const p of Stage.people) p.m.visible = true; Stage.setView(document.querySelector('#views .on').dataset.v); $('enter').textContent = 'Enter VR'; if (Remote.newer) location.reload(); });
  Remote.onnew = () => { if (!inVR && !playing) location.reload(); };
  const no = 'Open this page in the browser of your Quest to step inside. Here you can check that it plays.';
  if (!navigator.xr) { $('msg').textContent = no; return; }
  navigator.xr.isSessionSupported('immersive-vr').then(ok => { $('enter').disabled = !ok; $('msg').textContent = ok ? 'The blue light flashes during the rides. For the rides, sit on a real chair.' : no; }, () => $('msg').textContent = no);
  $('enter').onclick = async () => { Sound.unlock(); const s = R.xr.getSession(); if (s) { s.end(); return; } try { const ses = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'hand-tracking'] }); rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); rig.add(cam); cam.fov = 60; try { scale = clamp(+localStorage.getItem('pod-scale2') || 1, .7, 1); } catch { } R.xr.setFramebufferScaleFactor(scale); fr = ft = low = 0; await R.xr.setSession(ses); /* a steady 72 looks better than a hopping 90 */ if (ses.updateTargetFrameRate && [...(ses.supportedFrameRates || [])].includes(72)) ses.updateTargetFrameRate(72).catch(() => { }); $('enter').textContent = 'Leave VR'; } catch (e) { $('msg').textContent = 'VR didn\u2019t start: ' + e.message; } };
}
const head = () => { const c = R.xr.getCamera(), p = new V3().setFromMatrixPosition(cam.matrixWorld), d = new V3(0, 0, -1).transformDirection(cam.matrixWorld); return { p, yaw: Math.atan2(-d.x, -d.z), d }; };
const local = () => { const p = cam.position, d = new V3(0, 0, -1).applyQuaternion(cam.quaternion); return { p, yaw: Math.atan2(-d.x, -d.z) }; };
// Put the wearer's eyes at a spot. yaw null keeps the way they face; y null keeps their own height.
function put(x, z, yaw, y) { const l = local(); const r = yaw === null ? rig.rotation.y : yaw - l.yaw; rig.rotation.set(0, r, 0); const c = Math.cos(r), s = Math.sin(r); let ey = l.p.y; if (y != null) ey = y; else if (tall) ey = tall; else if (l.p.y < 1.35) ey = 1.65; rig.position.set(x - (l.p.x * c + l.p.z * s), ey - l.p.y, z - (-l.p.x * s + l.p.z * c)); rig.updateMatrixWorld(true); if (panel.visible) setTimeout(() => showPanel(true), 60); }
const stand = (x, z, yaw) => put(x, z, yaw, null);
const seated = () => follow && place === 'car';
const inCar = () => { const s = Stage.people[seat]?.s; return s && s.sit > .5; };
function sit() { const e = eyeOf(seat); put(e.x, e.z, -Math.PI / 4, e.y); }
function join() { const s = Stage.people[seat].s, p = Stage.w(s.u, s.v), d = [s.f[0] - s.u, s.f[1] - s.v]; stand(p.x, p.z, Math.atan2(q * d[0] - q * d[1], q * d[0] + q * d[1])); }
function go2(f) { fadeTo = f; }
// Follow the chosen person: no gliding, just a short blink when they've arrived somewhere.
function track() { const s = Stage.people[seat]?.s; if (!s || !follow) return; let now = s.place; if (now === 'walk') now = jump ? 'walk' + Math.floor(t) : place; if (now !== place || jump) { place = now; go2(() => now === 'car' && inCar() ? sit() : join()); } jump = false; }

// ---- panel
const btns = () => [
  ['play', playing ? 'Pause' : 'Play', 40, 118, 340, 120, playing], ['prev', 'Previous', 400, 118, 340, 120], ['next', 'Next', 760, 118, 352, 120],
  ['s1', '1\u00d7', 40, 258, 256, 100, speed === 1], ['s4', '4\u00d7', 312, 258, 256, 100, speed === 4], ['s10', '10\u00d7', 584, 258, 256, 100, speed === 10], ['cap', 'Captions', 856, 258, 120, 100, Play.caps], ['snd', 'Sound', 992, 258, 120, 100, !Sound.muted],
  ...SEATS.map((n, i) => ['p' + i, n, 40 + i * 272, 440, 256, 100, follow && seat === i]),
  ['free', 'Walk freely', 40, 560, 528, 100, !follow], ['tall', tall ? 'Child\u2019s eyes, 1.40 m' : 'My own height', 584, 560, 528, 100, !!tall],
  ...Object.entries(Play.MODES).map(([k, n], i) => ['m_' + k, n, 40 + i * 362, 728, 348, 88, Play.mode === k]),
  ['close', 'Hide panel', 40, 844, 528, 88], ['exit', 'Leave VR', 584, 844, 528, 88],
  ['talk', Talk.on ? 'To the run' : 'T-rex test', 40, 944, 232, 88, Talk.on], ['tk_t', 'Timer ' + Talk.hold + ' s', 284, 944, 196, 88], ['tk_m', 'Mic ' + Talk.sens, 492, 944, 232, 88], ['tk_l', 'Line ' + Mood.line.d + ' m', 736, 944, 228, 88], ['tk_r', 'Board', 976, 944, 136, 88, Talk.show]];
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.fill(); }
function drawCap(c) { const u = cap.userData; const g = u.g; g.clearRect(0, 0, u.W, u.H); g.font = '500 58px Outfit,system-ui,sans-serif'; const L = []; let l = ''; for (const x of c.split(' ')) { const n = l ? l + ' ' + x : x; if (l && g.measureText(n).width > u.W - 100) { L.push(l); l = x; } else l = n; } L.push(l); const w = Math.min(u.W, Math.max(...L.map(x => g.measureText(x).width)) + 80), hh = L.length * 70 + 44; g.fillStyle = 'rgba(13,26,34,.88)'; rr(g, (u.W - w) / 2, 4, w, hh, 34); g.fillStyle = Play.caption(A.abs, t)?.kind === 'team' ? '#c9f5de' : '#ffd9d2'; g.textAlign = 'center'; g.textBaseline = 'middle'; L.forEach((x, i) => g.fillText(x, u.W / 2, 62 + i * 70)); u.x.needsUpdate = true; }
function drawPanel() { const u = panel.userData, k = [Math.floor(t), playing, speed, seat, follow, tall, Play.caps, Sound.muted, hover, rv, Play.mode, Remote.newer, Talk.on, Talk.hold, Talk.sens, Talk.show, Mood.line.d].join(); if (k === u.key) return; u.key = k; const g = u.g; g.clearRect(0, 0, u.W, u.H); g.fillStyle = 'rgba(13,26,34,.95)'; rr(g, 0, 0, u.W, u.H, 40); g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#eaf1f5'; g.font = '600 50px Outfit,system-ui,sans-serif'; g.fillText(phase().name, 44, 64); g.textAlign = 'right'; g.font = '400 44px Outfit,system-ui,sans-serif'; g.fillText(mm(t) + ' of ' + mm(A.total), 1108, 64); g.textAlign = 'left'; g.fillStyle = '#a9bcc7'; g.font = '400 36px Outfit,system-ui,sans-serif'; g.fillText(Remote.newer ? 'New version ready. Leave VR to load it.' : 'Where you sit and stand', 44, 402); g.fillText('How the team acts', 44, 694); g.textAlign = 'center'; for (const [id, n, x, y, w, h, on] of btns()) { g.fillStyle = on ? '#6a4bcb' : '#28404e'; rr(g, x, y, w, h, 20); if (hover === id) { g.fillStyle = 'rgba(255,255,255,.18)'; rr(g, x, y, w, h, 20); } g.fillStyle = '#fff'; g.font = '500 ' + (w < 130 ? 26 : n.length > 12 && w < 300 ? 31 : 38) + 'px Outfit,system-ui,sans-serif'; g.fillText(n, x + w / 2, y + h / 2 + 2); } u.x.needsUpdate = true; }
function showPanel(v) { panel.visible = v; if (!v) return; const h = head(), f = new V3(-Math.sin(h.yaw), 0, -Math.cos(h.yaw)); panel.position.copy(h.p).addScaledVector(f, seated() ? .62 : .85); panel.position.y -= seated() ? .2 : .28; panel.scale.setScalar(seated() ? .72 : 1); panel.lookAt(h.p); panel.updateMatrixWorld(true); }
const ray = new THREE.Raycaster();
function hit(c) { if (!panel.visible || !c.userData.ok) return null; c.updateMatrixWorld(); ray.ray.origin.setFromMatrixPosition(c.matrixWorld); ray.ray.direction.set(0, 0, -1).transformDirection(c.matrixWorld); const h = ray.intersectObject(panel)[0]; if (!h) return null; const x = h.uv.x * 1152, y = (1 - h.uv.y) * 1056; return { d: h.distance, id: (btns().find(b => x > b[2] && x < b[2] + b[4] && y > b[3] && y < b[3] + b[5]) || [])[0] || null }; }
function capB() { $('caps').setAttribute('aria-pressed', Play.caps); $('caps').textContent = Play.caps ? 'Captions on' : 'Captions off'; }
function press(id) { if (!id) return; if (id === 'talk') { Talk.on ? Talk.stop() : Talk.start(); return; } if (/^tk_/.test(id)) { Talk.set(id); return; } if (Talk.on && /^(prev|next|p\d)$/.test(id)) { Talk.stop(); if (id[0] !== 'p' || id.length > 2) return; } if (id === 'play') toggle(); else if (id === 'prev') hop(-1); else if (id === 'next') hop(1); else if (/^s\d/.test(id)) { speed = +id.slice(1); push(); } else if (id === 'cap') { Play.caps = !Play.caps; capB(); push(); } else if (id === 'snd') Sound.setMuted(!Sound.muted); else if (/^p\d/.test(id)) { seat = +id[1]; follow = true; jump = true; } else if (id === 'free') { follow = false; place = ''; if (inCar()) { const p = Stage.w(0, -3.9); go2(() => stand(p.x, p.z, -Math.PI / 4)); } } else if (id === 'tall') { tall = tall ? 0 : 1.4; if (!seated()) go2(() => { const h = head(); stand(h.p.x, h.p.z, null); }); } else if (/^m_/.test(id)) how(id.slice(2)); else if (id === 'close') showPanel(false); else if (id === 'exit') R.xr.getSession()?.end(); }

// ---- pointing at the floor
const carUV = p => { const dx = p.x - 4.85, dz = p.z + 4.85; return [-q * dx - q * dz, q * dx - q * dz]; };
function allowed(p) { const [u, v] = carUV(p); if (Math.abs(u) < 1.2 && v > -2.65 && v < 2.5) return false; if (p.x > .35 && p.x < 7.65 && p.z < -.35 && p.z > -7.65 && v > -5.6) return true; if (p.x > -.35 && p.x < 8.35 && p.z < .35 && p.z > -8.35) return Math.abs(u) < 1 && v <= -5.4 || v < -6.1; return Mood.free(p.x, p.z); }
function floor(c) { c.updateMatrixWorld(); const o = new V3().setFromMatrixPosition(c.matrixWorld), d = new V3(0, 0, -1).transformDirection(c.matrixWorld); if (d.y > -.08) return null; const k = -o.y / d.y; if (k > 9) return null; const p = o.addScaledVector(d, k); return allowed(p) ? p : null; }
const was = [{}, {}];
function sticks() { for (let i = 0; i < 2; i++) { const c = R.xr.getController(i), g = c.userData.src?.gamepad, w = was[i]; if (!g) continue; const x = g.axes[2] || 0, y = g.axes[3] || 0, dn = k => !!g.buttons[k]?.pressed; if (dn(4) && !w.a && !Talk.on) toggle(); if (dn(5) && !w.b) showPanel(!panel.visible); w.a = dn(4); w.b = dn(5);
    if (Math.abs(x) > .7 && !w.x) { w.x = 1; const h = head(), a = -Math.sign(x) * Math.PI / 6, p = rig.position.clone().sub(h.p).applyAxisAngle(new V3(0, 1, 0), a).add(h.p); rig.position.set(p.x, rig.position.y, p.z); rig.rotation.y += a; } if (Math.abs(x) < .4) w.x = 0;
    if (y < -.7 && !w.y && !seated()) { w.y = 1; aim = c; } if (w.y && y > -.4) { w.y = 0; if (aim === c) { aim = null; if (mark.visible) { const p = mark.position.clone(); mark.visible = false; follow = false; go2(() => stand(p.x, p.z, null)); } } } } }

// Can't keep up for a while? Draw a little less sharp from the next time someone enters VR.
let scale = 1, fr = 0, ft = 0, low = 0; try { scale = clamp(+localStorage.getItem('pod-scale2') || 1, .7, 1); } catch { }
function pace(ms) { if (ms <= 0 || ms > 250) return; fr++; ft += ms; if (ft < 4000) return; low = fr / ft * 1000 < 62 ? low + 1 : 0; fr = ft = 0; if (low === 3) try { localStorage.setItem('pod-scale2', Math.max(.7, scale - .12).toFixed(2)); } catch { } }

// ---- Talk test: one T-rex who reacts to where you stand, what your hands do and whether you talk. Nothing is recorded and nobody checks what you say.
const Talk = (() => {
  const L = typeof TALK === 'undefined' ? {} : TALK; // what he says sits in the private file
  const MOOD = { '-2': [.86, .4, 0, 0, 1.7, .022, 0], '-1': [.9, .7, 0, 0, 3.6, .032, 0], 0: [1, 1.5, .015, 0, 8, .05, 0], 1: [1, .15, 0, -.09, 10, .03, 1], 2: [1, 2.4, .12, .05, 11, .065, 0] }, NAMES = ['Relaxed', 'Calming', 'Panicking', 'Startled', 'Outraged'], AT = [1.5, -7.99], SPOTV = [3, -5.6], n = {}, SENS = ['low', 'normal', 'high'];
  let on = false, hold = 2, sens = 'normal', show = true, back = 0, K = null, hud, bars = 0, c = 0, end = 0, pause = 0, ev = null, id = 0;
  let face = false, lv = 0, st = 'idle', raw = 'idle', rawT = 0, held = 0, run = false, firm = false, used = false, outT = 0, nag = false, due = 0, kind = '', idleN = 0, ask = false, lis = false, sil = 0, spoke = false, tk = false, over = false, ut = 0, evc = 0, br = 0, dist = 9, near = false, aside = false, look = 0; const log = [];
  try { hold = +localStorage.getItem('pod-talk-bar') || 2; sens = localStorage.getItem('pod-talk-mic') || 'normal'; } catch { }

  // ---- the microphone: only how loud it is, and only while this test runs
  const mic = { ok: false, db: -90, floor: -52, thr: -40, up: 0, gap: 9, on: false, len: 0, an: null, ctx: null, err: '', lo: 0, lo0: 0, bt: 0 };
  async function openMic() { if (mic.an) { mic.ctx.resume(); return true; } try { const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } }), x = new (window.AudioContext || window.webkitAudioContext)(), hp = x.createBiquadFilter(), lp = x.createBiquadFilter(), an = x.createAnalyser(); hp.type = 'highpass'; hp.frequency.value = 160; lp.type = 'lowpass'; lp.frequency.value = 3800; an.fftSize = 1024; x.createMediaStreamSource(s).connect(hp).connect(lp).connect(an); Object.assign(mic, { an, ctx: x, s, ok: true, err: '', b: new Float32Array(1024) }); x.resume(); return true; } catch (e) { mic.err = 'No microphone'; return false; } }
  function closeMic() { if (!mic.an) return; for (const x of mic.s.getTracks()) x.stop(); mic.ctx.close().catch(() => { }); Object.assign(mic, { an: null, ctx: null, s: null, ok: false, on: false, len: 0, up: 0, gap: 9, floor: -52, lo: 0, lo0: 0, bt: 0 }); }
  function listen(dt) { if (mic.an) { mic.an.getFloatTimeDomainData(mic.b); let s = 0; for (const x of mic.b) s += x * x; mic.db = Math.max(-90, 10 * Math.log10(s / mic.b.length + 1e-9)); if (mic.db < mic.floor) mic.floor += (mic.db - mic.floor) * Math.min(1, dt * 5); else mic.floor += dt * (mic.on ? .2 : 1.5); mic.bt += dt; mic.lo = Math.min(mic.lo, mic.db); if (mic.bt > 2) { mic.bt = 0; mic.lo0 = mic.lo; mic.lo = 0; } if (mic.lo0 < 0) mic.floor = Math.max(mic.floor, Math.min(mic.lo0, mic.lo) + 2); mic.floor = clamp(mic.floor, -75, -25); /* nothing dipped for a few seconds: that's noise, not talking */ mic.thr = Math.max(-58, mic.floor + { low: 17, normal: 12, high: 8 }[sens]) + (L.voice && (c < end || c < rd.end) ? 8 : 0); } // he comes out of the headset's speakers, so listen less sharply while he talks
    const loud = keys.Space || mic.an && mic.db > mic.thr; if (loud) { mic.up += dt; mic.gap = 0; } else { mic.gap += dt; if (mic.gap > .15) mic.up = 0; } if (mic.up > .16) mic.on = true; if (mic.gap > .6) mic.on = false; mic.loud = loud; if (rd.on) { mic.on = false; mic.up = 0; } mic.len = mic.on ? mic.len + dt : 0; mic.voc = mic.on || mic.up ? (mic.voc || 0) + (loud ? dt : 0) : 0; }

  // ---- hands: an arm out, forward or to the side, one or both, is authority. Anything else is understanding. Lengths scale with how tall someone is.
  const keys = {}; addEventListener('keydown', e => { if (on && /^(KeyF|KeyR|Space)$/.test(e.code)) { keys[e.code] = 1; e.preventDefault(); } }); addEventListener('keyup', e => { delete keys[e.code]; });
  const hand = [null, null], lost = [0, 0]; // lost: when an arm that was out went out of sight
  function hands() { if (!inVR) return keys.KeyF ? 'out' : 'idle'; if (panel.visible) return 'idle'; const l = local(), y = l.p.y, k = y < .6 ? 1 : clamp(y / 1.6, .72, 1.12); const now = performance.now(), was = hand.slice(); hand[0] = hand[1] = null;
    for (let i = 0; i < 2; i++) { const ct = R.xr.getController(i), s = ct.userData.src, g = R.xr.getControllerGrip(i), jw = s && s.hand && R.xr.getHand(i).joints?.wrist, wr = jw && jw.visible ? jw : null, o = wr || (g.visible ? g : ct); if (!s || !wr && !ct.visible) { /* a flat hand has no pointing ray, so go by the wrist */ if (was[i]?.ext) { if (!was[i].gone) lost[i] = now; if (now - lost[i] < 2000) hand[i] = { ...was[i], gone: true }; } continue; } // pointing sideways can take a bare hand out of view of the headset: keep it for 2 s
      const dx = o.position.x - l.p.x, dz = o.position.z - l.p.z, reach = Math.hypot(dx, dz) / k, up = (o.position.y - y) / k, w = was[i]?.ext, far = (s.hand ? .36 : .42) - (w ? .08 : 0); hand[i] = { reach, up, bare: !!s.hand, ext: reach > far && up > (w ? -.52 : -.45) && up < .45 }; } // a bent elbow is fine, and once it's out it may sag a bit
    return hand.some(h => h?.ext) ? 'out' : 'idle'; }

  // ---- what he does
  const pick = k => { n[k] = n[k] || 0; return L[k][n[k]++ % L[k].length]; };
  function cut() { if (ev) { const i = A.abs.indexOf(ev); if (i >= 0) A.abs.splice(i, 1); ev = null; } end = c; }
  // A question hangs in the air until somebody answers.
  function say(k, gap = 0) { cut(); const text = pick(k); ev = { id: 'tk' + ++id, tr: 'voices', name: text, start: t, at: 0, dur: 3, p: { who: 'rex', vol: 1, at: 9.35, tail: -.85, ...(L.voice ? {} : { snd: '-' }) } }; ask = /\?$/.test(text); evc = c; lis = false; held = 0; ev.dur = Math.max(L.voice ? Sound.len(ev) + .15 : 0, 1.2 + text.split(' ').length * .29); const dur = ev.dur; if (ask) ev.dur = 600; A.abs.push(ev); end = c + dur; pause = end + gap; kind = k; idleN = 0; log.push([+c.toFixed(1), k, lv, st, text]); if (log.length > 200) log.shift(); }
  // ---- the radio: hold A or X. The button decides who hears you, so the walls don't while it's down.
  const rd = { on: false, said: 0, open: false, tries: 0, next: 0, reply: '', at: 0, end: 0, ev: null, asked: 0, got: 0, n: 0, note: '' };
  const quiet = () => { if (rd.ev) { const i = A.abs.indexOf(rd.ev); if (i >= 0) A.abs.splice(i, 1); rd.ev = null; } rd.end = Math.min(rd.end, c); };
  function call(k) { quiet(); const text = pick(k), e = rd.ev = { id: 'dk' + ++id, tr: 'radio', name: text, start: t, at: 0, dur: 3, p: { who: 'dispatch', vol: 1, ...(L.voice ? {} : { snd: '-' }) } }; e.dur = Math.max(L.voice ? Sound.len(e) + .1 : 2.6, 1 + text.split(' ').length * .25); A.abs.push(e); rd.end = c + e.dur; log.push([+c.toFixed(1), k, 'radio', near ? 'near' : 'far', text]); }
  let pin = 0, armed = false; const button = dt => { armed = false; if (keys.KeyR) return true; if (!inVR) return false; for (let i = 0; i < 2; i++) { const q = R.xr.getController(i).userData.src, w = q?.gamepad?.buttons; if (!w) continue; if (!q.hand && w[4]?.pressed) return true; if (q.hand && q.handedness === 'right') { if (hand[i]?.ext) { armed = true; pin = 0; } else if (w[0]?.pressed && !panel.visible) { pin += dt; if (pin > .25) return true; } else pin = 0; } } return false; };
  function radio(dt) { const b = button(dt); if (rd.ev && c >= rd.end) quiet();
    if (b && !rd.on) { rd.on = true; rd.said = 0; rd.reply = ''; quiet(); Sound.blip('ptt_on'); for (let i = 0; i < 2; i++) { const g = R.xr.getController(i).userData.src?.gamepad; if (g?.buttons[4]?.pressed) g.hapticActuators?.[0]?.pulse?.(.5, 50); } }
    else if (!b && rd.on) { rd.on = false; Sound.blip('ptt_off'); if (armed && rd.said <= .25) { rd.reply = ''; rd.note = ''; } else if (rd.said > .25) { rd.reply = 'rY'; if (rd.open) rd.got++; rd.open = false; rd.note = 'Answered'; } else { rd.reply = 'rB'; rd.note = 'Nothing heard'; } rd.at = c + .7; }
    if (rd.on) { if (mic.loud) rd.said += dt; return; }
    if (rd.reply) { if (c >= rd.at) { call(rd.reply); if (rd.reply === 'rY') rd.next = rd.end + 9; rd.reply = ''; } return; }
    if (c < rd.end) return;
    if (near) { if (rd.open) { rd.open = false; rd.asked--; rd.note = ''; } rd.next = Math.max(rd.next, c + 5); return; } // close to somebody: dispatch leaves you alone
    if (rd.open) { if (c > rd.end + 8 && c >= end) { if (!rd.tries) { rd.tries = 1; call('rN'); } else { rd.open = false; rd.note = 'No answer'; call('rM'); rd.next = rd.end + 11; } } return; }
    if (c > rd.next && c >= end) { if (++rd.n % 4 === 3) { call('rG'); rd.next = rd.end + 9; } else { call('rA'); rd.open = true; rd.tries = 0; rd.asked++; rd.note = ''; } } }

  const cool = () => { lv -= Math.sign(lv); };
  let cmds = 0; function react(d) { due = 0; held = 0; if (d > 0) cmds++; if (lv < 0 && d > 0) { lv = 1; say('CA', .9); } else if (lv > 0 && d < 0) { lv = 0; say('AC', .9); } else { lv = clamp(lv + d, -2, 2); say((lv > 0 ? 'A' : 'C') + Math.abs(lv), .9); } }
  const hook = () => { sil = 0; say(lv > 0 ? 'hA' : 'h' + -lv); };
  function step(dt) { if (t > 3500) t = 30; c += dt; listen(dt); radio(dt); look = Math.max(0, look - dt);
    const r = hands(); if (r !== raw) { raw = r; rawT = 0; } else rawT += dt; if (raw !== st && rawT > (raw === 'idle' ? .5 : .3)) { st = raw; if (st === 'out') { look = .5; if (tk && !run && !due) used = false; } } outT = st === 'out' ? outT + dt : 0; if (!outT) nag = false;
    if (inVR) { const p = head().p; dist = Mood.line.wall(p.x, p.z) - Mood.line.d; aside = Math.hypot(p.x - AT[0], p.z - AT[1]) > (near ? 3.6 : 3.3); } else { dist = keys.far ? 1 : -.5; aside = false; } near = dist < (near ? .15 : 0) && !aside; // over the line, and at his part of the wall
    if (near && !face) { face = true; cut(); pause = c + .9; look = .9; kind = 'turn'; held = due = 0; run = false; } else if (!near && face) { face = false; held = due = sil = 0; run = lis = spoke = false; say('out', 1); }
    if (!mic.on) tk = used = over = false; else if (!tk) { tk = true; ut = c; over = !!ev && c < end - .6 && !(ask && c - evc > 1); if (ask && !over) end = Math.min(end, c); } // a question may be answered as soon as you've read it
    if (face) { // An arm out while you talk is a command: he reacts at once, also when you interrupt him. Understanding takes a full bar. After a question that's an answer; after anything else silence fills it too, because that's listening. Talking over him never does.
      if (tk && mic.voc > .4) spoke = true;
      if (tk && over && mic.voc > .4 && ev && evc < ut && c < end && st !== 'out') { cut(); ask = lis = false; look = .6; kind = 'cut'; pause = c; }
      if (tk && !used && !run && !due && mic.voc > .25 && (!over || st === 'out')) { used = run = true; firm = false; if (!lis) held = 0; lis = false; }
      if ((run || due) && st === 'out') firm = true; if (run) { held += dt * (firm ? Math.max(1, hold / .4) : 1); if (held >= hold) { run = false; held = hold; due = 1; } }
      if (st === 'out' && lis) { lis = false; held = 0; }
      if (due && firm) { react(1); sil = 0; }
      else if (c >= end && c >= pause && !run && (!mic.on && mic.gap > .55 || mic.len > 5)) { const w = c - end;
        if (due) { react(-1); sil = 1; } else if (kind === 'cut') { if (w > .8) say('over', .3); }
        else if (outT > 7 && lv > 0 && !nag && w > .8) { nag = true; say('held', .8); }
        else if (ask) { if (w > 5) { if (st === 'out') { nag = true; say('mute', .5); } else { if (lv > 0) cool(); say('q', .5); } } }
        else if (/^(turn|q|mute)$/.test(kind)) { if (w > (kind === 'turn' ? 1 : 1.8)) hook(); }
        else if (spoke && st !== 'out' && sil < 2) { lis = true; held += dt; if (held >= hold) { sil++; react(-1); } }
        else if (w > 1) hook(); } }
    else if (c >= end && c > pause + .8 && c > rd.end + .4 && !rd.on && !rd.reply) { if (++idleN && n.b % 2) cool(); say('b', .5); }
    if (ev && c >= end && !(ask && face)) { const i = A.abs.indexOf(ev); if (i >= 0) A.abs.splice(i, 1); ev = null; }
    const M = MOOD[lv], f = 1 - Math.exp(-dt * 6); K.p += (M[0] - K.p) * f; K.arm += (M[1] - K.arm) * f; K.hop += (M[2] - K.hop) * f; K.lean += (M[3] - K.lean) * f; K.up += (M[6] - K.up) * f; K.brow += ([0, -.4, -1, -.8, 1][lv + 2] - K.brow) * f; br += dt * M[4]; K.puff = Math.sin(br) * M[5]; K.look += ((look > 0 || ask && face ? 1 : face && kind !== 'turn' && kind !== 'cut' ? -1 : 0) - K.look) * Math.min(1, dt * 9); K.say = c < end ? 1 : 0; K.still = kind === 'turn' && c < pause || kind === 'cut' ? 1 : 0; K.near = face ? 1 : 0;
    bars += dt; if (bars > .1) { bars = 0; read(); } }

  // ---- the readings beside him: what the system sees
  function read() { if (!hud) return; hud.visible = on && show; if (!hud.visible) return; const u = hud.userData, g = u.g, W = u.W, H = u.H; g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(9,14,20,.9)'; rr(g, 0, 0, W, H, 30); const tx = (s, x, y, z = 34, col = '#eaf1f5', al = 'left') => { g.font = `500 ${z}px Outfit,system-ui,sans-serif`; g.fillStyle = col; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, x, y); }, dim = '#a9bcc7';
    tx('Hands', 36, 50, 34, dim); const blind = inVR && !panel.visible && !hand.some(h => h && !h.gone), hw = panel.visible && inVR ? 'Panel open, hands are off' : st === 'out' ? 'Arm out: a command' : blind ? 'No hands in view' : 'Arm down: understanding'; tx(hw, 230, 50, 36, st === 'out' ? '#ffb39c' : blind || panel.visible && inVR ? '#ffe08a' : '#9ff0cd');
    tx('Voice', 36, 112, 34, dim); tx(mic.err && !keys.Space ? mic.err : mic.on ? 'Talking' : 'Quiet', 230, 112, 38, mic.on ? '#ffe08a' : '#eaf1f5'); if (mic.an) { const q = x => clamp((x + 75) / 60, 0, 1) * 250; g.fillStyle = '#28404e'; g.fillRect(490, 100, 250, 24); g.fillStyle = mic.on ? '#ffe08a' : '#7f98a6'; g.fillRect(490, 100, q(mic.db), 24); g.fillStyle = '#fff'; g.fillRect(488 + q(mic.thr), 94, 4, 36); }
    tx('Timer', 36, 174, 34, dim); g.fillStyle = '#28404e'; g.fillRect(230, 162, 510, 24); g.fillStyle = firm && !lis ? '#ffb39c' : '#9ff0cd'; if (run || due || lis) g.fillRect(230, 162, 510 * Math.min(1, held / hold), 24); tx(run || due ? firm ? 'command' : 'talking' : lis ? 'listening' : ask && face && c >= end ? 'he wants an answer' : c < end && face ? 'let him talk' : '', 485, 175, 24, (run || due || lis) && held / hold > .5 ? '#10222f' : '#eaf1f5', 'center');
    tx('Radio', 36, 236, 34, dim); tx(rd.on ? 'On air' : rd.open ? 'She\u2019s asking: ' + (!inVR ? 'hold R' : hand.some(h => h?.bare) ? 'hold a right pinch' : 'hold A or X') : rd.note || 'Quiet', 230, 236, 34, rd.on ? '#ff8f7a' : rd.open ? '#ffe08a' : '#eaf1f5'); if (rd.asked && !rd.open && !rd.on) tx(`${rd.got} of ${rd.asked} answered`, 740, 236, 30, dim, 'right');
    tx(near ? 'He sees you' : dist < 0 ? 'Over the line, but not near him' : `Step over the line, ${Math.max(.1, dist).toFixed(1)} m`, 36, 298, 34, near ? '#eaf1f5' : '#ffe08a'); if (near) tx(cmds === 1 ? '1 command' : cmds + ' commands', 740, 298, 30, dim, 'right');
    for (let i = 0; i < 5; i++) { const x = 36 + i * 142, o = i === lv + 2; g.fillStyle = o ? '#fff' : '#28404e'; rr(g, x, 338, 134, 60, 12); tx(NAMES[i], x + 67, 369, 26, o ? '#10222f' : '#c5d3db', 'center'); } u.x.needsUpdate = true; Stage.touch(); }

  function setup(sc) { try { Mood.line.set(+localStorage.getItem('pod-line') || 1.5); } catch { } hud = board(.95, .531, 776, 434); hud.visible = false; hud.material.depthTest = true; hud.renderOrder = 9; hud.position.set(3.1, 1.2, -7.86); sc.add(hud); }
  const spot = () => go2(() => stand(SPOTV[0], SPOTV[1], Math.atan2(SPOTV[0] - AT[0], SPOTV[1] - AT[1])));
  async function start() { const okm = await openMic(); let src = cur; calc(src); let e = A.abs.find(x => x.tr === 'projection' && x.p.look === 'crash'); if (!e) { calc(makeDefault()); e = A.abs.find(x => x.tr === 'projection' && x.p.look === 'crash'); } back = t; const T = e.start + e.dur * .1, abs = A.abs.filter(x => x.start <= T && T < x.start + x.dur && !/^(voices|radio|tablets)$/.test(x.tr)).map(x => ({ ...x, id: x.id + 'k', start: 0, dur: 3600, p: { ...x.p, ...(x.tr === 'sound' ? { vol: .35 } : x.tr === 'visitors' ? { place: 'back', split: null } : {}) } }));
    K = { p: 1, arm: 1, hop: 0, lean: 0, look: 0, say: 0, still: 0, near: 0, up: 0, puff: 0, brow: -1 }; ask = lis = spoke = tk = over = false; sil = 0; for (const x of abs) if (x.tr === 'projection' && x.p.look === 'crash') x.p.talk = K; abs.talk = true; A = { total: 3600, abs }; Sound.prep(abs); P = [{ id: 'talk', name: 'Talk to the T-rex', start: 0, dur: 3600 }];
    on = true; for (const k in n) delete n[k]; lv = cmds = 0; face = near = false; st = raw = 'idle'; held = due = 0; c = end = pause = 0; ev = null; kind = ''; Object.assign(rd, { on: false, said: 0, open: false, tries: 0, next: 5, reply: '', at: 0, end: 0, ev: null, asked: 0, got: 0, n: 0, note: '' }); t = 30; speed = 1; playing = true; Sound.unlock(); $('seek').max = 3600; $('talk').textContent = 'Back to the run';
    if (inVR) { showPanel(false); follow = false; place = ''; spot(); } else { $('views').querySelector('[data-v=team]').click(); $('msg').textContent = (okm ? 'Microphone on. ' : 'No microphone, so hold the space bar to talk. ') + ($('enter').disabled ? 'Without a headset: hold F for a hand out, R for the radio.' : 'Now press Enter VR.'); if (okm && !$('enter').disabled && navigator.userActivation?.isActive) $('enter').click(); } push(); }
  function stop() { if (!on) return; cut(); on = false; closeMic(); hud.visible = false; calc(cur); t = Math.min(back, A.total); playing = false; $('seek').max = A.total; $('talk').textContent = 'Talk to the T-rex'; $('msg').textContent = ''; follow = true; place = ''; jump = true; push(); }
  function set(k) { if (k === 'tk_t') hold = hold >= 5 ? 1 : hold + 1; else if (k === 'tk_l') { const d = Mood.line.d; Mood.line.set(d >= 2 ? 1 : d + .25); try { localStorage.setItem('pod-line', Mood.line.d); } catch { } } else if (k === 'tk_m') sens = SENS[(SENS.indexOf(sens) + 1) % 3]; else show = !show; try { localStorage.setItem('pod-talk-bar', hold); localStorage.setItem('pod-talk-mic', sens); } catch { } read(); }
  return { rd, start, stop, step, set, setup, spot, log, keys, mic, hand, get on() { return on; }, get hold() { return hold; }, get sens() { return sens; }, get show() { return show; }, get dbg() { return { lv, st, raw, held, run, firm, due, ask, lis, sil, spoke, over, look: K && +K.look.toFixed(2), kind, dist, near, talking: mic.on, text: ev && ev.name, hand: hand.map(h => h && Object.fromEntries(Object.entries(h).map(([a, b]) => [a, typeof b === 'number' ? +b.toFixed(2) : b]))) }; } };
})();

let last = 0, capP = new V3();
function vrFrame(dt) {
  sticks(); track(); fade = clamp(fade + (fadeTo ? dt : -dt) * 6, 0, 1); if (fadeTo && fade >= 1) { const f = fadeTo; fadeTo = null; f(); }
  const h = head(); black.visible = fade > .01; black.material.opacity = fade; black.position.copy(h.p);
  hover = null; for (let i = 0; i < 2; i++) { const c = R.xr.getController(i), k = hit(c); if (k?.id) hover = k.id; lines[i].visible = !!c.userData.ok && (!!k || aim === c || !seated() && !Talk.on); lines[i].scale.z = k ? k.d : aim === c && mark.visible ? 3 : .6; }
  mark.visible = false; if (aim) { const p = floor(aim); if (p) { mark.position.set(p.x, .02, p.z); mark.visible = true; } }
  if (panel.visible) drawPanel();
  const c = Play.caps || Talk.on ? caption() : ''; cap.visible = !!c; if (c) { const u = cap.userData; if (u.key !== c) { u.key = c; drawCap(c); capP.set(0, 0, 0); }
    const f = new V3(-Math.sin(h.yaw), 0, -Math.cos(h.yaw)), to = h.p.clone().addScaledVector(f, 1.3); to.y -= .42; if (!capP.lengthSq() || capP.distanceTo(to) > 1.5) capP.copy(to); else capP.lerp(to, 1 - Math.exp(-dt * 4)); cap.position.copy(capP); cap.lookAt(h.p); }
}
function loop(n) { if (R.xr.isPresenting) pace(n - last); const dt = Math.min(.1, (n - last) / 1000 || 0); last = n; if (playing) { t += dt * speed; if (t >= A.total) { t = A.total; playing = false; } if (Talk.on) Talk.step(dt); push(); } { const c = R.xr.isPresenting ? head() : null; if (c) Sound.hear(c.p, c.d); else { const f = new V3(); cam.getWorldDirection(f); Sound.hear(cam.getWorldPosition(new V3()), f); } Sound.tick(A, t, playing, speed); } const vr = R.xr.isPresenting; if (vr) { Remote.tick(); R.xr.updateCamera(cam); rig.updateMatrixWorld(true); vrFrame(dt); } Stage.frame(vr && follow ? seat : -1); }
self.__vr = { Talk, draw: () => { drawPanel(); drawCap(caption()); return [panel, cap].map(x => x.userData.g.canvas); }, seek, toggle, press, get A() { return A; }, get rig() { return rig; }, get state() { return { t, seat, follow, place, playing, speed, h: head() }; } };
start(Remote.run || makeDefault(), GLB);
}
