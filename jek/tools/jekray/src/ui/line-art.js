import { INKS, LINE_LOOK, beamInk, creaseEdges, inkOf, reaching } from '../core/line-edges.js';

/* ==========================================================================
   The 3D view as a line drawing on paper (View › 3D graphics › Style: Line art): the same scene, drawn another way.
   Each frame:
   1. every solid is drawn once into a picture of its own, not in its looks but as which body it is, which ink it is in
      and how much it faces the light, twice as fine as the view (as fine, where the view is that fine already); every clear body likewise into a second one;
   2. the paper is laid down from the first, its bodies filled near white (and their depth with them, so all that comes
      after is hidden by them), with ink wherever neighbouring dots belong to different bodies, or to one body with a step
      in depth between: the outline of a cylinder or a lens has no edge in its mesh to draw;
   3. the clear bodies' tint and outlines, the meshes' own sharp edges as lines of a set width on the screen, the
      lettering, and the light as thin lines in its own colour.
   The scene's meshes are not touched: each has stand-ins here that share its shape and its place (its very matrix), so
   nothing has to be kept in step, and the other look is there again the moment it is asked for.
   ========================================================================== */
const LINE_PX = { outline: 1.3, edge: 0.85, beam: 1.5, soft: 1.1 };      // widths on the page, px
const EDGE_HIDE = [6, 13];                                // px: a curve reaching no further than the first is left out; from the second on it is in full
const EDGE_MS = 12;                                       // ms of a frame given to finding edges, till all are found

const BODY_VS = `
  varying vec3 vV;
  #ifdef HAS_N
    varying vec3 vN;
  #endif
  void main() {
    #include <begin_vertex>
    #include <project_vertex>
    vV = mvPosition.xyz;
    #ifdef HAS_N
      vec3 n = normal;
      #ifdef USE_INSTANCING
        n = mat3(instanceMatrix) * n;
      #endif
      vN = normalMatrix * n;
    #endif
  }`;
// r, g: which body; b: its ink; a: how light its face is. A clear body is drawn where no solid is in front of it
const BODY_FS = `
  uniform float uId, uInk; uniform vec3 uSun; varying vec3 vV;
  #ifdef CLEAR
    uniform sampler2D uZ;
  #endif
  #ifdef HAS_N
    varying vec3 vN;
  #endif
  void main() {
    #ifdef CLEAR
      if (gl_FragCoord.z > texelFetch(uZ, ivec2(gl_FragCoord.xy), 0).r) discard;
    #endif
    vec3 f = cross(dFdx(vV), dFdy(vV)), n = f;
    #ifdef HAS_N
      if (dot(vN, vN) > 0.0) n = vN;
    #endif
    n = normalize(n); if (dot(n, vV) > 0.0) n = -n;
    float hi = floor(uId / 256.0);
    gl_FragColor = vec4(hi / 255.0, (uId - 256.0 * hi) / 255.0, uInk / 255.0, 0.5 + 0.5 * dot(n, uSun));
  }`;
const FULL_VS = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
/* the paper: uR, how far apart two dots are looked at (half a line's width); uNF, the camera's near and far; uFade, where
   the lines begin to fade to the paper, over how far, and by how much at most */
