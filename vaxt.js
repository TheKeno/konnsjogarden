// Trees, grass, leaves and small plants that stand in many copies. Near the visitor they are real shapes, trees further off are pictures that turn towards the eye.
import * as THREE from 'three';
export class Vaxter {
  constructor(scene, meta, mallar, buf, bild, lite) {
    const V = this.V = meta.vaxt, n = V.antal, P = new Uint16Array(buf, 0, n * 3), S = new Uint16Array(buf, n * 6, n), Q = new Int8Array(buf, n * 8, n * 4), M = this.M = new Float32Array(n * 16), m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); this.lite = lite; this.gles = 1; this.at = [1e9, 0]; this.sorter = []; const trad = []; let o = 0;
    V.sorter.forEach((t, i) => {
      const cells = new Map(); let c0 = null, a = o; const store = t.storre || 1;
      for (let k = o; k < o + t.n; k++) {
        const x = V.lo[0] + P[k * 3] / 65535 * (V.hi[0] - V.lo[0]), y = V.lo[1] + P[k * 3 + 1] / 65535 * (V.hi[1] - V.lo[1]), z = V.lo[2] + P[k * 3 + 2] / 65535 * (V.hi[2] - V.lo[2]), sc = S[k] / 65535 * V.smax; q.set(Q[k * 4], Q[k * 4 + 1], Q[k * 4 + 2], Q[k * 4 + 3]).normalize(); m.compose(p.set(x, z, -y), q, s.setScalar(sc * store)); m.toArray(M, k * 16);
        const c = Math.floor(x / 6) + ',' + Math.floor(-(-y) / 6); if (c !== c0) { if (c0 !== null) cells.set(c0, (cells.get(c0) || []).concat([[a, k]])); c0 = c; a = k; } if (t.bild) trad.push(x, z + t.bild[2] * sc, -y, t.bild[1] * sc, t.bild[0], t.slag === 'tradnara' ? 1 : 0);
      }
      if (c0 !== null) cells.set(c0, (cells.get(c0) || []).concat([[a, o + t.n]])); o += t.n; const node = mallar.getObjectByName('mall_' + i); if (!node) return; const r = t.r[lite ? 1 : 0], L = []; node.updateMatrixWorld(true);
      const cap = Math.max(1, this.most(cells, r)); node.traverse(k => { if (!k.isMesh) return; const g = k.geometry; g.applyMatrix4(k.matrixWorld); const I = new THREE.InstancedMesh(g, k.material, cap); I.count = 0; I.frustumCulled = false; I.castShadow = t.slag === 'tradnara' && !lite; I.receiveShadow = true; scene.add(I); L.push(I); }); L.slice(1).forEach(I => { I.instanceMatrix = L[0].instanceMatrix; }); this.sorter.push({ t, cells, r, L, cap });
    });
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.25, 0, 0, .25, 0, 0, .25, 1, 0, -.25, 1, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(trad), 6); g.setAttribute('iPos', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('iTyp', new THREE.InterleavedBufferAttribute(ib, 2, 4)); g.instanceCount = trad.length / 6;
    this.r = V.sorter.find(t => t.slag === 'tradnara').r[lite ? 1 : 0]; bild.anisotropy = 4; this.u = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uBild: { value: null }, uKol: { value: V.bild.kol }, uRad: { value: V.bild.rad }, uC: { value: new THREE.Vector2(1e9, 0) }, uR: { value: this.r }, uL: { value: 1 } }]); this.u.uBild.value = bild;
    const mat = new THREE.ShaderMaterial({ uniforms: this.u, fog: true, side: THREE.DoubleSide, vertexShader: `attribute vec4 iPos; attribute vec2 iTyp; uniform float uKol, uRad, uR; uniform vec2 uC; varying vec2 vUv;
#include <common>
#include <fog_pars_vertex>
void main() { vec3 d = cameraPosition - iPos.xyz; vec3 r = normalize(vec3(d.z, 0., -d.x)); float dold = iTyp.y > .5 && distance(iPos.xz, uC) < uR ? 0. : 1.; vec3 w = iPos.xyz + (r * position.x + vec3(0., 1., 0.) * position.y) * iPos.w * dold; float k = mod(iTyp.x, uKol), f = floor(iTyp.x / uKol); float sp = fract(iPos.x * 7.3) > .5 ? uv.x : 1. - uv.x; vUv = vec2((k + sp) / uKol, 1. - (f + 1. - uv.y) / uRad); vec4 mvPosition = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`, fragmentShader: `uniform sampler2D uBild; uniform float uL; varying vec2 vUv;
#include <common>
#include <fog_pars_fragment>
void main() { vec4 c = texture2D(uBild, vUv); if (c.a < .35) discard; gl_FragColor = vec4(c.rgb * uL, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}` }); const b = new THREE.Mesh(g, mat); b.frustumCulled = false; scene.add(b); this.bild = b;
  }
  most(cells, r) { const N = Math.ceil(r / 6) + 1; let best = 0; for (const c of cells.keys()) { const [a, b] = c.split(',').map(Number); let n = 0; for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) if (Math.hypot(i, j) * 6 < r + 6) for (const [x, y] of cells.get((a + i) + ',' + (b + j)) || []) n += y - x; if (n > best) best = n; } return Math.ceil(best * 1.6) + 8; }
  ljus(v) { this.u.uL.value = v; }
  glesa() { if (this.gles > .4) { this.gles *= .75; this.at = [1e9, 0]; } }
  tata() { this.gles = Math.min(1, this.gles / .75); this.at = [1e9, 0]; }
  // takes in the copies near the visitor, again every other metre
  nara(x, z) {
    if (Math.hypot(x - this.at[0], z - this.at[1]) < 2) return; this.at = [x, z]; this.u.uC.value.set(x, z); const M = this.M;
    for (const { t, cells, r: r0, L, cap } of this.sorter) { const trad = t.slag === 'tradnara', r = trad ? r0 : r0 * this.gles, N = Math.ceil(r / 6), ci = Math.floor(x / 6), cj = Math.floor(-z / 6), A = L[0].instanceMatrix.array; let n = 0; for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) for (const [a, b] of cells.get((ci + i) + ',' + (cj + j)) || []) for (let k = a; k < b && n < cap; k++) { const dx = M[k * 16 + 12] - x, dz = M[k * 16 + 14] - z, d = Math.sqrt(dx * dx + dz * dz); if (d >= r) continue; const f = trad ? 1 : Math.min(1, (r - d) / (r * .25)); for (let q = 0; q < 16; q++) A[n * 16 + q] = M[k * 16 + q] * (q < 12 ? f : 1); n++; } for (const I of L) I.count = n; L[0].instanceMatrix.clearUpdateRanges(); L[0].instanceMatrix.addUpdateRange(0, n * 16); L[0].instanceMatrix.needsUpdate = true; }
  }
}
