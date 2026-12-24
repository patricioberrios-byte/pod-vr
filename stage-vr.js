// Headset build: fewer lights, simpler materials, and the street is drawn once per frame into a panorama that the walls read.
// The 3D pod. Stage.update(model, t) draws the pod at second t; everything is a pure function of t, so scrubbing works both ways.
const Stage = (() => {
  // Lamps that are off, or too far away to reach a spot, aren't calculated there.
  // Every material has to work out the same place for the same point.
  THREE.ShaderChunk.uv_pars_vertex = 'invariant gl_Position;\n' + THREE.ShaderChunk.uv_pars_vertex;
  { const k = 'lights_fragment_begin', RE = 'RE_Direct( directLight, geometry, material, reflectedLight );', [head, ...parts] = THREE.ShaderChunk[k].split('#pragma unroll_loop_end'), guard = (p, t, f) => p.includes(f) && p.includes(RE) ? p.replace(f, `if( ${t}.color.r + ${t}.color.g + ${t}.color.b > 0. && dot( ${t}.position - geometry.position, ${t}.position - geometry.position ) < ${t}.distance * ${t}.distance ) { ` + f).replace(RE, RE + ' }') : p;
    THREE.ShaderChunk[k] = [head, ...parts].map(p => guard(guard(p, 'pointLight', 'getPointLightInfo( pointLight, geometry, directLight );'), 'spotLight', 'getSpotLightInfo( spotLight, geometry, directLight );')).join('#pragma unroll_loop_end'); }
  const S = {}; let R, scene, cam, orbit, root, ready = false, dirty = true, view = 'over', el;
  const surf = {}, people = [], lights = {}, leaves = {}, cars = {};
  const C = new THREE.Vector3(4.85, 0, -4.85), q = Math.SQRT1_2;
  const w = (u, v, y = 0) => new THREE.Vector3(C.x - q * u + q * v, y, C.z - q * u - q * v); // u = left of the car, v = ahead
  const V = THREE.Vector3, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };

  const GLSL = `
  uniform vec3 uTint,uShade; uniform float uDuo; vec3 grade(vec3 c){ if(uDuo<.5) return c; float l=dot(c,vec3(.3,.55,.15)); l=l*l*(1.9-.55*min(l,1.6))*1.5; return mix(c*uTint*l*1.6, uShade*(.25+.75*smoothstep(0.,.25,l))+uTint*l, .72); } uniform float uDrive,uGlow,uVid,uS,uCover,uVAz,uVHalf,uVAsp; uniform vec3 uEye,uVEye,uGlowC; uniform sampler2D uTex,uPano; uniform float uPH; varying vec3 vWP;
  vec3 projected(){ vec3 o=vec3(0.); float band=uCover>.5?smoothstep(.45,.7,vWP.y)*(1.-smoothstep(1.85,2.1,vWP.y)):smoothstep(0.,.06,vWP.y)*(1.-smoothstep(2.9,3.,vWP.y));
    if(uDrive>.001){ vec3 r=vWP-uEye; float az=atan(r.x,-r.z)-.78539816; az=mod(az+3.14159265,6.2831853)-3.14159265; vec2 uv=vec2(az/uPH*.5+.5,(r.y/length(r.xz)+.5)/1.25); vec3 c=texture2D(uPano,uv).rgb; o+=grade(c*c*2.)*uDrive*band*1.25; }
    if(uVid>.001){ vec3 r=vWP-uVEye; float az=atan(r.x,-r.z)-uVAz; az=mod(az+3.14159265,6.2831853)-3.14159265; float len=length(r.xz); vec2 uv=vec2(az/uVHalf*.5+.5,.5+(r.y/len)/(uVHalf*2.*uVAsp)); if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.) o+=pow(texture2D(uTex,uv).rgb,vec3(2.2))*uVid*band*1.05; }
    o+=uGlowC*uGlow*(.35+.65*exp(-vWP.y*.8)); return o; }`;

  const STREET = `precision highp float; uniform float uS,uPH; varying vec2 vUv;
  float h1(float n){return fract(sin(n*127.1)*43758.5453);} float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  vec3 street(vec3 d){ // night street seen from the driver's eye. d: x left, y up, z ahead
    vec3 col=mix(vec3(.05,.07,.14),vec3(.012,.018,.05),clamp(d.y*1.6,0.,1.)); col+=vec3(.16,.09,.05)*exp(-abs(d.y)*9.)*.6;
    float k=8.5/max(abs(d.x),1e-3), y=1.2+d.y*k, z=d.z*k+uS, side=sign(d.x), fog=exp(-k*.017);
    float bi=floor(z/6.2)+side*400.; float bx=fract(z/6.2); float bh=8.5+h1(bi)*4.5; float gable=bh+(h1(bi+7.)>.45?(1.-abs(bx-.5)*2.)*3.2:0.);
    if(y>0. && y<gable){ vec3 brick=mix(vec3(.15,.07,.05),vec3(.10,.10,.12),h1(bi+3.)); brick=mix(brick,vec3(.17,.15,.12),step(.8,h1(bi+5.)));
      vec2 g=vec2(bx*3.,y/2.9), f=fract(g), c=floor(g); float win=step(.24,f.x)*step(f.x,.76)*step(.26,f.y)*step(f.y,.84)*step(y,bh-.5);
      float bar=step(.03,abs(f.x-.5))*step(.02,abs(f.y-.6)); float lit=step(.62,h2(c+bi*3.1)); vec3 warm=mix(vec3(1.,.66,.30),vec3(.75,.85,1.),step(.86,h2(c+bi)));
      col=brick*(.55+.8*exp(-abs(y-3.5)*.25)); col=mix(col,mix(vec3(.02,.03,.05),warm*.95,lit)*bar,win);
      if(y<2.7){ float shop=step(.55,h1(bi+11.)); vec3 sc=mix(vec3(.9,.75,.5),vec3(.4,.75,.95),h1(bi+13.)); col=mix(col,sc*.75*step(.1,bx)*step(bx,.9)*step(.5,y)*step(.02,abs(bx-.5)),shop*.9);} col*=fog; col+=vec3(.05,.055,.09)*(1.-fog); }
    float gk=1.2/max(-d.y,1e-4), gx=d.x*gk, gz=d.z*gk; if(d.y<0. && abs(gx)<8.5){ float a=abs(gx-1.6), z2=gz+uS, f=exp(-gk*.028); vec3 rd=vec3(.055,.06,.07)*(1.+.25*h2(floor(vec2(gx*9.,z2*4.))));
      if(a>3.6){ rd=vec3(.10,.095,.10)*(1.+.3*step(.5,fract(z2*1.6+step(.5,fract(gx*1.6))*.5))); if(a<3.8) rd=vec3(.24); }
      float dash=step(a,.09)*step(fract(z2/6.),.5); rd=mix(rd,vec3(.85),dash); float lamp=exp(-pow(mod(z2,20.)-10.,2.)*.03)*exp(-abs(abs(gx-1.6)-4.)*.35); rd+=vec3(.42,.26,.11)*lamp;
      rd*=1.+3.2*exp(-gx*gx*.12)*exp(-gz*.07)*smoothstep(1.,5.,gz); col=rd*f+vec3(.05,.055,.09)*(1.-f); }
    vec3 nd=normalize(d); if(d.y>-.12) for(int i=0;i<7;i++){ float lz=20.*float(i)-mod(uS,20.)+10.; for(int j=0;j<2;j++){ vec3 lp=vec3(j==0?5.4:-2.2-0.,5.2-1.2,lz); float ang=dot(normalize(lp),nd); float l=length(lp); float r=.16/l; col+=vec3(1.,.72,.38)*(smoothstep(cos(r*1.6),cos(r*.6),ang)*1.6+.10*smoothstep(cos(r*9.),1.,ang)); } }
    return col; }
  void main(){ float a=(vUv.x*2.-1.)*uPH; vec3 d=normalize(vec3(-sin(a),vUv.y*1.25-.5,cos(a))); gl_FragColor=vec4(sqrt(clamp(street(d)*.5,0.,1.)),1.); }`;
  const eye = w(.38, .1, 1.18);
  const pano = { rt: new THREE.WebGLRenderTarget(2560, 640, { depthBuffer: false }), ph: { value: 2.05 }, s: 0, n: 0, ls: 0, was: '' }; pano.tex = { value: pano.rt.texture };
  const lam = (m, o = {}) => { const n = new THREE.MeshLambertMaterial({ color: m.color, map: m.map, transparent: m.transparent, opacity: m.opacity, side: m.side, depthWrite: m.depthWrite, ...o }); n.name = m.name; return n; };
  function projMat(src) {
    const m = lam(src); m.color.multiplyScalar(src.name === 'Pod_wall_inside' ? .3 : .6);
    m.userData.u = { uTint: { value: new THREE.Color(1, 1, 1) }, uShade: { value: new THREE.Color(0, 0, 0) }, uDuo: { value: 0 }, uDrive: { value: 0 }, uGlow: { value: 0 }, uVid: { value: 0 }, uS: { value: 0 }, uCover: { value: 0 }, uEye: { value: eye }, uVEye: { value: eye.clone() }, uVAz: { value: 0 }, uVHalf: { value: 1.13 }, uVAsp: { value: .5625 }, uGlowC: { value: new THREE.Color(.1, .1, .16) }, uTex: { value: blank }, uPano: pano.tex, uPH: pano.ph };
    m.onBeforeCompile = s => { Object.assign(s.uniforms, m.userData.u, Mood.U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL + Mood.GLSL).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=projected()+wash(vWP);'); };
    return m;
  }
  const dress = m => /outside|graphite/.test(m.name) ? Mood.outMat(m) : m.name === 'Pod_floor' ? Mood.floorMat(m) : m;
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;

  // Vignettes: canvas pictures on the straight walls, additive so black stays wall.
  const vig = {};
  function fig(g, x, base, h, c, sway, arms) {
    g.save(); g.translate(x, base); g.rotate(sway * .02); g.scale(h, h); g.fillStyle = c; g.strokeStyle = c; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.ellipse(0, -.925, .062, .078, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(-.035, -.87); g.lineTo(.035, -.87); g.bezierCurveTo(.06, -.83, .125, -.83, .13, -.75); g.lineTo(.095, -.48); g.lineTo(-.095, -.48); g.lineTo(-.13, -.75); g.bezierCurveTo(-.125, -.83, -.07, -.83, -.035, -.87); g.fill();
    g.lineWidth = .085; g.beginPath(); g.moveTo(-.06, -.5); g.lineTo(-.075, -.03); g.moveTo(.06, -.5); g.lineTo(.08, -.03); g.stroke();
    g.lineWidth = .048; g.beginPath(); g.moveTo(-.112, -.77); g.lineTo(-.16, -.6); g.lineTo(-.15 - arms * .1, -.45 - arms * .22); g.moveTo(.112, -.77); g.lineTo(.165, -.6); g.lineTo(.16 + arms * .12, -.44 - arms * .3); g.stroke(); g.restore();
  }
  function drawVig(g, look, main, t, cx) {
    const W = 1056, H = 480; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const floor = H - 8, glow = (x, y, r, c) => { const k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, c); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(0, 0, W, H); };
    const bricks = (x0, x1, a) => { g.globalAlpha = a; g.strokeStyle = '#5b3a2c'; g.lineWidth = 1.5; for (let y = 60, r = 0; y < H; y += 14, r++) for (let x = x0 + (r % 2) * 18; x < x1; x += 36) g.strokeRect(x, y, 34, 12); g.globalAlpha = 1; };
    if (look === 'door') {
      if (main) { const x = cx; glow(x, 300, 430, 'rgba(150,84,30,.55)'); bricks(x - 270, x + 270, .5); g.fillStyle = '#2a1a12'; g.fillRect(x - 108, 92, 216, H); const k = g.createLinearGradient(0, 100, 0, H); k.addColorStop(0, '#ffcf86'); k.addColorStop(1, '#b9672a'); g.fillStyle = k; g.fillRect(x - 88, 110, 176, H); g.fillStyle = '#7d4a22'; g.fillRect(x + 30, 110, 6, H); fig(g, x - 12, floor, 300, '#140c0a', Math.sin(t * .9), .5 + .5 * Math.sin(t * .7)); }
      else { const x = cx; glow(x, 190, 260, 'rgba(70,90,150,.5)'); bricks(x - 180, x + 180, .35); g.fillStyle = '#5f7fb8'; g.fillRect(x - 65, 110, 130, 150); g.fillStyle = '#10182a'; g.fillRect(x - 3, 110, 7, 150); g.fillRect(x - 65, 180, 130, 7); }
    } else if (look === 'window') {
      if (main) { const x = cx; glow(x, 240, 460, 'rgba(120,96,40,.5)'); bricks(x - 270, x + 270, .5); g.fillStyle = '#1b130d'; g.fillRect(x - 192, 84, 384, 262); g.fillStyle = '#ffd98f'; g.fillRect(x - 178, 98, 356, 234); g.save(); g.beginPath(); g.rect(x - 178, 98, 356, 234); g.clip(); fig(g, x - 70 + 8 * Math.sin(t * .6), 420, 300, '#1a110c', Math.sin(t * 1.1), .5 + .5 * Math.sin(t * 1.3)); fig(g, x + 78, 420, 270, '#20140d', Math.sin(t * .8 + 2), .2); fig(g, x + 10, 420, 165, '#170f0a', 0, 0); g.restore(); g.fillStyle = '#1b130d'; g.fillRect(x - 4, 98, 8, 234); g.fillRect(x - 178, 170, 356, 7); }
      else { glow(cx, 330, 260, 'rgba(60,80,130,.55)'); fig(g, cx, floor, 285, '#5d71a0', Math.sin(t * .5), .1); }
    } else if (look === 'crowd') {
      glow(W / 2, 420, 620, main ? 'rgba(170,60,44,.42)' : 'rgba(60,74,150,.42)');
      for (let r = 0; r < 2; r++) for (let i = 0; i < 10; i++) { const a = i * 3.7 + r * 9.1; fig(g, 40 + i * 108 + r * 50 + 6 * Math.sin(t * .8 + a), floor + r * 22, 250 + 34 * Math.sin(a * 5) + r * 46, r ? '#0a0708' : main ? '#5a2a22' : '#2b3566', Math.sin(t * 1.2 + a) * 1.5, clamp(Math.sin(t * .9 + a * 2) * 1.4)); }
      if (main) { g.fillStyle = '#dff0ff'; for (const x of [230, 620, 860]) { g.fillRect(x + 6 * Math.sin(t + x), 205 + 8 * Math.sin(t * 1.4 + x), 13, 22); } }
    }
    g.globalCompositeOperation = 'destination-in'; const e = g.createLinearGradient(0, 0, W, 0); e.addColorStop(0, 'rgba(0,0,0,0)'); e.addColorStop(.04, '#000'); e.addColorStop(.96, '#000'); e.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = e; g.fillRect(0, 0, W, H);
  }
  function addVig(id, x, z, ry) {
    const c = document.createElement('canvas'); c.width = 1056; c.height = 480; const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 3), new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    m.position.set(x, 1.5, z); m.rotation.y = ry; m.visible = false; scene.add(m); vig[id] = { m, g: c.getContext('2d'), tex, key: '' };
  }

  // People: low poly figures. Vest is painted on, sitting and walking bend the legs.
  const SEAT = [[.38, .12], [-.38, .12], [.38, -.78], [-.38, -.78]], NAMES = ['Dad', 'Mom', 'Kid_12', 'Kid_8'];
  const SPOT = { out: [[.4, -7.6], [-.5, -7.9], [.7, -8.5], [-.2, -8.7]], inside: [[.55, -4.1], [-.5, -4.2], [.75, -4.75], [-.35, -4.9]], left: [[2.05, -2.0], [2.35, -.75], [3.35, -1.35], [2.8, -1.45]], right: [[-2.35, -.75], [-2.05, -2.0], [-3.35, -1.35], [-2.8, -1.45]], back: [[.75, -3.45], [-.75, -3.45], [.3, -4.1], [-.4, -4.3]],
    front: [[1.6, 1.95], [-1.6, 1.95], [2.1, 1.05], [-2.1, 1.05]], street: [[2.75, -.35], [2.1, .35], [3.15, -1.35], [1.95, -.75]],
    doorR: [[-1.0, -4.15], [-.75, -3.5], [-1.55, -3.6], [-.35, -4.05]], doorL: [[.75, -3.5], [1.0, -4.15], [.35, -4.05], [1.55, -3.6]],
    rl: [[2.1, -2.2], [2.6, -2.45], [1.95, -2.95], [2.75, -1.6]], fl: [[2.7, -.2], [3.3, -.9], [2.1, .6], [3.6, -.35]], fr: [[-2.7, -.2], [-3.3, -.9], [-2.1, .6], [-3.6, -.35]], rr: [[-2.1, -2.2], [-2.6, -2.45], [-1.95, -2.95], [-2.75, -1.6]] };
  const FACE = { out: [0, -5], inside: [0, 0], left: [4.1, .5], right: [-4.1, .5], back: [0, -7], car: [0, 9], front: [0, 4.4], street: [3.75, .7], doorR: [-2.05, -4.81], doorL: [2.05, -4.81], rl: [3.45, -3.4], fl: [4.25, .2], fr: [-4.2, .3], rr: [-3.45, -3.4] };
  const side = pl => pl === 'left' ? 1 : pl === 'right' ? -1 : 0;
  function pose(p, sit, stride) {
    const a = p.base, b = p.geo.attributes.position, hip = p.h * .49, knee = p.h * .26;
    for (let i = 0; i < b.count; i++) { let x = a[i * 3], y = a[i * 3 + 1], z = a[i * 3 + 2];
      if (y < hip) { const d = hip - y; if (stride) { const s = (x < 0 ? 1 : -1) * stride; z += d * s * .55; } if (sit) { let ny, nz; if (y > knee) { ny = hip - d * .12; nz = z + d; } else { ny = hip - (hip - knee) * .12 - (knee - y); nz = z + hip - knee; } y += (ny - y) * sit; z += (nz - z) * sit; } }
      else if (stride && Math.abs(x) > p.h * .1 && y < p.h * .8) z += (p.h * .8 - y) * (x < 0 ? -1 : 1) * stride * .4;
      b.setXYZ(i, x, y, z); }
    b.needsUpdate = true; p.geo.computeVertexNormals();
  }
  // Shortest way from a to b without walking through the car.
  const CORNER = [[1.6, 2.85], [-1.6, 2.85], [-1.6, -2.95], [1.6, -2.95]];
  function free(a, b) { for (let i = 1; i < 24; i++) { const k = i / 24, u = a[0] + (b[0] - a[0]) * k, v = a[1] + (b[1] - a[1]) * k; if (Math.abs(u) < 1.22 && v > -2.72 && v < 2.6) return false; } return true; }
  function way(a, b) { if (free(a, b)) return [a, b]; const N = [a, b, ...CORNER], D = N.map(() => 1e9), from = [], done = []; D[0] = 0; for (;;) { let i = -1; N.forEach((_, k) => { if (!done[k] && D[k] < 1e9 && (i < 0 || D[k] < D[i])) i = k; }); if (i < 0) return [a, b]; if (i === 1) break; done[i] = 1; N.forEach((n, k) => { if (done[k] || !free(N[i], n)) return; const d = D[i] + Math.hypot(n[0] - N[i][0], n[1] - N[i][1]); if (d < D[k]) { D[k] = d; from[k] = i; } }); } const o = []; for (let k = 1; k !== undefined; k = from[k]) o.unshift(N[k]); return o; }
  // Turns the visitor events into walking legs per person. p.split sends each of the four somewhere else.
  function plan(evs) {
    for (let i = 0; i < people.length; i++) { const p = people[i]; p.legs = []; let pl = 'out', pos = SPOT.out[i]; const mySide = i % 2 ? -1 : 1, door = [mySide * 1.4, SEAT[i][1]];
      for (const e of evs) { const to = (e.p.split && SPOT[e.p.split[i]] && e.p.split[i]) || e.p.place; if (to === pl) continue; const last = p.legs[p.legs.length - 1], t0 = e.start + i * .9; let from = pos, inCar = pl === 'car';
        if (last && last.t1 > t0) { const c = at(p, t0); from = [c.u, c.v]; inCar = false; }
        const pts = [from], go = b => pts.push(...way(pts[pts.length - 1], b).slice(1)); if (inCar) pts.push(door); if (to === 'out' || pl === 'out') go([mySide * .35, -5.8]);
        if (to === 'car') { go(door); pts.push(SEAT[i]); } else go(SPOT[to][i]); let L = 0; const cum = [0]; for (let k = 1; k < pts.length; k++) { L += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); cum.push(L); }
        p.legs.push({ t0, t1: t0 + Math.max(.5, Math.min(L / 1.1, e.dur - i * .9)), pts, cum, L, from: inCar ? 'car' : pl, to }); pl = to; pos = pts[pts.length - 1]; } }
  }
  function at(p, t) {
    let l = null; for (const k of p.legs) if (k.t0 <= t) l = k; if (!l) { const s = SPOT.out[p.i]; return { u: s[0], v: s[1], place: 'out', sit: 0, move: 0, f: FACE.out }; }
    const s = clamp((t - l.t0) / (l.t1 - l.t0)) * l.L, moving = t < l.t1; let k = 1; while (k < l.cum.length - 1 && l.cum[k] < s) k++;
    const a = l.pts[k - 1], b = l.pts[k], f = clamp((s - l.cum[k - 1]) / Math.max(1e-6, l.cum[k] - l.cum[k - 1])); let sit = 0;
    if (l.to === 'car' && k === l.pts.length - 1) sit = f; if (l.from === 'car' && k === 1) sit = 1 - f;
    return { u: a[0] + (b[0] - a[0]) * f, v: a[1] + (b[1] - a[1]) * f, place: moving ? 'walk' : l.to, sit, move: moving ? s : 0, dir: [b[0] - a[0], b[1] - a[1]], f: FACE[l.to] };
  }

  const amt = (e, t, r = 1.5) => (e.start <= 0 ? 1 : clamp((t - e.start) / r)) * clamp((e.start + e.dur - t) / r);
  function dist(e, t) { const wt = e.p.wait || 0, x = Math.max(0, t - e.start - wt), v = e.p.look === 'calm' ? 7 : 15, a = 5, D = e.dur - wt - (e.p.hold || 0), b = e.p.stop ? 9 : 0; let s = x < a ? v * x * x / (2 * a) : v * (x - a / 2); if (b && x > D - b) { const y = Math.min(x - (D - b), b); s = v * (D - b - a / 2) + v * (y - y * y / (2 * b)); } return s; }

  const SPOTS = { path: [0, -4.1, 0, -4.1, .5], car: [0, -.2, 0, -.1, .62], left: [1.9, -1.2, 2.7, -1.3, .52], right: [-1.9, -1.2, -2.7, -1.3, .52], back: [0, -3.7, 0, -4, .55] };
  const AZ = { N: -.0001, NE: Math.PI / 4, E: Math.PI / 2, SE: Math.PI * .75, S: Math.PI, D: -Math.PI * .75, W: -Math.PI / 2, NW: -Math.PI / 4 };
  const TINT = { warm: [[1.35, .62, .12], [.05, .014, .004]], red: [[1.35, .1, .3], [.035, .006, .085]], cold: [[.28, .75, 1.05], [.004, .02, .04]] };
  const MAIN = ['N', 'E', 'W', 'S'], CX = { N: 285, E: 772, W: 700, S: 320 };
  function update(model, t, playing, speed) {
    S.model = model; S.t = t; S.playing = playing; S.speed = speed; dirty = true;
  }
  function apply() {
    const { model, t } = S; if (!model) return; const E = model.abs;
    if (S.planned !== model) { plan(E.filter(e => e.tr === 'visitors')); S.planned = model; }
    // people
    people.forEach((p, i) => { const s = at(p, t); p.s = s; const y = s.sit * -(p.h * .49 - .52) - 0; p.m.position.copy(w(s.u, s.v, s.sit ? y : 0)); const d = s.move ? s.dir : [s.f[0] - s.u, s.f[1] - s.v]; const ang = s.sit > .5 ? [0, 1] : d; const wx = -q * ang[0] + q * ang[1], wz = -q * ang[0] - q * ang[1]; p.m.rotation.set(0, Math.atan2(wx, wz), 0);
      const st = s.move && !s.sit ? Math.sin(s.move * 4.6) : 0, key = s.sit.toFixed(2) + st.toFixed(2); if (p.key !== key) { p.key = key; pose(p, s.sit, st); } p.sh.visible = !s.sit; p.sh.position.set(p.m.position.x, .012, p.m.position.z); p.m.visible = !(view === 'car' && i === 0 && s.sit > .5) && !(view === 'rear' && i === 2) && !(view === 'team' && i === 0); });
    // doors
    let k = 0; for (const e of E) if (e.tr === 'doors') k = Math.max(k, ease((t - e.start) / 2.5 + .001) * ease((e.start + e.dur - t) / 2.5)); S.door = k;
    if (leaves.W) { leaves.W.rotation.set(0, -Math.PI / 4 - k * Math.PI / 2, 0); leaves.S.rotation.set(0, -Math.PI / 4 + k * Math.PI / 2, 0); }
    // projection
    S.dist = 0;
    for (const id in surf) { const u = surf[id].u; u.uDrive.value = u.uGlow.value = u.uVid.value = 0; } for (const id in vig) vig[id].on = 0; pano.on = pano.wide = false; let spill = 0, spillAz = .785, spillC = [.5, .55, .8], vid = null, rk = 0, rm = null;
    for (const e of E) { if (e.tr !== 'projection') continue; const a = amt(e, t); if (a <= 0) continue; const look = e.p.look, W = e.p.walls || [], cover = e.p.cover === 'strip' ? 1 : 0; let sx = 0, sz = 0; for (const id of W) { sx += Math.sin(AZ[id]); sz += Math.cos(AZ[id]); } const az = Math.atan2(sx, sz); if (W.length) { spill = Math.max(spill, a); spillAz = az; }
      const mainW = MAIN.find(id => W.includes(id));
      for (const id of W) { const u = surf[id] && surf[id].u; if (!u) continue; u.uCover.value = cover;
        if (look === 'drive' || look === 'calm') { const tn = TINT[e.p.tone]; u.uDuo.value = tn ? 1 : 0; if (tn) { u.uTint.value.setRGB(...tn[0]); u.uShade.value.setRGB(...tn[1]); } S.dist = dist(e, t); u.uDrive.value = Math.max(u.uDrive.value, a); pano.s = dist(e, t); pano.on = true; pano.moving = S.playing; if (!FRONT.includes(id)) pano.wide = true; }
        else if (look === 'image' || Scenes.is(look)) { }
        else if (look === 'video') { const v = Stage.video && Stage.video(e, t); if (v && v.tex) { u.uTex.value = v.tex; u.uVid.value = a; u.uVAz.value = az; u.uVAsp.value = v.asp; u.uVHalf.value = clamp(.42 + W.length * .24, .5, 2.8); const inCar = people[0] && people[0].s.sit > .5; u.uVEye.value.copy(inCar ? eye : new THREE.Vector3(4, 1.5, -4)); vid = v; } else u.uGlow.value = a * .5; }
        else { u.uGlow.value = Math.max(u.uGlow.value, a * (id === 'D' ? .16 : .02)); u.uGlowC.value.setRGB(...(look === 'crowd' ? [.20, .07, .06] : look === 'door' ? [.11, .075, .05] : [.10, .08, .05])); if (vig[id]) { vig[id].on = a; vig[id].look = look; vig[id].main = id === mainW; vig[id].cover = cover; vig[id].tt = t - e.start; } } }
      if (Scenes.is(look)) { const o = Scenes.room(e, t); if (o.k * a > rk) { rk = o.k * a; rm = o; } } else spillC = look === 'crowd' ? [1, .4, .3] : look === 'door' || look === 'window' ? [1, .72, .42] : [.55, .62, .9]; }
    let drew = false; for (const id in vig) { const v = vig[id]; v.m.visible = v.on > 0; if (!v.on) v.key = ''; if (v.on > 0) { v.m.material.opacity = v.on * v.m.userData.ghost; const key = v.look + v.main + Math.round(v.tt * (S.speed > 3 ? 1 : 6)); if (key !== v.key && (!drew || !v.key)) { drew = true; v.key = key; drawVig(v.g, v.look, v.main, v.tt, CX[id]); if (v.cover) { v.g.globalCompositeOperation = 'source-over'; v.g.clearRect(0, 0, 1056, 160); v.g.clearRect(0, 400, 1056, 80); } v.tex.needsUpdate = true; } } }
    lights.spill.intensity = spill * (S.dist ? .5 : .16); lights.spill.color.setRGB(...spillC); lights.spill.position.set(4 + Math.sin(spillAz) * 1.7, 2.3, -4 - Math.cos(spillAz) * 1.7);
    if (rm) { lights.spill.intensity = Math.max(lights.spill.intensity * .3, rk * 1.5); lights.spill.color.setRGB(...rm.c); lights.spill.position.set(4 + Math.sin(rm.az) * 1.9, 2.1, -4 - Math.cos(rm.az) * 1.9); }
    // light
    const L = {}; for (const e of E) if (e.tr === 'light') L[e.p.look] = Math.max(L[e.p.look] || 0, amt(e, t, 2));
    const want = { path: (L.path || 0) * 4, car: ((L.car || 0) + (L.path || 0) * .55) * 4, left: (L.left || 0) * 2.8, right: (L.right || 0) * 2.8, back: (L.back || 0) * 2.8 };
    const top = Object.keys(want).filter(n => want[n] > 0).sort((a, b) => want[b] - want[a]).slice(0, 2);
    for (const l of lights.pool) if (!top.includes(l.userData.n)) { l.userData.n = null; l.intensity = 0; }
    for (const n of top) { let l = lights.pool.find(x => x.userData.n === n); if (!l) { l = lights.pool.find(x => !x.userData.n); l.userData.n = n; const [u, v, tu, tv, a] = SPOTS[n]; l.position.copy(w(u, v, 4.6)); l.target.position.copy(w(tu, tv)); l.target.updateMatrixWorld(); l.angle = a; } l.intensity = want[n]; }
    Mood.light('path', (L.path || 0) * .16); Mood.light('car', Math.max(L.car || 0, (L.path || 0) * .5) * .16); for (const n of ['left', 'right', 'back']) Mood.light(n, (L[n] || 0) * .13);
    const gh = id => vig[id] ? vig[id].m.userData.ghost : R.xr.isPresenting ? 1 : surf[id] && surf[id].mats[0].opacity < 1 ? .3 : 1; Mood.show(E, t, amt, k, gh); Scenes.show(E, t, amt, k, gh, { R, playing: S.playing, hz: S.speed > 3 ? 3 : 15, max: R.xr.isPresenting ? 1 : 3, dist, thread: true });
    const on = Mood.step({ E, t, door: k, L, amt, lights, AZ, s: S.dist || 0, xr: R.xr.isPresenting, over: !R.xr.isPresenting && (view === 'over' || view === 'top'), speed: S.speed, out: people.reduce((a, p) => a + clamp((-4.8 - p.s.v) / 1.8), 0) / Math.max(1, people.length), hall: R.xr.isPresenting ? k > .01 || S.headOut : view === 'team' && (k > .01 || people[0]?.s.v < -5.6) }); for (const m of cars.beacon || []) { m.emissive.setRGB(.05, .2, 1); m.emissiveIntensity = on * 3.5; }
    return vid;
  }
  const REAR = w(.36, -.80, 1.16);
  const look = { yaw: 0, pitch: 0 };
  function camera() {
    const asp = cam.aspect;
    if (view === 'over' || view === 'top') { orbit.enabled = true; orbit.update(); if (cam.fov !== 34) { cam.fov = 34; cam.updateProjectionMatrix(); } }
    else { orbit.enabled = false; const f = asp < 1.2 ? 74 : 62; if (cam.fov !== f) { cam.fov = f; cam.updateProjectionMatrix(); } let pos, dir;
      if (view === 'car' || view === 'rear') { pos = (view === 'rear' ? REAR : eye).clone(); dir = Math.PI / 4; }
      else { const p = people[0]; const s = p ? p.s : { u: 0, v: -7, f: [0, 0] }; if (s.sit > .5) { pos = eye.clone(); dir = Math.PI / 4; } else { pos = w(s.u, s.v, 1.68); const d = s.move ? s.dir : [s.f[0] - s.u, s.f[1] - s.v]; dir = Math.atan2(-q * d[0] + q * d[1], q * d[0] + q * d[1]); if (S.sm === undefined || !S.playing) S.sm = dir; let dd = dir - S.sm; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); S.sm += dd * .12; dir = S.sm; } }
      const a = dir + look.yaw, b = look.pitch - (view === 'car' ? .03 : view === 'rear' ? .13 : .05); cam.position.copy(pos); cam.lookAt(pos.x + Math.sin(a) * Math.cos(b), pos.y + Math.sin(b), pos.z - Math.cos(a) * Math.cos(b)); }
    // walls between the camera and the room turn to glass
    const o = cam.position, out = { N: o.z < -8.05, S: o.z > .05, W: o.x < -.05, E: o.x > 8.05 }; out.NE = out.N || out.E; out.NW = out.N || out.W; out.SE = out.S || out.E; out.D = out.S || out.W;
    for (const id in surf) { const g = out[id] ? .2 : 1, s = surf[id]; for (const m of s.mats) { m.opacity = g; m.transparent = g < 1; m.depthWrite = g === 1; } if (vig[id]) vig[id].m.userData.ghost = out[id] ? .3 : 1; }
  }
  function setView(v) { view = v; look.yaw = look.pitch = 0; if (v === 'over') { const n = cam.aspect < 1.25 ? 1.12 : cam.aspect < 2.1 ? 1.03 : 1; cam.position.set(4 - 8 * n, 11.4 * n, -4 + 8.6 * n); orbit.target.set(4.1, .5, -4.1); } if (v === 'top') { cam.position.set(4, 17.5, -3.98); orbit.target.set(4, 0, -4); } Play.view(); dirty = true; }

  function init(host, glb, onload) {
    el = host; R = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.25; R.xr.enabled = true; R.xr.setFoveation(1); R.xr.setReferenceSpaceType('local-floor'); R.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75)); host.prepend(R.domElement);
    scene = new THREE.Scene(); scene.background = new THREE.Color('#13232d').convertSRGBToLinear(); cam = new THREE.PerspectiveCamera(34, 1, .05, 80); orbit = new THREE.OrbitControls(cam, R.domElement); orbit.enableDamping = false; orbit.minDistance = 3; orbit.maxDistance = 28; orbit.maxPolarAngle = 1.5; orbit.enablePan = false; orbit.addEventListener('change', () => dirty = true);
    lights.pool = [0, 1].map(() => { const l = new THREE.SpotLight('#ffe6bf', 0, 12, .5, .65, 1.2); scene.add(l, l.target); return l; });
    lights.all = new THREE.HemisphereLight('#cfdcff', '#3a3f4a', .13); scene.add(lights.all);
    lights.inn = new THREE.PointLight('#ffd9a0', 0, 2.2, 1.6); lights.inn.position.copy(w(0, -.2, 1.25)); lights.siren = new THREE.PointLight('#2a5cff', 0, 5.5, 1.6); lights.siren.position.copy(w(.4, -1.5, 1.85)); lights.spill = new THREE.PointLight('#99aaff', 0, 6, 1.5); lights.acc = new THREE.PointLight('#ff2a18', 0, 5.5, 1.6); scene.add(lights.inn, lights.siren, lights.spill, lights.acc);
    Mood.init(scene, SPOTS); Scenes.init(scene);
    const ceil = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[-4.1, 4.1], [4.1, 4.1], [4.1, -4.1], [-2.5, -4.1], [-4.1, -2.5]].map(p => new THREE.Vector2(p[0], -p[1])))), new THREE.MeshBasicMaterial({ color: '#000' })); ceil.rotation.x = Math.PI / 2; ceil.position.set(4, 3.001, -4); scene.add(ceil);
    pano.mat = new THREE.ShaderMaterial({ uniforms: { uS: { value: 0 }, uPH: pano.ph }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: STREET, depthTest: false, depthWrite: false, toneMapped: false }); pano.scene = new THREE.Scene(); pano.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), pano.mat)); pano.scene.children[0].frustumCulled = false; pano.cam = new THREE.Camera();
    addVig('N', 4, -7.985, 0); addVig('S', 4.4, -.015, Math.PI); addVig('W', .015, -4.4, Math.PI / 2); addVig('E', 7.985, -4, -Math.PI / 2); vig.S.m.scale.x = 5.8 / 6.6; vig.W.m.scale.x = 5.8 / 6.6; for (const k in vig) vig[k].m.userData.ghost = 1;
    let px, py, drag = false; R.domElement.addEventListener('pointerdown', e => { if (orbit.enabled) return; drag = true; px = e.clientX; py = e.clientY; }); addEventListener('pointermove', e => { if (!drag) return; look.yaw -= (e.clientX - px) * .005; look.pitch = clamp(look.pitch + (e.clientY - py) * .004, -.9, .9); px = e.clientX; py = e.clientY; dirty = true; }); addEventListener('pointerup', () => drag = false); addEventListener('pointercancel', () => drag = false);
    const size = () => { const r = host.getBoundingClientRect(); if (!r.width) return; const was = cam.aspect; R.setSize(r.width, r.height); cam.aspect = r.width / r.height; cam.updateProjectionMatrix(); if (Math.abs(was - cam.aspect) > .3 && view === 'over') setView('over'); dirty = true; }; const rs = new ResizeObserver(size); rs.observe(host); size(); setView('over');
    new THREE.GLTFLoader().parse(glb, '', g => {
      root = g.scene; const map = { 'Wall_N': 'N', 'Wall_E': 'E', 'Wall_S': 'S', 'Wall_W': 'W', 'Corner_NE': 'NE', 'Corner_NW': 'NW', 'Corner_SE': 'SE', 'Entrance_Leaf_West': 'D', 'Entrance_Leaf_South': 'D' }; cars.beacon = []; const found = [], done = new Map(), car = [];
      root.traverse(o => { let a = o, key; while (a && !key) { key = Object.keys(map).find(k => (a.name || '').startsWith(k)); if (!key && NAMES.includes(a.name)) found.push([a.name, a, o]); a = a.parent; }
        if (o.isMesh) { const m = o.material; if (/^Entrance (hardware|closer)/.test(m.name)) { o.visible = false; return; } if (key) { const id = map[key], s = surf[id] = surf[id] || { mats: [], u: null }; if (m.name === 'Pod_wall_inside' || (id === 'D' && m.name.startsWith('Entrance acoustic leaf'))) { if (!s.pm) { s.pm = projMat(m); s.u = s.pm.userData.u; s.mats.push(s.pm); } o.material = s.pm; } else { o.material = dress(lam(m, id === 'D' ? {} : { side: THREE.DoubleSide })); s.mats.push(o.material); } }
          else if (/Entrance/.test(o.name) || /Entrance/.test(o.parent.name)) { o.material = dress(lam(m)); if (m.name === 'Pod_wall_inside') o.material.color.multiplyScalar(.3); (surf.D = surf.D || { mats: [], u: null }).mats.push(o.material); }
          if (/blue/.test(m.name) && /Beacon/.test(m.name)) { if (!done.has(m)) { done.set(m, lam(m)); cars.beacon.push(done.get(m)); } o.material = done.get(m); car.push(o); } else if (!key) { if (done.has(m)) { o.material = done.get(m); } else { const g = /glass/.test(m.name), body = / body$|glass|lens/.test(m.name), fl = m.name === 'Pod_floor'; if (g) { o.material = new THREE.MeshBasicMaterial({ color: m.color.clone().multiplyScalar(.12), side: m.side, transparent: true, opacity: .14, depthWrite: false }); o.material.name = m.name; } else if (body) { o.material = new THREE.MeshPhongMaterial({ color: m.color, map: m.map, side: m.side, transparent: g, opacity: g ? .14 : 1, depthWrite: !g, shininess: 60, specular: '#333333' }); o.material.name = m.name; } else if (!/^Person/.test(m.name)) o.material = dress(lam(m)); if (fl) o.material.color.multiplyScalar(.62); if (o.material.map) slim(o.material.map); if (!/^Person/.test(m.name)) done.set(m, o.material); } if (!/^Person|^Pod_/.test(m.name)) car.push(o); } } }); if (typeof Sets !== 'undefined') Sets.setCar(car.map(o => { o.updateWorldMatrix(true, false); return { geometry: o.geometry, matrix: o.matrixWorld.clone(), material: o.material }; })); merge(car);
      leaves.W = root.getObjectByName('Entrance_Leaf_West'); leaves.S = root.getObjectByName('Entrance_Leaf_South');
      const vest = ['#f2d21b', '#f2d21b', '#f2d21b', '#f2d21b'], cloth = ['#6f8796', '#a08793', '#7a94a8', '#a3937c'];
      NAMES.forEach((n, i) => { const f = found.find(x => x[0] === n); if (!f) return; const m = f[2].isMesh ? f[2] : found.find(x => x[0] === n && x[2].isMesh)[2]; const node = f[1], sc = node.scale.x; const geo = m.geometry.clone().toNonIndexed(); geo.scale(sc, sc, sc); geo.computeBoundingBox(); const h = geo.boundingBox.max.y, pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c1 = new THREE.Color(vest[i]).convertSRGBToLinear(), c2 = new THREE.Color(cloth[i]).convertSRGBToLinear(), c3 = new THREE.Color('#c9b3a2').convertSRGBToLinear(), c4 = new THREE.Color('#33414b').convertSRGBToLinear(); for (let k = 0; k < pos.count; k += 3) { const y = (pos.getY(k) + pos.getY(k + 1) + pos.getY(k + 2)) / 3 / h, x = Math.abs(pos.getX(k) + pos.getX(k + 1) + pos.getX(k + 2)) / 3 / h; const c = y > .84 ? c3 : y > .5 ? (x < .105 ? c1 : c2) : c4; for (let j = 0; j < 3; j++) c.toArray(col, (k + j) * 3); } geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); node.visible = false;
        const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true })); mesh.frustumCulled = false; scene.add(mesh); const sh = new THREE.Mesh(new THREE.CircleGeometry(.3, 20), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .32, depthWrite: false })); sh.rotation.x = -Math.PI / 2; scene.add(sh); people.push({ i, h, m: mesh, geo, base: pos.array.slice(), legs: [], sh }); });
      scene.add(root); ready = true; S.planned = null; dirty = true; onload && onload();
    }, e => onload && onload(e || new Error('load')));
  }
  // The street in the headset: left half in one picture, right half in the next. Costs the same every time, so nothing stutters. The seam is straight ahead, where the street moves least.
  function drawPano() { if (!pano.on) { pano.was = ''; return; } const key = [pano.wide].join(), all = !R.xr.isPresenting || key !== pano.was || Math.abs(pano.s - pano.ls) > 3; pano.was = key; pano.ls = pano.s; pano.ph.value = pano.wide ? Math.PI : 2.05; pano.mat.uniforms.uS.value = pano.s; const W = pano.rt.width, h = pano.rt.height; if (!all) { if (!pano.moving) return; pano.n ^= 1; } pano.rt.scissorTest = !all; pano.rt.scissor.set(all || !pano.n ? 0 : W / 2, 0, all ? W : W / 2, h);
    const rt = R.getRenderTarget(), x = R.xr.enabled; R.xr.enabled = false; R.setRenderTarget(pano.rt); R.render(pano.scene, pano.cam); R.setRenderTarget(rt); R.xr.enabled = x; }
  // Smaller pictures on the car, without the costly sharpening at an angle. From the seats you don't see it.
  function slim(x) { x.anisotropy = 1; const i = x.image, k = 2048 / Math.max(i.width, i.height); if (k >= 1 || x.userData.slim) return; x.userData.slim = 1; const c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height); x.image = c; x.needsUpdate = true; }
  // The car is one object in the headset: everything with the same paint in one go.
  function merge(list) { const by = new Map(), deep = [], v = new V(), n = new V(), nm = new THREE.Matrix3(); for (const o of list) { const k = o.material; if (!by.has(k)) by.set(k, []); by.get(k).push(o); }
    for (const [mat, l] of by) { const pos = [], nor = [], uv = []; for (const o of l) { o.updateWorldMatrix(true, false); const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, a = g.attributes; nm.getNormalMatrix(o.matrixWorld); for (let i = 0; i < a.position.count; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(o.matrixWorld); pos.push(v.x, v.y, v.z); n.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize(); nor.push(n.x, n.y, n.z); if (a.uv) uv.push(a.uv.getX(i), a.uv.getY(i)); else uv.push(0, 0); } o.visible = false; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); scene.add(new THREE.Mesh(g, mat)); if (!mat.transparent) deep.push(...pos); }
    // From the seat you look through many layers of car. Working out first what is in front means only that gets lit. It sits a hair further back: headset chips round differently per eye, and without that margin parts of the car flicker to black.
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(deep, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 16 })); m.renderOrder = -2; scene.add(m); }
  // hide: index of the person whose place the headset takes, or -1
  function frame(hide = -1) {
    const vr = R.xr.isPresenting; if (!vr && !dirty && !S.playing) return; dirty = false; if (!ready) return; apply();
    if (vr) { const hx = cam.matrixWorld.elements[12], hz = cam.matrixWorld.elements[14]; S.headOut = q * (hx - 4.85) - q * (hz + 4.85) < -5.7; people.forEach((p, i) => { const near = Math.hypot(p.m.position.x - hx, p.m.position.z - hz) < .4; p.m.visible = i !== hide && !near; p.sh.visible = p.m.visible && !p.s.sit; }); for (const id in surf) for (const m of surf[id].mats) if (m.transparent) { m.opacity = 1; m.transparent = false; m.depthWrite = true; } for (const id in vig) vig[id].m.userData.ghost = 1; }
    else camera();
    for (const id in vig) if (vig[id].on > 0) vig[id].m.material.opacity = vig[id].on * vig[id].m.userData.ghost; drawPano(); R.render(scene, cam);
  }
  return { lite: true, init, update, frame, setView, dist, w, SEAT, touch: () => dirty = true, get R() { return R; }, get scene() { return scene; }, get cam() { return cam; }, get people() { return people; }, get view() { return view; }, get s() { return S; } };
})();