const PAPER_FS = `
  uniform sampler2D uB, uZ;
  #ifdef CLEAR
    uniform sampler2D uZS;
  #endif
  const int CABLE = ${INKS.indexOf('cable')};
  uniform vec3 uPaper, uFill, uInks[${INKS.length}]; uniform float uShade, uR, uPx; uniform int uSS; uniform vec2 uNF; uniform vec3 uFade;
  float away(float z) { return uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x)); }
  float faded(float z) { float t = clamp((away(z) - uFade.x) / uFade.y, 0.0, 1.0); return uFade.z * t * t * (3.0 - 2.0 * t); }
  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy) * uSS, most = textureSize(uB, 0) - 1; int r = int(uR + 0.5), d = int(0.7071 * uR + 0.5), N = uSS > 1 && r < 2 ? 4 : 8;
    ivec2 O[8] = ivec2[8](ivec2(r, 0), ivec2(-r, 0), ivec2(0, r), ivec2(0, -r), ivec2(d, d), ivec2(-d, -d), ivec2(d, -d), ivec2(-d, d));
    vec3 sum = vec3(0.0); float cover = 0.0, front = 1.0, mid = 1.0;
    for (int j = 0; j < uSS; j++) for (int i = 0; i < uSS; i++) {
      ivec2 p = at + ivec2(i, j); vec4 c = texelFetch(uB, p, 0); float z = texelFetch(uZ, p, 0).r, nz = z; vec4 n = c; float line = 0.0;
      for (int k = 0; k < N; k++) {
        ivec2 q = clamp(p + O[k], ivec2(0), most); vec4 o = texelFetch(uB, q, 0);
        if (o.rg == c.rg) continue;
        float oz = texelFetch(uZ, q, 0).r;
        #ifdef CLEAR
          if (min(oz, z) > texelFetch(uZS, oz < z ? p : q, 0).r) continue;       // (cut off by a solid in front: that has a line of its own)
        #endif
        // (a cable's line within it alone: far off it is little more than its lines)
        if (oz < z ? int(o.b * 255.0 + 0.5) == CABLE : false) continue;
        // (two bodies of a kind flush with one another: their faces show by turns in one plane, which is no outline)
        if (o.b == c.b && abs(o.a - c.a) < 0.006 && z < 1.0 && oz < 1.0) {
          ivec2 q1 = clamp(p - O[k], ivec2(0), most); float l = away(z);
          if (abs(oz + texelFetch(uZ, q1, 0).r - 2.0 * z) * l * l * (uNF.y - uNF.x) / (uNF.x * uNF.y) < 0.02 + 0.5 * uPx * l) continue;
        }
        line += 1.0; if (oz < nz) { nz = oz; n = o; }
      }
      line = uSS > 1 ? min(1.0, line) : min(1.0, line / 3.0);      // (one dot to one: a slanting line's steps softened)
      if (line <= 0.0 && z < 1.0) {
        // one body, one part of it in front of another: depth as the screen has it is even across a flat face, however it lies
        float a = 0.0; for (int k = 0; k < 4; k += 2) { ivec2 q0 = clamp(p + O[k], ivec2(0), most), q1 = clamp(p + O[k + 1], ivec2(0), most); a = max(a, texelFetch(uZ, q0, 0).r + texelFetch(uZ, q1, 0).r - 2.0 * z); }
        float l = away(z); line = a * l * l * (uNF.y - uNF.x) / (uNF.x * uNF.y) > 10.0 * uR * uPx * l + 0.8 ? 1.0 : 0.0;
      }
      vec3 f = z < 1.0 ? mix(uPaper, uFill * (1.0 - uShade * (1.0 - c.a)), 1.0 - 0.5 * faded(z)) : uPaper;
      if (line > 0.0) { float on = line * (1.0 - faded(nz)); vec3 ink = uInks[int(n.b * 255.0 + 0.5)];
        #ifdef CLEAR
          sum += ink * on; cover += on;
        #else
          f = mix(f, ink, on); cover += line;
        #endif
      }
      #ifndef CLEAR
        sum += f;
      #endif
      front = min(front, nz); if (i == 0 && j == 0) mid = z;
    }
    #ifdef CLEAR
      if (cover <= 0.0) discard;
      gl_FragColor = vec4(sum / cover, 0.9 * cover / float(uSS * uSS));
    #else
      gl_FragColor = vec4(sum / float(uSS * uSS), 1.0);
      gl_FragDepth = cover > 0.37 * float(uSS * uSS) ? front : mid;
    #endif
  }`;
/* a line as wide on the screen whatever its distance: four corners, moved out from its two ends; brought a little towards the
   eye, along the line of sight, so that the faces it lies on do not break it up */
