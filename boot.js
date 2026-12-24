// Opens the page: code, key, files, then the timeline or the VR view. Both read and save the same run on the server.
const $B = id => document.getElementById(id);
const Remote = (() => {
  let tok = '', rev = 0, run = null, last = 0, flying = false, newer = false; const subs = [], API = { get run() { return run; }, get newer() { return newer; } };
  const call = (a, o = {}, init = {}) => fetch('k.php?' + new URLSearchParams({ a, ...o }), { cache: 'no-store', ...init, headers: { 'X-Pod': tok } }).then(r => { if (r.status === 401) { try { localStorage.removeItem('pod-open'); } catch { } } if (!r.ok) throw new Error('server ' + r.status); return r; });
  const sig = f => JSON.stringify(Object.entries(f).sort()), snap = () => ({ exists: !!run, data: () => run });
  async function pull() { if (flying) return; flying = true; last = performance.now(); try { const d = await (await call('run', { r: rev })).json(); if (d.run && d.rev !== rev) { rev = d.rev; run = d.run; for (const f of subs) f(snap()); } if (d.files && !newer && sig(d.files) !== sig(APP.files)) { newer = true; API.onnew && API.onnew(); } } finally { flying = false; last = performance.now(); } }
  const tick = () => { if (performance.now() - last > 3000) pull().catch(() => { }); };
  setInterval(() => { if (tok && !document.hidden) tick(); }, 1000);
  return Object.assign(API, { tick, pull, open: t => { tok = t; return pull(); },
    onSnapshot(f) { subs.push(f); f(snap()); },
    async set(d) { const r = await (await call('run', {}, { method: 'POST', body: JSON.stringify(d) })).json(); rev = r.rev; run = d; },
    async upload(f, pct) { const id = [...crypto.getRandomValues(new Uint8Array(9))].map(x => x.toString(16).padStart(2, '0')).join(''); for (let o = 0; o < f.size; o += 1048576) { await call('vid', { id, o }, { method: 'POST', body: f.slice(o, o + 1048576) }); pct && pct(Math.min(1, (o + 1048576) / f.size)); } return { id }; },
    video: (id, type = 'video/mp4') => call('vid', { id }).then(r => r.blob()).then(b => URL.createObjectURL(new Blob([b], { type }))) });
})();
(async () => {
  const wait = $B('wait'), say = s => wait.textContent = s, get = (n, k = 'arrayBuffer') => fetch(APP.files[n]).then(r => { if (!r.ok) throw new Error(n); return r[k](); });
  const hs = /OculusBrowser|Quest/i.test(navigator.userAgent), v = new URLSearchParams(location.search).get('v'), VR = v ? v === 'vr' : hs;
  let mine = null; try { mine = JSON.parse(localStorage.getItem('pod-open')); } catch { }
  if (!mine) { mine = await gate(); try { localStorage.setItem('pod-open', JSON.stringify(mine)); } catch { } }
  say('Loading the pod'); wait.hidden = false; wait.style.display = '';
  try {
    const rsa = await crypto.subtle.importKey('jwk', mine.k, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt']);
    const open = async n => { const b = await get(n), k = await crypto.subtle.importKey('raw', await crypto.subtle.decrypt('RSA-OAEP', rsa, b.slice(0, 256)), 'AES-GCM', false, ['decrypt']); return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(256, 268) }, k, b.slice(268)); };
    const js = (src, text) => new Promise((ok, no) => { const s = document.createElement('script'); if (text) { s.textContent = text; document.body.append(s); ok(); } else { s.src = APP.files[src]; s.onload = ok; s.onerror = () => no(new Error(src)); document.body.append(s); } });
    const [data, glb, snd, map, html] = await Promise.all([open('data.bin'), open('pod.bin'), open('sfx.bin'), get('sfx.json', 'json'), get(VR ? 'view.html' : 'edit.html', 'text'), js('three.min.js').then(() => js('GLTFLoader.js')).then(() => js('OrbitControls.js')), Remote.open(mine.t)]);
    self.GLB = glb; self.SFXB = snd; self.SFXM = map; self.VOX = APP.files['vox.bin'] ? open('vox.bin').catch(() => null) : null; await js('', new TextDecoder().decode(data));
    const d = document.createElement('div'); d.innerHTML = html; wait.remove(); document.body.prepend(...d.childNodes);
    self.goto = m => location.search = '?v=' + m;
    await js('mood.js'); await js(VR ? 'stage-vr.js' : 'stage-edit.js'); await js('sound.js'); await js(VR ? 'vr.js' : 'app.js');
  } catch (e) { console.error(e); if (/401|operation/i.test(e.message + e.name)) { try { localStorage.removeItem('pod-open'); } catch { } location.reload(); return; } if (wait.isConnected) say('It didn\u2019t load. Check your connection and reload the page.'); }

  function gate() { return new Promise(done => {
    wait.style.display = 'none'; const g = document.createElement('main'); g.id = 'gate';
    g.innerHTML = `<style>#gate{height:100%;display:grid;place-content:center;justify-items:center;gap:18px;padding:24px;color:#eaf1f5;font:400 17px/1.45 Outfit,system-ui,sans-serif}#gate h1{font-size:30px;margin:0;line-height:1.1}#dots{display:flex;gap:16px}#dots i{width:18px;height:18px;border-radius:50%;border:2px solid #7f98a6;box-sizing:border-box}#dots i.on{background:#fff;border-color:#fff}#pad{display:grid;grid-template-columns:repeat(3,96px);gap:12px}#pad button{height:84px;font:500 32px Outfit,system-ui,sans-serif;color:inherit;background:#28404e;border:0;padding:0;border-radius:16px;cursor:pointer}#pad button:hover{background:#355364}#pad button:focus-visible{outline:2px solid #b7a4ff;outline-offset:2px}#err{margin:0;min-height:1.5em;color:#ffb3a6}</style><h1>Enter the code</h1><div id="dots" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div id="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-d="${n}">${n}</button>`).join('')}<span></span><button data-d="0">0</button><button data-d="del" aria-label="Delete last digit" style="font-size:20px">Delete</button></div><p id="err" role="alert"></p>`;
    document.body.prepend(g); let code = '', busy = false; const err = s => $B('err').textContent = s, dots = () => [...$B('dots').children].forEach((x, i) => x.classList.toggle('on', i < code.length));
    async function go() { busy = true; err('Opening'); try { const r = await fetch('k.php?a=code', { method: 'POST', body: new URLSearchParams({ code }), cache: 'no-store' }); if (r.ok) { const k = await r.json(); removeEventListener('keydown', key); g.remove(); done(k); return; } err(r.status === 403 ? 'That code doesn\u2019t work.' : r.status === 429 ? 'Too many wrong tries. It opens again tomorrow.' : 'The code couldn\u2019t be checked. Try again.'); } catch { err('It didn\u2019t load. Check your connection and try again.'); } code = ''; dots(); busy = false; }
    const digit = x => { if (busy) return; err(''); if (x === 'del') code = code.slice(0, -1); else if (code.length < 4) code += x; dots(); if (code.length === 4) go(); }, key = e => { if (/^[0-9]$/.test(e.key)) digit(e.key); else if (e.key === 'Backspace') digit('del'); };
    $B('pad').onclick = e => { const b = e.target.closest('button'); if (b) digit(b.dataset.d); }; addEventListener('keydown', key); }); }
})();
