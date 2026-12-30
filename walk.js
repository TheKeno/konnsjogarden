// The walk page. Knows the house only through data/hus.json (names, doors, lamps, rooms) and data/gang.bin, so the model can change under it.
import * as THREE from 'three';
import { GLTFLoader } from './lib/loaders/GLTFLoader.js';
import { DRACOLoader } from './lib/loaders/DRACOLoader.js';
import { Gang, rumVid, ut } from './gang.js';
import { Vaxter } from './vaxt.js';
import { lasUpp, fil } from './las.js';
const $ = i => document.getElementById(i), q = new URLSearchParams(location.search), touch = matchMedia('(pointer:coarse)').matches, lite = q.has('lite') || (touch && !q.has('full'));
// a lamp that is off or too far away costs nothing: the pixel skips it. Phones need this most
if (!q.has('alla')) { const c = THREE.ShaderChunk.lights_fragment_begin, d = c.replaceAll('RE_Direct( directLight', 'if ( directLight.visible ) RE_Direct( directLight'); if (c === d) console.warn('lamporna hoppas inte över: three.js har ändrats'); THREE.ShaderChunk.lights_fragment_begin = d; }
// surfaces with worked-out light (ljus.py): lamps, sun and sky are already in it, so the page adds only what glints
{ const C = THREE.ShaderChunk, a = C.lights_fragment_begin, b = C.lights_fragment_maps; C.lights_fragment_begin = a.replace(/(if \( directLight\.visible \) )?RE_Direct\( directLight[^;]*;/g, '\n#ifndef BAKAD\n$&\n#endif\n'); C.lights_fragment_maps = b.replace('irradiance += getIBLIrradiance( geometryNormal );', '\n#ifndef BAKAD\n$&\n#endif\n').replace('#ifdef USE_LIGHTMAP', '#ifdef BAKAD_PUNKT\nirradiance += vLjus * uLjus;\n#endif\n#ifdef USE_LIGHTMAP'); if (C.lights_fragment_maps.split('BAKAD').length < 3) console.warn('ljuset passar inte: three.js har ändrats'); }
const LOOK = { dag: { gron: 1, sky: 0xc9d6e2, env: .55, sun: 3.2, lamp: .30, exp: 1.0 }, kvall: { gron: .035, sky: 0x0b1018, env: .035, sun: 0, lamp: 1, exp: 1.25 } }, EYE = 1.62, SPEED = 1.7;
$('hur').textContent = touch ? 'Dra med vänster tumme för att gå och med höger för att se dig om. Tryck på en dörr för att öppna eller stänga den.' : 'Gå med W A S D eller piltangenterna och se dig om med musen. Klicka på en dörr för att öppna eller stänga den. Skift går fortare, Esc släpper musen.';
const fel = e => { console.error(e); $('go').textContent = 'Det gick inte att ladda huset'; $('hur').textContent = String(e.message || e); };
const ren = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' }); const PRMAX = Math.min(devicePixelRatio, 2), PRMIN = Math.min(PRMAX, lite ? 1.25 : 1); ren.setPixelRatio(PRMAX); ren.toneMapping = THREE.AgXToneMapping; ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFShadowMap; ren.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(68, 1, .05, 400); cam.rotation.order = 'YXZ'; scene.background = new THREE.Color(); scene.fog = new THREE.Fog(0xffffff, 60, 260);
{ // soft light from the sky above and the ground below, also what metal and glass mirror
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(10, 32, 16), c = [], p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) / 10, k = t > 0 ? .75 + .45 * t : .42; c.push(k, k * .98, k * (t > 0 ? 1 : .86)); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }))); const pm = new THREE.PMREMGenerator(ren); scene.environment = pm.fromScene(s).texture; }
const sun = new THREE.DirectionalLight(0xfff0dc, 1); sun.castShadow = true; sun.shadow.mapSize.setScalar(lite ? 2048 : 4096); Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 90 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; scene.add(sun, sun.target);
const N = lite ? 4 : 8, pool = Array.from({ length: N }, () => { const l = new THREE.PointLight(0xffffff, 0, 7, 2); scene.add(l); return l; });
const torch = new THREE.SpotLight(0xfff1dd, 0, 14, .62, .6, 1.6); scene.add(torch, torch.target); let vaxt, inne, env = .55, solAt = [1e9, 0];
let meta, gang, look = 'dag', on = false, yaw = Math.PI, pitch = 0, eye = EYE, camY = 0, sx = 0, sz = 0; const p = { x: 0, y: 0, z: 0, rum: 2.5 }, keys = new Set(), nodes = [], move = { x: 0, y: 0 };
// gives the lit parts their light. The same material is used in other rooms too, so they get their own copy
const lit = [], uKvall = { value: 0 };
const inneljus = new Set();
async function ljusPa(g, L, bildfil) {
  for (const l of L) {
    const t = {}; l.hamta = async k => { if (t[k]) return; const b = await bildfil(lite ? l[k].fil.replace('.webp', '-lite.webp') : l[k].fil); b.flipY = false; b.channel = 1; b.colorSpace = THREE.SRGBColorSpace; b.generateMipmaps = false; b.minFilter = THREE.LinearFilter; t[k] = b; }; l.slapp = k => { t[k]?.dispose(); delete t[k]; }; await l.hamta(look);
    for (const [slag, id] of [...(l.namn === 'dorrar' ? [] : [['yta', `ljus_yta_${l.namn}`], ['punkt', `ljus_punkt_${l.namn}`]]), ...(l.dorrar || []).map(d => ['yta', d])]) { const nod = g.getObjectByName(id), nya = new Map(); if (!nod) throw Error('ljuset saknas: ' + id); nod.traverse(o => {
      if (!o.isMesh || !o.geometry.attributes[slag === 'yta' ? 'uv1' : '_dag'] || o.material.metalness > .5 || o.material.transparent || / ute$/.test(o.material.name)) return; let m = nya.get(o.material); if (!m) { m = o.material.clone(); m.defines = { ...m.defines, BAKAD: '' }; const u = { value: 1 };
        if (slag === 'yta') m.lightMap = t[look]; else { m.defines.BAKAD_PUNKT = ''; m.onBeforeCompile = s => { s.uniforms.uLjus = u; s.uniforms.uKvall = uKvall; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 _dag, _kvall; uniform float uKvall; varying vec3 vLjus;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 lj = mix(_dag, _kvall, uKvall); vLjus = lj * lj;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLjus; uniform float uLjus;'); }; m.customProgramCacheKey = () => 'punkt'; }
        lit.push({ m, l, t, u, slag }); inneljus.add(nod); nya.set(o.material, m); } o.material = m; }); }
  }
}
async function ljusLook(k) { const L = [...new Set(lit.map(q => q.l))]; await Promise.all(L.map(l => l.hamta(k))); if (k !== look) return; if (lite) for (const l of L) l.slapp(k === 'dag' ? 'kvall' : 'dag'); uKvall.value = k === 'kvall' ? 1 : 0; for (const { m, l, t, u, slag } of lit) { const v = Math.PI * l[k].max * l[k].k; if (slag === 'yta') { m.lightMap = t[k]; m.lightMapIntensity = v; } else u.value = v; } }
function setLook(n) { look = n; const L = LOOK[n]; scene.background.set(L.sky); ljusLook(n); scene.fog.color.set(L.sky); if (vaxt) vaxt.ljus(L.gron); sun.intensity = L.sun; ren.toneMappingExposure = L.exp; $('ljus').textContent = n === 'dag' ? 'Kväll' : 'Dag'; }
async function load() {
  const last_ = await lasUpp(fel => new Promise(ok => { const f = $('las'); f.hidden = false; $('hur').hidden = $('go').hidden = true; $('lasfel').textContent = fel ? 'Fel lösenord, försök igen.' : ''; f.losen.disabled = false; f.losen.value = ''; f.losen.focus(); f.onsubmit = e => { e.preventDefault(); f.losen.disabled = true; $('lasfel').textContent = 'Låser upp …'; ok(f.losen.value); }; })); $('las').hidden = true; $('hur').hidden = $('go').hidden = false;
  const [m, b] = await Promise.all([fil('hus.json').then(b => JSON.parse(new TextDecoder().decode(b))), fil('gang.bin').then(packa)]); meta = m; gang = new Gang(m, b); if (last_) document.title = document.querySelector('#start h1').textContent = m.titel || 'Promenad';
  const d = new DRACOLoader(); d.setDecoderPath('lib/draco/'); const G = new GLTFLoader(); G.setDRACOLoader(d);
  const mb = {}, hamta = f => fil(`${f}${lite ? '-lite' : ''}.glb`, n => { mb[f] = n; $('go').textContent = `Laddar … ${Math.round(Object.values(mb).reduce((a, b) => a + b, 0) / 1e6)} MB`; }).then(b => G.parseAsync(b, ''));
  const T = new THREE.TextureLoader(), bildfil = async n => { const u = URL.createObjectURL(new Blob([await fil(n)], { type: 'image/webp' })); try { return await T.loadAsync(u); } finally { URL.revokeObjectURL(u); } }, [hus, gard, mallar, vb, bild, det] = await Promise.all([hamta('hus'), hamta('gard'), hamta('vaxt'), fil('vaxt.bin').then(packa), bildfil('trad.webp'), bildfil('detalj.webp')]); det.wrapS = det.wrapT = THREE.RepeatWrapping; det.colorSpace = bild.colorSpace = THREE.SRGBColorSpace; det.anisotropy = 8;
  for (const g of [hus, gard]) { g.scene.traverse(o => { if (!o.isMesh) return; const a = o.material; o.castShadow = !a.transparent; o.receiveShadow = true; if (a.transparent) a.depthWrite = false; for (const t of [a.map, a.normalMap]) if (t) t.anisotropy = lite ? 2 : 8; if (/^(tunet|infart)/.test(a.name)) mark(a, det); }); scene.add(g.scene); }
  gard.scene.getObjectByName('del_mark').traverse(o => { o.castShadow = false; }); inne = hus.scene.getObjectByName('del_inne'); const D = n => hus.scene.getObjectByName(n) || gard.scene.getObjectByName(n);
  if (m.ljus) await ljusPa(hus.scene, m.ljus, bildfil);
  vaxt = new Vaxter(scene, m, mallar.scene, vb, bild, lite); gang.doors.forEach((d, i) => { nodes[i] = D(d.nod); if (!nodes[i]) throw Error('dörren saknas: ' + d.namn); }); doors(0, true);
  const s = new THREE.Vector3(...m.sol).normalize(); solDir = s;
  [p.x, p.y, p.z] = m.gang.start; camY = p.y; yaw = Math.PI; { const grupp = (t, L) => { const g = document.createElement('optgroup'); g.label = t; for (const r of L) g.append(new Option(r.namn)); $('till').add(g); }, S = [...m.rum].sort((a, b) => a.namn.localeCompare(b.namn, 'sv')); grupp('Ute', m.platser); grupp('Stora huset', S.filter(r => !r.namn.includes(','))); grupp('Logen och jordkällaren', S.filter(r => r.namn.includes(','))); } setLook('dag'); ren.shadowMap.needsUpdate = true; frame(performance.now()); $('go').disabled = false; $('go').textContent = 'Gå in'; window.klar = true;
}
function doors(dt, all) { gang.doors.forEach((d, i) => { if (!all && d.v === d.mal) return; const s = 170 * dt; d.v = all ? d.mal : Math.abs(d.mal - d.v) <= s ? d.mal : d.v + Math.sign(d.mal - d.v) * s; nodes[i].quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (d.shut + d.v) * Math.PI / 180); if (d.v === d.mal || !lite) ren.shadowMap.needsUpdate = true; }); }
// the door one looks at: where the line of sight meets the leaf, at most 2.3 m away
function aimed(nx = 0, ny = 0) {
  const o = cam.position, r = new THREE.Vector3(nx, ny, .5).unproject(cam).sub(o).normalize(); let best = null;
  for (const d of gang.doors) { const [ax, az, bx, bz] = gang.leaf(d), ux = bx - ax, uz = bz - az, D = r.x * uz - r.z * ux; if (Math.abs(D) < 1e-5) continue; const t = ((ax - o.x) * uz - (az - o.z) * ux) / D, s = ((ax - o.x) * r.z - (az - o.z) * r.x) / D, y = o.y + r.y * t; if (t > 0 && t < 2.3 && s > -.05 && s < 1.05 && y > d.p[1] - .3 && y < d.p[1] + Math.max(d.h, 2.2) && (!best || t < best.t)) best = { d, t }; }
  return best && best.d;
}
function toggle(d) { if (!d) return; d.mal = d.mal ? 0 : d.open; }
function lamps() {
  const L = LOOK[look].lamp, a = meta.lampor.map(l => { const dy = Math.abs(l.p[1] - camY - 1.2); return { l, d: Math.hypot(l.p[0] - p.x, l.p[2] - p.z) + (dy > 1.8 ? 3 * dy : 0) }; }).sort((a, b) => a.d - b.d), cut = a[N] ? a[N].d : 99;
  pool.forEach((o, i) => { const c = a[i]; if (!c) { o.intensity = 0; return; } o.position.set(...c.l.p); o.color.setRGB(...c.l.farg); o.intensity = L * c.l.w * (c.l.spot ? .045 : .075) * Math.max(0, Math.min(1, cut - c.d)); });
}
let stege = null, last = 0, tipT = 0, solDir, rum = null;
const packa = b => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
// close up the ground gets a fine picture of leaves and straws over the big one
function mark(m, t) { m.onBeforeCompile = s => { s.uniforms.uDet = { value: t }; s.uniforms.uMed = { value: new THREE.Vector3(...meta.detalj) }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vDet;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDet = position.xz / 2.4;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vDet; uniform sampler2D uDet; uniform vec3 uMed;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= texture2D(uDet, vDet).rgb / uMed;'); }; }
// the sun's shadows cover a square round the visitor and move with it
function sol() { if (Math.hypot(p.x - solAt[0], p.z - solAt[1]) < 5) return; solAt = [p.x, p.z]; const hus = p.x > -4 && p.x < 18 && p.z > -9 && p.z < 13; if (hus) sun.target.position.set(6.8, 2, 4); else sun.target.position.set(p.x, p.y + 1, p.z); sun.position.copy(sun.target.position).addScaledVector(solDir, -45); sun.target.updateMatrixWorld(); ren.shadowMap.needsUpdate = true; }
// the lowest ceiling within half a metre, so one ducks before a low door and not in it
function tak() {
  if (stege) return p.y + 9;
  let h = p.y + p.rum; for (let i = 0; i < 8; i++) for (const r of [.25, .5]) { const f = gang.at(p.x + Math.cos(i * Math.PI / 4) * r, p.z + Math.sin(i * Math.PI / 4) * r, p.y); if (f) h = Math.min(h, f.y + f.rum); }
  for (const l of meta.kliv) { const d = gang.doors[l.dorr]; if (Math.abs(d.v) > 45) for (const q of [l.a, l.b]) if (Math.abs(p.y - q[1]) < .4 && Math.hypot(p.x - q[0], p.z - q[2]) < .6) h = Math.min(h, d.p[1] + d.h); } return h;
}
// every other second: too slow (under 24 pictures a second, by the middle frame) -> first fewer small plants, then a little less sharp. Fast for long -> sharper again.
// Phones that save battery stop at 30 a second: that is not slow
const matt = q.has('matt'), tider = []; let vanta = 3, bra = 0, fall = 0;
function fart(d) {
  if (d > .5) { tider.length = 0; vanta = 1; return; } if (vanta > 0) { vanta -= d; return; } tider.push(d); if (tider.reduce((a, b) => a + b, 0) < 2) return;
  const m = tider.sort((a, b) => a - b)[tider.length >> 1], pr = ren.getPixelRatio(); tider.length = 0;
  if (m > .042) { bra = 0; if (vaxt.gles > .5) { vaxt.glesa(); fall += .5; } else if (pr > PRMIN) { ren.setPixelRatio(Math.max(PRMIN, pr * .85)); fall++; } vanta = 1; }
  else if (m < .022 && (pr < PRMAX || vaxt.gles < 1) && fall < 4 && ++bra > 4) { bra = 0; if (pr < PRMAX) ren.setPixelRatio(Math.min(PRMAX, pr / .85)); else vaxt.tata(); vanta = 1; } else if (m >= .022) bra = 0;
  if (matt) $('matt').textContent = `${Math.round(1 / m)} bilder/s, skärpa ${ren.getPixelRatio().toFixed(2)} av ${devicePixelRatio}, växter ${Math.round(vaxt.gles * 100)} %, ${ren.info.render.calls} delar, ${(ren.info.render.triangles / 1e6).toFixed(1)} M`;
}
// ?test: the phone times itself. Takes away one part of the picture at a time in three places and shows how fast it gets
const test = q.has('test');
async function sjalvtest() {
  const rAF = () => new Promise(r => requestAnimationFrame(r)), mats = new Set(), out = []; scene.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) mats.add(o.material); }); const nm = new Map([...mats].map(m => [m, m.normalMap])), envm = scene.environment, vx = [...vaxt.sorter.flatMap(s => s.L), vaxt.bild], ny = () => mats.forEach(m => { m.needsUpdate = true; });
  const V = [['allt', () => {}, () => {}], ['utan lampor', () => { pool.forEach(l => l.visible = false); torch.visible = false; }, () => { pool.forEach(l => l.visible = true); torch.visible = true; }], ['utan himmelsljus', () => { scene.environment = null; ny(); }, () => { scene.environment = envm; ny(); }], ['utan skuggor', () => { sun.castShadow = false; }, () => { sun.castShadow = true; ren.shadowMap.needsUpdate = true; }], ['utan ytstruktur', () => { mats.forEach(m => { m.normalMap = null; }); ny(); }, () => { nm.forEach((v, m) => { m.normalMap = v; }); ny(); }], ['utan växter', () => vx.forEach(o => { o.visible = false; }), () => vx.forEach(o => { o.visible = true; })], ['skärpa 1.5', () => ren.setPixelRatio(1.5), () => ren.setPixelRatio(Math.min(devicePixelRatio, 2.5))]];
  $('tips').style.display = 'none'; $('matt').style.whiteSpace = 'pre'; ren.setPixelRatio(Math.min(devicePixelRatio, 2.5));
  for (const plats of ['Framför huset', 'Japanska trädgården', 'Kök']) { till(plats); out.push('\n' + plats); for (const [namn, av, pa] of V) { av(); $('matt').textContent = 'Mäter, rör inte skärmen …' + out.join('\n') + '\n  ' + namn; let t0 = performance.now(); while (performance.now() - t0 < 1500) await rAF(); t0 = performance.now(); let n = 0; while (performance.now() - t0 < 2000) { await rAF(); n++; } out.push('  ' + namn + ': ' + ((performance.now() - t0) / n).toFixed(1) + ' ms'); pa(); } }
  $('matt').textContent = 'Klart. Ta en skärmbild.' + out.join('\n');
}
function frame(t) {
  const rawdt = (t - last) / 1000 || 0, dt = Math.max(0, Math.min(.05, rawdt)); last = t; const w = innerWidth, h = innerHeight; if (ren.domElement.width !== Math.floor(w * ren.getPixelRatio()) || ren.domElement.height !== Math.floor(h * ren.getPixelRatio())) { ren.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 80 : 68; cam.updateProjectionMatrix(); }
  if (on) {
    let f = -move.y, s = move.x; const k = (...a) => a.some(x => keys.has(x)); if (k('KeyW', 'ArrowUp')) f += 1; if (k('KeyS', 'ArrowDown')) f -= 1; if (k('KeyD')) s += 1; if (k('KeyA')) s -= 1; if (k('ArrowLeft')) yaw += 1.8 * dt; if (k('ArrowRight')) yaw -= 1.8 * dt;
    const n = Math.max(1, Math.hypot(f, s)), v = SPEED * (k('ShiftLeft', 'ShiftRight') ? 1.9 : 1) * dt / n; const mx = -Math.sin(yaw) * f + Math.cos(yaw) * s, mz = -Math.cos(yaw) * f - Math.sin(yaw) * s; if (stege) { if (f && !gang.stegeGo(p, stege, f * (-Math.sin(yaw) * stege.u[0] - Math.cos(yaw) * stege.u[1] > -.2 ? 1 : -1) * v * .6)) stege = null; } else if ((f || s) && !(stege = gang.stegeVid(p, mx, mz))) { const x0 = p.x, z0 = p.z; gang.go(p, mx * v, mz * v); const l = Math.hypot(p.x - x0, p.z - z0) < v * .3 && gang.climb(p, mx, mz); if (l) { p.x = l[0]; p.z = l[2]; p.y = l[1]; p.rum = gang.at(l[0], l[2], l[1]).rum; } }
  }
  doors(dt); const e = 1 - Math.exp(-dt * 9); camY += (p.y - camY) * e; eye += (Math.max(.8, Math.min(EYE, tak() - .10 - p.y)) - eye) * (1 - Math.exp(-dt * 14)); sx += (p.x - sx) * (1 - Math.exp(-dt * 22)); sz += (p.z - sz) * (1 - Math.exp(-dt * 22)); if (Math.hypot(p.x - sx, p.z - sz) > 1.2) { sx = p.x; sz = p.z; } cam.position.set(sx, camY + eye, sz); cam.rotation.set(pitch, yaw, 0); cam.updateMatrixWorld(); lamps(); sol(); vaxt.nara(p.x, p.z, cam); inne.visible = Math.hypot(p.x - 6.8, p.z - 4) < 30; for (const o of inneljus) if (o.name.startsWith('ljus_punkt')) o.visible = inne.visible;
  const mork = rum ? rum.ljus : 1; env += (LOOK[look].env * mork - env) * e * .4; scene.environmentIntensity = env; const ty = mork < .5 || (look === 'kvall' && !rum) ? 1 : 0; torch.intensity += (ty * 9 - torch.intensity) * e * .4; torch.position.copy(cam.position); torch.target.position.set(0, -.05, -1).applyMatrix4(cam.matrixWorld); torch.target.updateMatrixWorld();
  if (on && dt && !test) fart(rawdt);
  if (t - tipT > 150) { tipT = t; const r = rum = stege || gang.paTak(p) ? null : rumVid(meta, p.x, p.y, p.z); $('rum').textContent = r ? r.namn : ''; const d = on && aimed(); $('tips').hidden = !d; if (d) $('tips').textContent = (touch ? 'Tryck' : 'Klicka') + (d.mal ? ' för att stänga dörren' : ' för att öppna dörren'); }
  ren.render(scene, cam);
}
function till(namn) {
  stege = null;
  const q = meta.platser.find(q => q.namn === namn), r = meta.rum.find(r => r.namn === namn); let b = null; if (q) { [p.x, p.y, p.z] = q.p; camY = p.y; p.rum = 2.5; yaw = q.yaw; pitch = 0; return true; } if (!r) return false;
  const ca = (r.b[0] + r.b[1]) / 2, cb = (r.b[2] + r.b[3]) / 2; for (let a = r.b[0] + .1; a < r.b[1]; a += .05) for (let c = r.b[2] + .1; c < r.b[3]; c += .05) { const [x, z] = ut(r, a, c), f = gang.at(x, z, r.y, .25); if (f) { const d = Math.hypot(a - ca, c - cb); if (!b || d < b.d) b = { d, x, z, f }; } } if (!b) return false; p.x = b.x; p.z = b.z; p.y = camY = b.f.y; p.rum = b.f.rum; return true;
}
const start = () => { on = true; $('start').hidden = true; $('bar').hidden = false; $('sikte').hidden = touch; if (test) { sjalvtest().catch(fel); return; } if (!touch) try { Promise.resolve($('c').requestPointerLock()).catch(() => { }); } catch { } };
$('go').onclick = start; $('ljus').onclick = e => { setLook(look === 'dag' ? 'kvall' : 'dag'); e.target.blur(); }; $('till').onchange = e => { till(e.target.value); e.target.value = ''; e.target.blur(); };
addEventListener('keydown', e => { if (e.target.tagName === 'SELECT') return; keys.add(e.code); if (on && e.code === 'KeyE' && !e.repeat) toggle(aimed()); if (/^Arrow|Space/.test(e.code) && on) e.preventDefault(); }); addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); move.x = move.y = 0; });
const turn = (dx, dy, k) => { yaw -= dx * k; pitch = Math.max(-1.45, Math.min(1.45, pitch - dy * k)); }, fing = new Map(), c = $('c');
document.addEventListener('mousemove', e => { if (document.pointerLockElement === c) turn(e.movementX, e.movementY, .0022); });
for (const t of ['touchstart', 'touchmove']) c.addEventListener(t, e => e.preventDefault(), { passive: false }); for (const t of ['selectstart', 'contextmenu']) document.addEventListener(t, e => { if (e.target?.tagName !== 'INPUT') e.preventDefault(); });      // a long press must not mark text on the phone
c.addEventListener('pointerdown', e => { if (!on) return; if (document.pointerLockElement === c) { toggle(aimed()); return; } const left = e.pointerType !== 'mouse' && e.clientX < innerWidth * .42 && ![...fing.values()].some(f => f.left); fing.set(e.pointerId, { left, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, d: 0 }); c.setPointerCapture(e.pointerId); if (left) { $('spak').hidden = false; $('spak').style.left = e.clientX + 'px'; $('spak').style.top = e.clientY + 'px'; } });
c.addEventListener('pointermove', e => { const f = fing.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; f.d += Math.hypot(dx, dy); if (f.left) { let a = f.x - f.x0, b = f.y - f.y0; const n = Math.max(1, Math.hypot(a, b) / 45); a /= n; b /= n; move.x = a / 45; move.y = b / 45; $('spak').firstElementChild.style.transform = `translate(${a}px,${b}px)`; } else turn(dx, dy, .005); });
const lift = e => { const f = fing.get(e.pointerId); if (!f) return; fing.delete(e.pointerId); if (f.left) { move.x = move.y = 0; $('spak').hidden = true; $('spak').firstElementChild.style.transform = ''; } if (f.d < 8 && e.type === 'pointerup') { const d = aimed(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); if (d) toggle(d); else if (e.pointerType === 'mouse') try { Promise.resolve(c.requestPointerLock()).catch(() => { }); } catch { } } }; c.addEventListener('pointerup', lift); c.addEventListener('pointercancel', lift);
window.prov = { p, cam, scene, gang: () => gang, till, start, look: setLook, vrid: (a, b = 0) => { yaw = a; pitch = b; }, dorr: (n, o) => { const d = gang.doors.find(d => d.namn.includes(n)); d.mal = o ? d.open : 0; return d; }, get info() { return { ...ren.info.render, tex: ren.info.memory.textures, pr: ren.getPixelRatio(), yaw, on }; }, frame, stopp: () => ren.setAnimationLoop(null) };      // for the check pictures
load().then(() => ren.setAnimationLoop(frame)).catch(fel);