const STROKE_VS = `
  attribute vec3 a, b; attribute float run; uniform vec2 uRes, uHide; uniform float uW, uPx, uPull; uniform vec3 uFade; uniform vec2 uNF;
  varying float vS, vOn, vHalf;
  void main() {
    vec4 A = modelViewMatrix * vec4(a, 1.0), B = modelViewMatrix * vec4(b, 1.0);
    float n = -1.001 * uNF.x; vOn = 1.0; vS = 0.0; vHalf = uW;
    if (A.z > n && B.z > n) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
    if (A.z > n) A = mix(B, A, (B.z - n) / (B.z - A.z)); else if (B.z > n) B = mix(A, B, (A.z - n) / (A.z - B.z));
    float l = -0.5 * (A.z + B.z), mm = max(1e-9, l * uPx);
    if (run > 0.0) vOn = smoothstep(uHide.x, uHide.y, run * length(modelMatrix[0].xyz) / mm);
    float t = clamp((l - uFade.x) / uFade.y, 0.0, 1.0); vOn *= 1.0 - uFade.z * t * t * (3.0 - 2.0 * t);
    if (vOn <= 0.01) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
    A.xyz *= 1.0 - min(0.02, uPull * uPx + 0.05 / max(1.0, -A.z)); B.xyz *= 1.0 - min(0.02, uPull * uPx + 0.05 / max(1.0, -B.z));
    vec4 p = projectionMatrix * A, q = projectionMatrix * B; vec2 d = (q.xy / q.w - p.xy / p.w) * uRes; float s = length(d); d = s > 1e-6 ? d / s : vec2(1.0, 0.0);
    vec4 o = position.x < 0.5 ? p : q; vS = position.y * uW;
    gl_Position = o + vec4((vec2(-d.y, d.x) * position.y + d * (position.x * 2.0 - 1.0) * 0.35) * uW * 2.0 / uRes * o.w, 0.0, 0.0);
  }`;
const STROKE_FS = `
  uniform vec3 uC; uniform float uA, uCore; varying float vS, vOn, vHalf;
  void main() {
    float r = abs(vS), k = 1.0 - smoothstep(uCore - 0.5, uCore + 0.5, r), soft = uCore + 1.0 < vHalf ? 0.28 * pow(max(0.0, 1.0 - r / vHalf), 1.5) : 0.0;
    float a = uA * vOn * max(k, soft); if (a < 0.004) discard;
    gl_FragColor = vec4(uC, a);
  }`;
const TINT_VS = 'void main() {\n#include <begin_vertex>\n#include <project_vertex>\n}';
const TINT_FS = 'uniform vec3 uC; uniform float uA; void main() { gl_FragColor = vec4(uC, uA); }';
/* lettering and an instrument's front: what stands out from its own ground, in ink; a lit trace or figure keeps its hue */
const PRINT_VS = 'uniform mat3 uUv; varying vec2 vU; void main() { vU = (uUv * vec3(uv, 1.0)).xy;\n#include <begin_vertex>\n#include <project_vertex>\ngl_Position.z -= 2e-5 * gl_Position.w; }';
const PRINT_FS = `
  uniform sampler2D uMap; uniform vec3 uC; uniform float uClear, uDark; varying vec2 vU;
  vec3 seen(vec2 u) { return pow(max(texture2D(uMap, u).rgb, 0.0), vec3(1.0 / 2.2)); }
  void main() {
    vec4 c = texture2D(uMap, vU); vec3 k = pow(max(c.rgb, 0.0), vec3(1.0 / 2.2)); float a = c.a;
    if (uClear < 0.5) {
      // (an opaque front: drawn where its picture changes from one dot to the next, so a dark screen is a frame, not a black slab)
      vec2 t = 0.7 / vec2(textureSize(uMap, 0)), dx = dFdx(vU) * 0.55, dy = dFdy(vU) * 0.55; dx += sign(dx) * t; dy += sign(dy) * t;
      vec3 p = seen(vU + dx), q = seen(vU - dx), r = seen(vU + dy), s = seen(vU - dy);
      a = smoothstep(0.12, 0.6, length(p - q) + length(r - s)); k = max(max(p, q), max(r, s));
    }
    float hi = max(k.r, max(k.g, k.b)), sat = hi - min(k.r, min(k.g, k.b));
    vec3 hue = k / max(hi, 1e-3); hue *= uDark > 0.5 ? 1.0 : 0.72;
    if (a < 0.02) discard;
    gl_FragColor = vec4(mix(uC, hue, smoothstep(0.3, 0.55, sat)), 0.8 * a);
  }`;

