// Mood for both views: darkness, coloured light on the walls and floor, bystanders at the edges, and the hall outside.
// Blue belongs to the car, red to tension, warm white to whatever deserves attention. Nothing pulses faster than twice a second.
const Mood = (() => {
  const q = Math.SQRT1_2, w = (u, v, y = 0) => new THREE.Vector3(4.85 - q * u + q * v, y, -4.85 - q * u - q * v);
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = x => { x = clamp(x); return x * x * (3 - 2 * x); }, bell = (x, s) => Math.exp(-(x / s) * (x / s));
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  // Eight uplights at the foot of the walls: N NE E SE S door W NW
  const UP = [[4, -7.92], [7.62, -7.62], [7.92, -4], [7.62, -.38], [4.4, -.08], [.95, -.95], [.08, -4.4], [.38, -7.62]], UAZ = UP.map(([x, z]) => Math.atan2(x - 4, -(z + 4))), UV = UP.map(([x, z]) => q * (x - 4.85) - q * (z + 4.85));
  const B = w(.4, -1.5, 1.6);
  const U = { uUp: { value: UP.map(() => new THREE.Vector3()) }, uUpP: { value: UP.map(p => new THREE.Vector2(...p)) }, uSwP: { value: new THREE.Vector2(B.x, B.z) }, uSwD: { value: new THREE.Vector2(0, 1) }, uSwC: { value: new THREE.Vector3() }, uSwR: { value: new THREE.Vector3() }, uDoor: { value: 0 } };
  const GLSL = `
  uniform vec3 uUp[8]; uniform vec2 uUpP[8]; uniform vec2 uSwP,uSwD; uniform vec3 uSwC,uSwR; uniform float uDoor;
  vec3 wash(vec3 p){ vec3 o=vec3(0.); float s=.42+.36*p.y, k=1./(s*s), up=exp(-p.y*.62);
    for(int i=0;i<8;i++){ vec2 d=p.xz-uUpP[i]; float e=dot(d,d)*k; if(e<5.) o+=uUp[i]*exp(-e)*up; }
    vec2 r=p.xz-uSwP; float l=length(r), c=dot(r/max(l,.01),uSwD), y=(p.y-1.75)/1.15, h=(exp(-y*y)+.12*step(p.y,.05))/(1.+.04*l*l);
    float f=max(c,0.), b=max(-c,0.); f*=f; b*=b; float f4=f*f, b4=b*b; o+=uSwC*(pow(f4,9.)+.05*f4)*h+uSwR*(pow(b4,9.)+.05*b4)*h;
    if(uDoor>.001&&p.y<.05){ vec2 a=p.xz-vec2(4.85,-4.85); float u=-.70710678*(a.x+a.y), e=.70710678*(a.x-a.y)+5.8, m=.95*uDoor+max(e,0.)*.2; o+=vec3(.62,.74,.92)*.85*uDoor*smoothstep(m+.3,m-.12,abs(u))*exp(-max(e,0.)*.4)*step(-.3,e); }
    return o; }`;
  // Adds the coloured light to a material, on top of the real lamps.
  const VS = s => s.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;');
  function floorMat(m) { m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = VS(s.vertexShader); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;' + GLSL).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=wash(vWP)*.55;'); }; m.customProgramCacheKey = () => 'pod-floor'; return m; }
  // The outside of the pod is lit by the hall, brightest around the doors.
  function outMat(m) { const fr = /graphite/.test(m.name); m.onBeforeCompile = s => { s.vertexShader = VS(s.vertexShader); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float d=length(vWP.xz-vec2(.75,-.75)); ' + (fr ? 'if(.70710678*(vWP.x-vWP.z-9.7)<-5.86) ' : '') + 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.86,.94,1.)*(.10+.62*exp(-d*.42))*(.45+.55*smoothstep(0.,2.6,vWP.y)); }'); }; m.customProgramCacheKey = () => 'pod-out' + fr; return m; }

  // ---- bystanders: backlit figures, projected flat on the walls at the edges of the scene
  const PW = 1.9, PH = 2.4, men = []; let tex = [];
  const POSE = [ // [left elbow, left hand, right elbow, right hand], hood, phone
    { a: [[-.17, -.6], [-.15, -.43], [.17, -.6], [.15, -.43]], hood: 1 }, { a: [[-.17, -.62], [.05, -.63], [.17, -.62], [-.05, -.6]] },
    { a: [[-.17, -.6], [-.14, -.44], [.19, -.68], [.15, -.86]], ph: [.15, -.89] }, { a: [[-.19, -.66], [-.11, -.83], [.19, -.66], [.11, -.83]], ph: [0, -.85] },
    { a: [[-.17, -.6], [-.15, -.43], [.24, -.74], [.4, -.79]] }, { a: [[-.27, -.68], [-.36, -.84], [.27, -.68], [.35, -.86]], hood: 1 }];
  function body(g, o, c) { g.fillStyle = g.strokeStyle = c; g.lineCap = g.lineJoin = 'round'; if (o.hood) { g.beginPath(); g.moveTo(-.095, -.83); g.quadraticCurveTo(-.1, -1.02, 0, -1.025); g.quadraticCurveTo(.1, -1.02, .095, -.83); g.fill(); } else { g.beginPath(); g.ellipse(0, -.925, .06, .077, 0, 0, 7); g.fill(); }
    g.beginPath(); g.moveTo(-.035, -.88); g.lineTo(.035, -.88); g.bezierCurveTo(.06, -.84, .13, -.84, .135, -.75); g.lineTo(.1, -.46); g.lineTo(-.1, -.46); g.lineTo(-.135, -.75); g.bezierCurveTo(-.13, -.84, -.06, -.84, -.035, -.88); g.fill();
    g.lineWidth = .088; g.beginPath(); g.moveTo(-.055, -.48); g.lineTo(-.08, -.03); g.moveTo(.055, -.48); g.lineTo(.085, -.03); g.stroke(); const a = o.a; g.lineWidth = .05; g.beginPath(); g.moveTo(-.115, -.78); g.lineTo(...a[0]); g.lineTo(...a[1]); g.moveTo(.115, -.78); g.lineTo(...a[2]); g.lineTo(...a[3]); g.stroke(); }
  function paint(o) { const c = document.createElement('canvas'); c.width = 380; c.height = 480; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 380, 480);
    g.save(); g.translate(190, 262); g.scale(1, 1.25); const k = g.createRadialGradient(0, 0, 10, 0, 0, 175); k.addColorStop(0, '#8f8f8f'); k.addColorStop(.45, '#4c4c4c'); k.addColorStop(.8, '#131313'); k.addColorStop(1, '#000'); g.fillStyle = k; g.fillRect(-190, -210, 380, 385); g.restore();
    const man = (dx, col) => { g.save(); g.translate(190 + dx, 470); g.scale(372, 372); body(g, o, col); g.restore(); }; man(-4, '#f4f4f4'); man(3, '#6b6b6b'); man(0, '#070707');
    if (o.ph) { const x = 190 + o.ph[0] * 372, y = 470 + o.ph[1] * 372, l = g.createRadialGradient(x, y, 0, x, y, 46); l.addColorStop(0, 'rgba(255,255,255,.75)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(x - 46, y - 46, 92, 92); g.fillStyle = '#fff'; g.fillRect(x - 6, y - 11, 12, 22); }
    g.globalCompositeOperation = 'multiply'; const e = g.createLinearGradient(0, 0, 380, 0); e.addColorStop(0, '#000'); e.addColorStop(.16, '#fff'); e.addColorStop(.84, '#fff'); e.addColorStop(1, '#000'); g.fillStyle = e; g.fillRect(0, 0, 380, 480);
    const x = new THREE.CanvasTexture(c); x.encoding = THREE.sRGBEncoding; return x; }
  // Where a direction from the middle of the pod meets a straight piece of wall. Keeps clear of the corners and the doors.
  function spot(az) { const dx = Math.sin(az), dz = -Math.cos(az), k = 1 / Math.max(Math.abs(dx), Math.abs(dz)); let x = dx * k * 3.94, z = dz * k * 3.94; const NS = Math.abs(dz) > Math.abs(dx), lim = v => clamp(v, -2.35, 2.35); if (NS) { x = lim(x); if (z > 0) x = Math.max(x, -1.1); } else { z = lim(z); if (x < 0) z = Math.min(z, 1.1); }
    return { x: 4 + x, z: -4 + z, ry: NS ? (z > 0 ? Math.PI : 0) : (x > 0 ? -Math.PI / 2 : Math.PI / 2), ax: NS ? 1 : 0, az: Math.atan2(x, -z) }; }
  const plans = new Map();
  const MANY = { door: 1, window: 1, crowd: 2 }, RED = { door: .4, window: .7, crowd: 1 };
  const level = (e, k, d) => e.p[k] === undefined ? d[e.p.look] || 0 : +e.p[k];
  // Who shows up when. Worked out from the event itself, so every device and every replay shows the same.
  function plan(e, F) { const n = level(e, 'by', MANY), key = [e.name, Math.round(e.dur), n, e.p.look, F.toFixed(2)].join(); let l = plans.get(key); if (l) return l; l = []; let h = 7; for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0; const rnd = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 4294967296; };
    if (n) for (let t = 5, i = 0; t < e.dur - 8; t += (n > 1 ? 3.4 : 5.6) + rnd() * 2.6, i++) { const s = i % 2 ? 1 : -1, back = i % 4 === 2, a = F + s * (back ? 2.55 + rnd() * .5 : 1.15 + rnd() * .75), p = spot(a), bad = rnd() < (n > 1 ? .5 : .3) || back && rnd() < .5; l.push({ t0: t, life: 5 + rnd() * 3.5, ...p, pose: bad ? [0, 5, 4][Math.floor(rnd() * 3)] : [1, 2, 3, 2][Math.floor(rnd() * 4)], flip: rnd() < .5 ? -1 : 1, bad, slide: s * (.7 + rnd() * .5), size: .93 + rnd() * .12 }); }
    if (plans.size > 60) plans.clear(); plans.set(key, l); return l; }

  // ---- lamps' beams in the haze
  const beams = {}; function beam(id, u, v, tu, tv, a) { const H = 4.6, m = new THREE.Mesh(new THREE.ConeGeometry(Math.tan(a) * H * .82, H, 36, 1, true).translate(0, -H / 2, 0), new THREE.ShaderMaterial({ uniforms: { k: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 n,e,p; void main(){ vec4 v=modelViewMatrix*vec4(position,1.); n=normalMatrix*normal; e=-v.xyz; p=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*v; }', fragmentShader: 'varying vec3 n,e,p; uniform float k; void main(){ float f=abs(dot(normalize(n),normalize(e))); float a=k*f*f*smoothstep(0.,1.2,p.y)*(1.-smoothstep(2.85,3.,p.y))*(.35+.65*p.y/3.)*smoothstep(.2,1.4,length(e)); gl_FragColor=vec4(vec3(1.,.86,.62)*a,1.); }' }));
    m.position.copy(w(u, v, H)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), w(tu, tv).sub(m.position).normalize()); m.visible = false; m.renderOrder = 3; beams[id] = m; return m; }

  // ---- the hall outside
  // Everything out there comes from HALL in the private data: columns and walls as footprints, two neighbouring pods, lamps.
  // It never moves, so its light is worked out once and painted on: a handful of draw calls for the whole place.
  const hall = new THREE.Group(), solid = new THREE.Group(), PL = typeof HALL === 'undefined' ? { ceil: 3.95, pods: [], ovals: [], solids: [], lamps: [[-1, 1, 0]] } : HALL, foot = [];
  const lin = c => new THREE.Color(c).convertSRGBToLinear();
  function outside(scene) { const Z = 1024, D = 52, H = PL.ceil, m = Z / D, c = document.createElement('canvas'); c.width = c.height = Z; const g = c.getContext('2d'), P = p => [(p.x - 4) / D * Z + Z / 2, (p.z + 4) / D * Z + Z / 2]; g.fillStyle = '#0f1b23'; g.fillRect(0, 0, Z, Z);
    g.globalCompositeOperation = 'lighter'; PL.lamps.forEach(([X, z], i) => { const [x, y] = P({ x: X, z }), r = (i ? 4.4 : 5.2) * m, k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, i ? 'rgba(112,128,132,.6)' : 'rgba(170,190,196,.85)'); k.addColorStop(.45, i ? 'rgba(62,75,80,.38)' : 'rgba(92,110,118,.48)'); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(x - r, y - r, 2 * r, 2 * r); });
    // outlines first: what stands where, and a soft shadow at its foot
    const pod = ({ x, z, door }) => { const f = door, o = [], a = (cx, cz, t0) => { for (let i = 0; i <= 6; i++) { const t = t0 + i / 6 * Math.PI / 2; o.push([cx - .7 * Math.cos(t), cz - .7 * Math.sin(t)]); } }; o.push([-4, 2.5]); a(-3.3, -3.3, 0); a(3.3, -3.3, Math.PI / 2); a(3.3, 3.3, Math.PI); o.push([-2.5, 4]); return o.map(([X, Y]) => [x - f * X, z + Y]); };
    const pods = PL.pods.map(pod), oval = ([x, z, w, d]) => { const o = [], r = Math.min(w, d) / 2, l = Math.max(w, d) / 2 - r, h = w > d; for (let i = 0; i < 20; i++) { const t = (i + .5) / 20 * Math.PI * 2, s = Math.cos(t) > 0 ? 1 : -1, a = s * l + r * Math.cos(t), b = r * Math.sin(t); o.push(h ? [x + a, z + b] : [x + b, z + a]); } return o; };
    const shapes = [...PL.solids.map(o => [o, H, 0]), ...PL.ovals.map(o => [oval(o), H, 0]), ...pods.map(o => [o, 3, 1])]; foot.push(...shapes.map(x => x[0]));
    g.globalCompositeOperation = 'source-over'; g.filter = 'blur(5px)'; g.fillStyle = 'rgba(2,5,8,.8)'; for (const [o] of shapes) { g.beginPath(); o.forEach(([x, z], i) => i ? g.lineTo(...P({ x, z })) : g.moveTo(...P({ x, z }))); g.fill(); } g.filter = 'none';
    g.strokeStyle = 'rgba(236,244,247,.8)'; g.lineWidth = 3.4; for (let v = -10.6; v < -6.6; v += .8) { g.beginPath(); g.moveTo(...P(w(-.75, v - .3))); g.lineTo(...P(w(0, v))); g.lineTo(...P(w(.75, v - .3))); g.stroke(); }
    const x = new THREE.CanvasTexture(c); x.encoding = THREE.sRGBEncoding; x.anisotropy = 4; const f = new THREE.Mesh(new THREE.PlaneGeometry(D, D), new THREE.MeshBasicMaterial({ map: x, toneMapped: false })); f.rotation.x = -Math.PI / 2; f.position.set(4, -.03, -4); scene.add(f); outside.floor = f;
    // walls of all those shapes, cut into pieces small enough to carry the light of the lamps
    const pos = [], col = [], CC = lin('#a3abab'), CP = new THREE.Color(.42, .45, .49), lum = (x, y, z, nx, nz) => { let e = .05; PL.lamps.forEach(([X, Z2], i) => { const dx = X - x, dy = H - .05 - y, dz = Z2 - z, d2 = dx * dx + dy * dy * .5 + dz * dz + .5, n = Math.max(0, (dx * nx + dz * nz) / Math.sqrt(d2)); e += (i ? 2.6 : 3.4) * (n * .85 + .06) / (1 + d2 * .55); }); return e * (.55 + .45 * clamp(y / .5)); };
    const quad = (a, b, y0, y1, n, C, mul = 1) => { const v = [[a, y0], [b, y0], [b, y1], [a, y0], [b, y1], [a, y1]]; for (const [p, y] of v) { pos.push(p[0], y, p[1]); const l = Math.min(1.1, lum(p[0], y, p[1], n[0], n[1]) * mul); col.push(C.r * l, C.g * l, C.b * l); } };
    const wall = (a, b, h, C, mul) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .01) return; const n = Math.ceil(L / .7), nn = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L], r = h > 1 ? 5 : 1; for (let i = 0; i < n; i++) for (let k = 0; k < r; k++) { const p = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; quad(p(i / n), p((i + 1) / n), h * k / r, h * (k + 1) / r, nn, C, mul); } };
    for (const [o, h, p] of shapes) { let A = 0; o.forEach((q, i) => { const r = o[(i + 1) % o.length]; A += q[0] * r[1] - r[0] * q[1]; }); const s = A > 0 ? o : [...o].reverse(); s.forEach((q, i) => wall(q, s[(i + 1) % s.length], h, p ? CP : CC)); const top = THREE.ShapeUtils.triangulateShape(s.map(q => new THREE.Vector2(q[0], q[1])), []); for (const t of top) for (const i of t) { pos.push(s[i][0], h, s[i][1]); const l = p ? .10 : .14; col.push(CC.r * l, CC.g * l, CC.b * l); } }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); solid.add(new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false })));
    const boxes = [], lit = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), bar = (a, b, d, p, ry, k) => { const e = new THREE.BoxGeometry(a, b, d).toNonIndexed().rotateY(ry).translate(p.x, p.y, p.z), n = e.attributes.position.count, C = lin('#eaf6ff').multiplyScalar(k), v = new Float32Array(n * 3); for (let i = 0; i < n; i++) C.toArray(v, i * 3); return [e.attributes.position.array, v]; };
    const join = l => { const e = new THREE.BufferGeometry(), cat = i => { const o = new Float32Array(l.reduce((s, x) => s + x[i].length, 0)); let k = 0; for (const x of l) { o.set(x[i], k); k += x[i].length; } return o; }; e.setAttribute('position', new THREE.BufferAttribute(cat(0), 3)); e.setAttribute('color', new THREE.BufferAttribute(cat(1), 3)); return new THREE.Mesh(e, lit); };
    // a light line around the doors: ours, and dimmer around the doors of the neighbours
    scene.add(outside.line = join([bar(.035, 2.36, .035, w(1.13, -5.99, 1.18), -Math.PI / 4, 1), bar(.035, 2.36, .035, w(-1.13, -5.99, 1.18), -Math.PI / 4, 1), bar(2.3, .035, .035, w(0, -5.99, 2.38), -Math.PI / 4, 1)]));
    for (const { x, z, door } of PL.pods) { const at = (u, y, o = .05) => ({ x: x + door * (3.25 + q * o + q * u), y, z: z + 3.25 + q * o - q * u }), r = door * Math.PI / 4, dark = (a, b, d, p) => { const o = bar(a, b, d, p, r, 1); for (let i = 0; i < o[1].length; i += 3) { o[1][i] = .012; o[1][i + 1] = .016; o[1][i + 2] = .02; } return o; }; boxes.push(dark(2.2, 2.4, .04, at(0, 1.2, .0)), bar(.03, 2.36, .03, at(1.13, 1.18), r, .5), bar(.03, 2.36, .03, at(-1.13, 1.18), r, .5), bar(2.29, .03, .03, at(0, 2.38), r, .5), bar(.012, 2.3, .012, at(0, 1.16, .03), r, .12)); }
    solid.add(join(boxes)); hall.add(join(PL.lamps.map(([X, z, r]) => bar(1.7, .05, .16, { x: X, y: H - .04, z }, r ? Math.PI / 2 : 0, 1))));
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(D, D), new THREE.MeshBasicMaterial({ color: lin('#0c161c'), toneMapped: false })); slab.rotation.x = Math.PI / 2; slab.position.set(4, H, -4); hall.add(slab);
    const rg = new THREE.CylinderGeometry(25.5, 25.5, H + .1, 40, 1, true), ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: lin('#0d181f'), side: THREE.BackSide, toneMapped: false })); ring.position.set(4, H / 2, -4); hall.add(ring); hall.visible = solid.visible = false; scene.add(hall, solid); }
  // Is there room to stand here, outside?
  function free(x, z) { if (Math.hypot(x - 4, z + 4) > 17) return false; for (const o of foot) { let a = false, near = 9; o.forEach(([x1, z1], i) => { const [x2, z2] = o[(i + 1) % o.length]; if (z1 > z !== z2 > z && x < (x2 - x1) * (z - z1) / (z2 - z1) + x1) a = !a; const l = (x2 - x1) ** 2 + (z2 - z1) ** 2 || 1, t = clamp(((x - x1) * (x2 - x1) + (z - z1) * (z2 - z1)) / l); near = Math.min(near, Math.hypot(x - x1 - (x2 - x1) * t, z - z1 - (z2 - z1) * t)); }); if (a || near < .3) return false; } return true; }

  let scn; function init(scene, SPOTS) { scn = scene; outside(scene); tex = POSE.map(paint); for (const id in SPOTS) scene.add(beam(id, ...SPOTS[id]));
    for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshBasicMaterial({ map: tex[0], transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); m.visible = false; m.renderOrder = 2; scene.add(m); men.push(m); } }

  // ---- own pictures, one per wall. Shown exactly as painted: black is no light, no tone mapping.
  // Walls in the order you see them turning clockwise inside, each from its left edge to its right edge. Same order as the templates.
  const arc = (cx, cz, t0) => [...Array(13)].map((_, i) => { const t = t0 + i / 12 * Math.PI / 2; return [cx + .69 * Math.sin(t), cz - .69 * Math.cos(t)]; });
  const PATH = { W: [[.012, -1.5], [.012, -7.3]], NW: arc(.7, -7.3, -Math.PI / 2), N: [[.7, -7.988], [7.3, -7.988]], NE: arc(7.3, -7.3, 0), E: [[7.988, -7.3], [7.988, -.7]], SE: arc(7.3, -.7, Math.PI / 2), S: [[7.3, -.012], [1.5, -.012]], D: [[1.58, -.08], [.08, -1.58]] };
  const LEN = { W: 5.8, NW: 1.1, N: 6.6, NE: 1.1, E: 6.6, SE: 1.1, S: 5.8, D: 2.12 }, pics = {}, texs = new Map();
  function strip(p) { const v = [], uv = [], ix = []; p.forEach(([x, z], i) => { const u = i / (p.length - 1); v.push(x, .005, z, x, 2.995, z); uv.push(u, 0, u, 1); if (i) { const a = i * 2; ix.push(a - 2, a, a - 1, a, a + 1, a - 1); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g; }
  function picture(id) { let t = texs.get(id); if (t) return t; t = { tex: null }; texs.set(id, t); Remote.video(id, 'image/jpeg').then(u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; })).then(i => { const x = new THREE.Texture(i); x.encoding = THREE.sRGBEncoding; x.anisotropy = 4; x.needsUpdate = true; t.tex = x; Stage.touch(); }).catch(() => setTimeout(() => texs.delete(id), 5000)); return t; }
  function show(E, t, amt, door, ghost) { const on = {}; for (const e of E) if (e.tr === 'projection' && e.p.look === 'image' && e.p.img) { const a = amt(e, t); for (const id of e.p.walls || []) { const k = e.p.img[id]; if (!k) continue; const x = picture(k); /* load early */ if (a > 0 && x.tex && (!on[id] || on[id][1] < a)) on[id] = [x.tex, a]; } }
    for (const id in PATH) { const o = on[id]; let m = pics[id]; if (!o) { if (m) m.visible = false; continue; } if (!m) { m = pics[id] = new THREE.Mesh(strip(PATH[id]), new THREE.MeshBasicMaterial({ map: o[0], transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); m.renderOrder = 1; scn.add(m); } if (m.material.map !== o[0]) m.material.map = o[0]; m.material.color.setScalar(o[1] * ghost(id) * (id === 'D' ? 1 - door : 1)); m.visible = true; } }

  // One moment of the show. o: events, t, door 0..1, L (light amounts), s (metres driven), amt, inside (eyes in the pod), view, lights, sit (someone in the car)
  const LAMP = { city: [1, .55, .24], warm: [1, .55, .16], red: [1, .12, .42], cold: [.35, .6, 1] };
  let ph = 0, was = 0;
  function step(o) { const { E, t, door, L, amt, lights } = o, up = U.uUp.value, now = performance.now() / 1000, dt = clamp(now - was, 0, .1); was = now; for (const v of up) v.set(0, 0, 0);
    const add = (i, r, g, b, k) => { up[i].x += r * k; up[i].y += g * k; up[i].z += b * k; };
    const f = (now * .9) % 1, beat = .42 + .58 * clamp(bell(f - .1, .07) + .6 * bell(f - .34, .09)), breath = .65 + .35 * Math.sin(now * .8);
    let drive = 0, scene = 0, red = 0, ra = 0, n = 0; const acc = lights.acc; acc.intensity = 0;
    for (const e of E) { if (e.tr !== 'projection') continue; const a = amt(e, t); if (a <= 0) continue; const k = e.p.look, W = e.p.walls || [];
      if (k === 'drive' || k === 'calm') { drive = Math.max(drive, a); const c = o.s / 20, i = Math.floor(c), vp = 5.2 - (c - i) * 11, side = i % 2 ? 1 : -1, slow = o.speed > 1.5 ? 0 : 1, on = a * slow * bell(vp, 3.6); // street lamps passing overhead, front to back. Off when played faster: they'd flicker
        for (const j of [3, 4, 5, 6, 7]) add(j, ...(LAMP[e.p.tone] || LAMP.city), .15 * a * slow * bell(UV[j] - vp, 1.5) * (j === 5 || (j < 5 ? -1 : 1) === side ? 1 : .35)); acc.color.setRGB(...(LAMP[e.p.tone] || LAMP.city)); acc.intensity = on * 1.15; acc.position.copy(w(side * 1.9, vp, 2.5)); continue; }
      if (Scenes.is(k)) { const o = Scenes.room(e, t); for (const [j, r, g, b, m] of o.wash) add(j, r, g, b, m * a); continue; }
      if (k === 'video' || k === 'image' && !+e.p.by && !+e.p.red) continue; let sx = 0, sz = 0; for (const id of W) { sx += Math.sin(o.AZ[id]); sz += Math.cos(o.AZ[id]); } const F = Math.atan2(sx, sz); scene = Math.max(scene, a);
      const T = level(e, 'red', RED), r = a * T * (.3 + .7 * ease((t - e.start) / (e.dur * .7))); red = Math.max(red, r); ra = F;
      for (let j = 0; j < 8; j++) { const d = Math.abs(wrap(UAZ[j] - F)); add(j, 1, .06, .035, .30 * r * beat * (k === 'crowd' ? (d < 1.7 ? .8 : .05) : bell(d - 1.35, .55))); add(j, .10, .22, .85, .028 * a * breath * bell(d - 2.7, .7)); }
      for (const m of plan(e, F)) { const x = t - e.start - m.t0; if (x < 0 || x > m.life || n >= men.length) continue; const i = ease(x / 1.3), z = ease((m.life - x) / .9), al = a * i * z, M = men[n++], off = m.slide * (1 - i * .85) + m.slide * (1 - z) * .5, grow = m.size * (1 + (m.bad ? .13 * ease(x / m.life) : 0));
        if (M.material.map !== tex[m.pose]) M.material.map = tex[m.pose]; const ax = Math.cos(m.ry), azz = -Math.sin(m.ry), out = Math.sign(wrap(m.az - F)) || 1; // slides in from the far side of the scene
        const nx = Math.cos(m.az), nz = Math.sin(m.az), dir = Math.sign(nx * ax + nz * azz) * out * Math.abs(off); M.position.set(m.x + ax * dir, PH / 2 * grow + .01, m.z + azz * dir); M.rotation.y = m.ry; M.scale.set(m.flip * grow, grow, 1); M.visible = true;
        const c = m.bad ? [1.25, .26, .16] : [.55, .78, 1.3]; M.material.color.setRGB(c[0] * al, c[1] * al, c[2] * al); let j = 0, best = 9; UAZ.forEach((u, y) => { const d = Math.abs(wrap(u - m.az)); if (d < best) { best = d; j = y; } }); m.bad ? add(j, 1, .06, .03, .10 * al * beat) : add(j, .2, .36, 1, .02 * al); } }
    for (let i = n; i < men.length; i++) men[i].visible = false;
    // the car's blue light sweeps around the pod, slower and softer once they're out; red answers from the other side as tension grows
    const sir = L.siren || 0, sw = Math.max(sir, scene * .5); ph += dt * (sir > .05 ? .8 : .42); const an = ph * Math.PI * 2, sx = Math.sin(an), sz = -Math.cos(an); U.uSwD.value.set(sx, sz); U.uSwC.value.set(.05, .20, 1).multiplyScalar(sw * .95); U.uSwR.value.set(1, .05, .03).multiplyScalar(red * .5);
    lights.siren.intensity = sw * 1.5; lights.siren.position.set(B.x + sx * 1.5, 2, B.z + sz * 1.5); const flash = sw * (.35 + .65 * Math.pow(.5 + .5 * Math.sin(an * 2), 3));
    if (red > .01) { const a = ra + (Math.floor(ph / 6) % 2 ? 1 : -1) * 1.25, sw2 = Math.abs(Math.sin(ph / 6 * Math.PI)); acc.color.setRGB(1, .09, .05); acc.intensity = red * 1.5 * beat * Math.min(1, sw2 * 3); acc.position.set(4 + Math.sin(a) * 3.5, .7, -4 - Math.cos(a) * 3.5); }
    // darkness: only what is lit on purpose
    U.uDoor.value = door; lights.all.intensity = (o.over ? .035 : .006) + (L.all || 0) * .9 + door * .03 + o.out * .26; lights.inn.intensity = (L.interior || 0) * 1.3 + drive * .07;
    if (door > .01 || o.out > .01) { lights.spill.color.setRGB(.82, .92, 1); lights.spill.intensity = Math.max(door, o.out * .8) * 1.7; lights.spill.position.copy(w(0, -7.3, 2.7)); }
    hall.visible = o.hall; solid.visible = o.hall || o.over; if (o.xr) outside.floor.visible = outside.line.visible = o.hall; return flash; }
  const light = (id, k) => { const b = beams[id]; if (!b) return; b.visible = k > .01; b.material.uniforms.k.value = k; };
  return { GLSL, U, LEN, PATH, strip, show, init, step, light, floorMat, outMat, MANY, RED, level, plan, free };
})();