/* T: three.js; R: the view's renderer, camera and groups (ui/view3d.js); part(id): a part of the bench; again(): another
   frame, asked for while edges are still to be found */
export function lineArt({ T, R, part, again }) {
  const scenes = {}; for (const k of ['solid', 'clear', 'tint', 'edge', 'beam', 'print', 'kept', 'paper', 'glass']) { const s = scenes[k] = new T.Scene(); s.matrixWorldAutoUpdate = false; }
  const U = { res: { value: new T.Vector2() }, px: { value: 1 }, nf: { value: new T.Vector2() }, fade: { value: new T.Vector3() }, sun: { value: new T.Vector3() }, zS: { value: null }, zG: { value: null },
    hide: { value: new T.Vector2() }, wEdge: { value: 1 }, wBeam: { value: 1 }, cEdge: { value: 1 }, cBeam: { value: 1 }, r: { value: 1 }, ss: { value: 2 }, pull: { value: 3 }, dark: { value: 0 } };
  const made = new WeakMap(), edgesOf = new WeakMap(), strokes = new WeakMap();
  let list = [], builds = -1, dark = false, look = LINE_LOOK.light, inks = {}, papers = null, left = 0, last = 0, cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const rgb = h => new T.Vector3(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255));
  const theme = d => { dark = d; U.dark.value = d ? 1 : 0; look = LINE_LOOK[d ? 'dark' : 'light']; for (const k of INKS) (inks[k] = inks[k] || { value: new T.Vector3() }).value.copy(rgb(look.ink[k])); if (papers) papers.shown(); builds = -1; };
  const tri = new T.BufferGeometry(); tri.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));

  /* a stand-in for a mesh of the scene: its shape, at its place, in another material */
  function stand(o, m, order = 0) {
    const q = o.isInstancedMesh ? Object.assign(new T.InstancedMesh(o.geometry, m, 0), { instanceMatrix: o.instanceMatrix, count: o.count }) : new T.Mesh(o.geometry, m);
    q.matrixAutoUpdate = false; q.matrixWorldAutoUpdate = false; q.matrixWorld = o.matrixWorld; q.renderOrder = order; q.frustumCulled = o.frustumCulled;
    return q;
  }
  const bodyMat = (o, ink, clear) => new T.ShaderMaterial({ vertexShader: BODY_VS, fragmentShader: BODY_FS, side: T.DoubleSide, blending: T.NoBlending,
    defines: Object.assign({}, o.geometry.attributes.normal ? { HAS_N: 1 } : null, clear ? { CLEAR: 1 } : null), uniforms: { uId: { value: 0 }, uInk: { value: INKS.indexOf(ink) }, uSun: U.sun, uZ: U.zS } });
  const strokeMat = (c, w, core, a) => new T.ShaderMaterial({ vertexShader: STROKE_VS, fragmentShader: STROKE_FS, transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: { uRes: U.res, uPx: U.px, uNF: U.nf, uFade: U.fade, uHide: U.hide, uPull: U.pull, uW: w, uCore: core, uC: c, uA: { value: a } } });
  function strokeGeo(seg, run) {
    const g = new T.InstancedBufferGeometry(), d = new T.InstancedInterleavedBuffer(seg, 6);
    g.setAttribute('position', new T.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('a', new T.InterleavedBufferAttribute(d, 3, 0)); g.setAttribute('b', new T.InterleavedBufferAttribute(d, 3, 3));
    g.setAttribute('run', new T.InstancedBufferAttribute(run || new Float32Array(seg.length / 6), 1)); g.instanceCount = seg.length / 6;
    return g;
  }
  /* a shape's sharp edges, found once and kept as long as it is */
  function edges(o) {
    const g = o.geometry; let e = edgesOf.get(g);
    if (e) return e;
    const flat = p => { if (!p) return null; if (!p.isInterleavedBufferAttribute && p.itemSize === 3 && !p.normalized) return p.array; const P = new Float32Array(3 * p.count); for (let i = 0; i < p.count; i++) { P[3 * i] = p.getX(i); P[3 * i + 1] = p.getY(i); P[3 * i + 2] = p.getZ(i); } return P; };
    let E = creaseEdges(flat(g.attributes.position), g.index ? g.index.array : null, 28, flat(g.attributes.normal));
    // (many alike in one mesh: each one's edges, at its place)
    if (o.isInstancedMesh) {
      const M = new T.Matrix4(), v = new T.Vector3(), n = E.run.length, k = n * o.count < 4e5 ? o.count : 0, seg = new Float32Array(6 * n * k), run = new Float32Array(n * k);
      for (let c = 0; c < k; c++) { o.getMatrixAt(c, M); const s = M.getMaxScaleOnAxis(); for (let i = 0; i < 2 * n; i++) { v.fromArray(E.seg, 3 * i).applyMatrix4(M).toArray(seg, 6 * n * c + 3 * i); } for (let i = 0; i < n; i++) run[n * c + i] = s * E.run[i]; }
      const by = Uint32Array.from(run.keys()).sort((a, b) => run[b] - run[a]), seg2 = new Float32Array(seg.length); by.forEach((i, j) => seg2.set(seg.subarray(6 * i, 6 * i + 6), 6 * j)); E = { seg: seg2, run: run.map((_, j) => run[by[j]]) };
    }
    e = E.run.length ? strokeGeo(E.seg, E.run) : null; if (e) { if (!g.boundingSphere) g.computeBoundingSphere(); e.boundingSphere = g.boundingSphere; }
    e = { geo: e, run: E.run }; edgesOf.set(g, e);
    g.addEventListener('dispose', () => { if (e.geo) e.geo.dispose(); edgesOf.delete(g); });
    return e;
  }
  /* what a mesh is in the drawing: 'solid', 'clear', 'print' (lettering, over what it is printed on; 'panel': a solid with
     print on it), 'kept' (a picture of the light: a screen's pattern, a phosphor's glow, drawn as it is), or nothing */
  function kindOf(o, m) {
    if (!m || m.visible === false || o.userData.shine || !o.geometry.attributes.position) return null;
    if (m.isMeshBasicMaterial) return m.map || o.parent && o.parent.userData.faceMap ? 'kept' : m.opacity > 0 && !m.transparent ? 'solid' : m.opacity > 0 ? 'clear' : null;
    if (m.isShaderMaterial) return m.transparent ? null : 'solid';      // (a coating's colour over a face: the face itself is drawn)
    if (m.map) return m.transparent ? 'print' : 'panel';
    return m.transparent || m.depthWrite === false ? 'clear' : 'solid';
  }
  function standIns(o, ink) {
    const m = [].concat(o.material)[0], kind = kindOf(o, m); let S = made.get(o);
    if (S && S.kind === kind && S.ink === ink && S.geo === o.geometry) return S;
    S = { o, kind, ink, geo: o.geometry, all: [] }; made.set(o, S);
    const put = (where, q) => { S.all.push([where, q]); return q; };
    if (kind === 'solid' || kind === 'panel') S.body = put('solid', stand(o, bodyMat(o, ink, false)));
    else if (kind === 'clear') {
      S.body = put('clear', stand(o, bodyMat(o, ink, true)));
      put('tint', stand(o, new T.ShaderMaterial({ vertexShader: TINT_VS, fragmentShader: TINT_FS, transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uC: inks[ink], uA: { value: 0.085 } } })));
    } else if (kind === 'kept') put('kept', stand(o, o.material));
    if (kind === 'print' || kind === 'panel') { if (m.map.matrixAutoUpdate) m.map.updateMatrix(); put('print', stand(o, new T.ShaderMaterial({ vertexShader: PRINT_VS, fragmentShader: PRINT_FS, transparent: true, depthWrite: false, side: m.side, uniforms: { uMap: { value: m.map }, uUv: { value: m.map.matrix }, uC: inks[ink], uClear: { value: kind === 'print' ? 1 : 0 }, uDark: U.dark } }))); }
    return S;
  }
  /* the stand-ins of all that is on the bench now, in their scenes */
  function gather() {
    for (const k of ['solid', 'clear', 'tint', 'edge', 'print', 'kept', 'beam']) scenes[k].children.length = 0;
    list = []; let id = 0;
    const each = (g, ink) => g.traverse(o => { if (!o.isMesh) return; const S = standIns(o, ink); if (!S.kind) return; list.push(S); S.top = g; S.part = partId; S.id = ++id; for (const [w, q] of S.all) add(w, q); });
    const add = (w, q) => { q.parent = null; scenes[w].children.push(q); q.parent = scenes[w]; };
    let partId = 0;
    for (const p of R.groups.parts.children) { partId = ++id; const el = part(p.userData.id); each(p, p.userData.box ? 'control' : inkOf(el && el.type)); }
    for (const w of R.groups.wires.children) { partId = ++id; each(w, 'cable'); }
    left = 0;
    for (const o of R.groups.light.children) { const q = stroke(o); if (q) add('beam', q); }
  }
  /* the light as lines: the rays each as it runs, a Gaussian beam by its middle, on a pale trace of its width */
  function stroke(o) {
    const ax = o.userData.axis, ray = o.isLineSegments;
    if (!ax && !ray) return null;
    let q = strokes.get(o);
    if (!q) {
      const c = new T.Color(); c.copy(o.material.color).convertLinearToSRGB();
      const g = strokeGeo(ax ? Float32Array.from(ax) : o.geometry.attributes.position.array), a = ax ? Math.min(1, 0.25 + 0.9 * o.userData.skin) : Math.min(1, 0.12 + 0.95 * o.material.opacity);
      q = new T.Mesh(g, strokeMat({ value: new T.Vector3() }, U.wBeam, U.cBeam, a)); q.frustumCulled = false; q.matrixAutoUpdate = false; q.matrixWorldAutoUpdate = false; q.matrixWorld = o.matrixWorld;
      q.userData.rgb = c.toArray(); strokes.set(o, q); o.geometry.addEventListener('dispose', () => { g.dispose(); strokes.delete(o); });
    }
    q.material.uniforms.uC.value.set(...beamInk(q.userData.rgb, dark));
    return q;
  }
  function pictures(w, h) {
    if (!papers) {
      const to = () => { const t = new T.WebGLRenderTarget(4, 4, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false, depthTexture: new T.DepthTexture(4, 4, T.FloatType) }); return t; };
      const solid = to(), clear = to(), I = INKS.map(k => inks[k].value);
      const full = (clearOne) => { const m = new T.ShaderMaterial({ vertexShader: FULL_VS, fragmentShader: PAPER_FS, depthTest: clearOne ? false : true, depthFunc: T.AlwaysDepth, depthWrite: !clearOne, transparent: clearOne, defines: clearOne ? { CLEAR: 1 } : {},
        uniforms: { uB: { value: (clearOne ? clear : solid).texture }, uZ: { value: (clearOne ? clear : solid).depthTexture }, uZS: { value: solid.depthTexture }, uPaper: { value: new T.Vector3() }, uFill: { value: new T.Vector3() }, uInks: { value: I }, uShade: { value: 0 }, uSS: U.ss, uR: U.r, uPx: U.px, uNF: U.nf, uFade: U.fade } });
      const q = new T.Mesh(tri, m); q.frustumCulled = false; return q; };
      const paper = full(false), glass = full(true); scenes.paper.add(paper); scenes.glass.add(glass);
      papers = { solid, clear, shown() { for (const q of [paper, glass]) { const u = q.material.uniforms; u.uPaper.value.set(...look.paper); u.uFill.value.set(...look.fill); u.uShade.value = look.shade; } } };
      papers.shown(); U.zS.value = solid.depthTexture; U.zG.value = clear.depthTexture;
    }
    if (papers.solid.width !== w || papers.solid.height !== h) { papers.solid.setSize(w, h); papers.clear.setSize(w, h); }
  }
  const S0 = new T.Sphere(), v = new T.Vector3(), sz = new T.Vector2();
  /* one frame, onto the canvas as it stands. all: every edge found first, however long it takes (a picture to keep).
     over(): the rest of the scene (names, handles, light drawn as it is), given the paper's depth to be hidden by */
  function draw({ night, box, all, over }) {
    const { gl, scene, camera } = R; if (night !== dark || builds < 0 && !inks.mount) theme(night);
    scene.updateMatrixWorld(); camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    if (builds !== R.builds) { builds = R.builds; gather(); }
    gl.getDrawingBufferSize(sz); const pr = gl.getPixelRatio(), ss = U.ss.value = pr < 1.5 && 2 * Math.max(sz.x, sz.y) <= gl.capabilities.maxTextureSize ? 2 : 1, w = sz.x * ss, h = sz.y * ss; pictures(w, h);
    const px = 2 * Math.tan(camera.fov * Math.PI / 360) / (sz.y / pr);        // mm to a page's px, a mm from the eye
    U.res.value.copy(sz); U.px.value = px / pr; U.nf.value.set(camera.near, camera.far); U.hide.value.set(EDGE_HIDE[0] * pr, EDGE_HIDE[1] * pr); U.pull.value = 1.5 * pr;
    U.r.value = Math.max(1, 0.5 * LINE_PX.outline * pr * ss); U.cEdge.value = Math.max(0.5, 0.5 * LINE_PX.edge * pr); U.wEdge.value = U.cEdge.value + 0.7; U.cBeam.value = Math.max(0.5, 0.5 * LINE_PX.beam * pr); U.wBeam.value = U.cBeam.value + 1 + LINE_PX.soft * 1.6 * pr;
    U.sun.value.set(-0.35, 0.62, 0.7).normalize();
    // lines fade from the middle of what is on the bench to its far side
    const c = box.getBoundingSphere(S0), far = camera.position.distanceTo(c.center), rad = Math.max(1, c.radius); U.fade.value.set(Math.max(0, far - 0.55 * rad), 1.5 * rad, 0.72);
    // each body's number (a small one far off takes its part's: a screw's outline is no use as a dot), and its edges, found as there is time
    const t0 = performance.now(), ms = Math.max(EDGE_MS, 0.2 * Math.min(500, t0 - last)); last = t0; left = 0;
    for (const S of list) {
      const o = S.o; let on = o.visible; for (let q = o.parent; on && q; q = q.parent) on = q.visible;
      for (const [, q] of S.all) q.visible = on; if (S.edge) S.edge.visible = false;
      if (!on || !S.body) continue;
      if (!S.geo.boundingSphere) S.geo.computeBoundingSphere();
      const b = S.geo.boundingSphere, at = v.copy(b.center).applyMatrix4(o.matrixWorld).distanceTo(camera.position), size = 2 * b.radius * o.matrixWorld.getMaxScaleOnAxis() / (px * Math.max(camera.near, at));
      S.body.material.uniforms.uId.value = o.isInstancedMesh || size > 9 ? S.id : S.part;
      if (S.edge === undefined) {
        if (!o.isInstancedMesh && size < EDGE_HIDE[0]) continue;
        if (!all && performance.now() - t0 > ms) { left++; continue; }
        const e = edges(o); S.edge = null;
        if (e.geo) { const q = S.edge = new T.Mesh(e.geo, strokeMat(inks[S.ink], U.wEdge, U.cEdge, S.kind === 'clear' ? 0.6 : 0.85)); q.matrixAutoUpdate = false; q.matrixWorldAutoUpdate = false; q.matrixWorld = o.matrixWorld; q.frustumCulled = !o.isInstancedMesh; q.userData.run = e.run; q.onBeforeRender = () => { e.geo.instanceCount = q.userData.n; }; }
      }
      if (S.edge) { const q = S.edge, k = o.matrixWorld.getMaxScaleOnAxis(), near = o.isInstancedMesh ? camera.near : Math.max(camera.near, at - b.radius * k);
        q.userData.n = reaching(q.userData.run, EDGE_HIDE[0] * px * near / k); q.visible = q.userData.n > 0; if (S.edge.parent !== scenes.edge || S.at !== builds) { S.at = builds; S.edge.parent = scenes.edge; scenes.edge.children.push(S.edge); } }
    }
    const cc = gl.getClearColor(new T.Color()), ca = gl.getClearAlpha(), sh = gl.shadowMap.needsUpdate, vp = gl.getViewport(new T.Vector4()); gl.shadowMap.needsUpdate = false;
    try {
      gl.setClearColor(0x000000, 0);
      for (const [to, sc] of [[papers.solid, scenes.solid], [papers.clear, scenes.clear]]) { gl.setRenderTarget(to); gl.clear(); gl.render(sc, camera); }
      gl.setRenderTarget(null); gl.setViewport(vp);
      gl.render(scenes.paper, cam);
      for (const k of ['kept', 'tint']) if (scenes[k].children.length) gl.render(scenes[k], camera);
      if (scenes.clear.children.length) gl.render(scenes.glass, cam);
      for (const k of ['edge', 'print', 'beam']) if (scenes[k].children.length) gl.render(scenes[k], camera);
      const G = R.groups, was = [G.board, G.parts, G.wires].map(g => [g, g.visible]), hid = G.light.children.filter(o => o.visible && o.isLineSegments);
      for (const [g] of was) g.visible = false; for (const o of hid) o.visible = false;
      try { over(); } finally { for (const [g, on] of was) g.visible = on; for (const o of hid) o.visible = true; }
    } finally { gl.setRenderTarget(null); gl.setClearColor(cc, ca); gl.shadowMap.needsUpdate = sh; }
    if (left) again();
  }
  return {
    draw,
    drop() { list = []; builds = -1; for (const s of Object.values(scenes)) if (s !== scenes.paper && s !== scenes.glass) s.children.length = 0; if (papers) { papers.solid.dispose(); papers.clear.dispose(); papers.solid.depthTexture.dispose(); papers.clear.depthTexture.dispose(); scenes.paper.clear(); scenes.glass.clear(); papers = null; } },
    // for the tests and scripts: how many bodies, clear ones, edges and lines of light are in the drawing, the parts with no body in it (there should be none), and how many shapes' edges are still to be found
    stats: () => ({ bare: R.groups.parts.children.filter(p => !list.some(S => S.body && S.top === p)).map(p => (part(p.userData.id) || {}).name), solid: scenes.solid.children.length, clear: scenes.clear.children.length, edges: list.reduce((n, S) => n + (S.edge ? S.edge.userData.n : 0), 0), light: scenes.beam.children.length, left, inks: [...new Set(list.map(S => S.ink))].sort() }),
  };
}
