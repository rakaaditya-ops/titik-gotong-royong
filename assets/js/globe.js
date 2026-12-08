// globe.js — globe 3D ringan. Dimuat dinamis oleh main.js hanya saat section peta mendekati viewport.
// Satu draw call untuk 38 titik, graticule digambar di fragment shader (tanpa tekstur / GeoJSON).
import { CONFIG, VIEW, SILA } from './config.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const SPHERE_VS = `
varying vec2 vUv;
varying vec3 vN;
void main() {
  vUv = uv;
  vN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SPHERE_FS = `
uniform vec3 uBase;
uniform vec3 uLine;
varying vec2 vUv;
varying vec3 vN;
float grid(float x) {
  float w = max(fwidth(x), 0.0001);
  float g = abs(fract(x - 0.5) - 0.5) / w;
  return 1.0 - min(g, 1.0);
}
void main() {
  float lines = max(grid(vUv.x * 24.0), grid(vUv.y * 12.0));
  float nz = clamp(normalize(vN).z, 0.0, 1.0);
  float edge = 1.0 - smoothstep(0.0, 0.1, nz);
  vec3 col = mix(uBase, uLine, lines * 0.6);
  col = mix(col, uLine, edge);
  gl_FragColor = vec4(col, 1.0);
}`;

const POINTS_VS = `
attribute float aSize;
attribute float aPhase;
attribute float aAlpha;
attribute vec3 aColor;
uniform float uTime;
uniform float uPx;
uniform float uPulse;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * position);
  float facing = dot(n, normalize(-mv.xyz));
  float pulse = 1.0 + uPulse * 0.22 * sin(uTime * 2.2 + aPhase);
  gl_PointSize = aSize * pulse * uPx;
  vColor = aColor;
  vAlpha = aAlpha * smoothstep(0.02, 0.2, facing);
  gl_Position = projectionMatrix * mv;
}`;

const POINTS_FS = `
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float core = 1.0 - smoothstep(0.32, 0.4, d);
  float ring = smoothstep(0.55, 0.75, d) * (1.0 - smoothstep(0.85, 1.0, d)) * 0.55;
  float a = max(core, ring) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a);
}`;

export async function createGlobe({ stage, canvas, tip, onSelect }) {
  const THREE = await import(CONFIG.THREE_URL);
  THREE.ColorManagement.enabled = false; // shader kustom: warna dipakai apa adanya (sRGB)

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch (err) {
    console.warn('WebGL tidak tersedia, memakai peta statis.', err);
    return null;
  }
  renderer.setClearColor(0x000000, 0);

  const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = mqReduce.matches;
  let paused = false, hovering = false, dragging = false, visible = true, lost = false, running = false;
  let raf = 0, last = 0, vel = 0, hover = -1;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.set(0, 0, 4.2);

  const tilt = new THREE.Group();
  const spin = new THREE.Group();
  tilt.rotation.x = VIEW.lat * DEG;
  spin.rotation.y = -Math.PI / 2 - VIEW.lon * DEG;
  tilt.add(spin);
  scene.add(tilt);

  const sphereMat = new THREE.ShaderMaterial({
    uniforms: { uBase: { value: new THREE.Color() }, uLine: { value: new THREE.Color() } },
    vertexShader: SPHERE_VS,
    fragmentShader: SPHERE_FS,
    extensions: { derivatives: true }
  });
  const sphereGeo = new THREE.SphereGeometry(1, 64, 48);
  spin.add(new THREE.Mesh(sphereGeo, sphereMat));

  const pointsMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uPulse: { value: reduced ? 0 : 1 } },
    vertexShader: POINTS_VS,
    fragmentShader: POINTS_FS,
    transparent: true,
    depthWrite: false
  });

  let points = null, pointsGeo = null, builtKey = '', stats = [], nodePos = [];
  let opts = { sila: 0, prov: '' }, pal = null;

  /* ---------- Warna dari token CSS (tema terang/gelap) ---------- */
  const readColor = (name) =>
    new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888888');

  function applyTheme() {
    pal = {
      base: readColor('--color-surface-raised'),
      line: readColor('--color-line-strong'),
      accent: readColor('--color-accent'),
      sila: [null, ...[1, 2, 3, 4, 5].map((i) => readColor('--sila-' + i))]
    };
    sphereMat.uniforms.uBase.value.copy(pal.base);
    sphereMat.uniforms.uLine.value.copy(pal.line);
    paintPoints();
  }

  /* ---------- Titik provinsi ---------- */
  function buildPoints() {
    if (points) { spin.remove(points); pointsGeo.dispose(); points = null; pointsGeo = null; }
    const n = stats.length;
    if (!n) { nodePos = []; return; }
    const pos = new Float32Array(n * 3), phase = new Float32Array(n);
    nodePos = stats.map((s, i) => {
      const la = s.lat * DEG, lo = s.lon * DEG;
      const v = new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)).multiplyScalar(1.015);
      pos.set([v.x, v.y, v.z], i * 3);
      phase[i] = (i * 2.399) % 6.283;
      return v;
    });
    pointsGeo = new THREE.BufferGeometry();
    pointsGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    pointsGeo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    pointsGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1));
    pointsGeo.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(n), 1));
    pointsGeo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    points = new THREE.Points(pointsGeo, pointsMat);
    points.frustumCulled = false;
    spin.add(points);
  }

  function paintPoints() {
    if (!points || !pal) return;
    const size = pointsGeo.attributes.aSize, alpha = pointsGeo.attributes.aAlpha, color = pointsGeo.attributes.aColor;
    stats.forEach((s, i) => {
      const on = s.count > 0;
      let px = on ? Math.min(30, 8 + Math.sqrt(s.count) * 5.5) : 4.5;
      if (opts.prov === s.kode) px += 6;
      size.setX(i, px);
      alpha.setX(i, on ? 1 : (opts.sila ? 0.2 : 0.65));
      const c = on ? (pal.sila[opts.sila || s.dom] || pal.accent) : pal.line;
      color.setXYZ(i, c.r, c.g, c.b);
    });
    size.needsUpdate = true; alpha.needsUpdate = true; color.needsUpdate = true;
  }

  function update(nextStats, nextOpts) {
    stats = nextStats;
    opts = { sila: nextOpts?.sila || 0, prov: nextOpts?.prov || '' };
    const key = stats.map((s) => s.kode).join();
    if (key !== builtKey) { builtKey = key; buildPoints(); }
    paintPoints();
    renderOnce();
  }

  /* ---------- Hit-testing manual (38 titik, tanpa raycaster) ---------- */
  const tmpV = new THREE.Vector3(), tmpC = new THREE.Vector3();
  function project(i, rect) {
    tmpV.copy(nodePos[i]).applyMatrix4(spin.matrixWorld);
    tmpC.copy(camera.position).sub(tmpV);
    const facing = tmpV.dot(tmpC);
    tmpV.project(camera);
    return { x: (tmpV.x * 0.5 + 0.5) * rect.width + rect.left, y: (-tmpV.y * 0.5 + 0.5) * rect.height + rect.top, facing };
  }

  function pick(cx, cy, touch) {
    if (!points) return -1;
    spin.updateWorldMatrix(true, false);
    camera.updateMatrixWorld();
    const rect = canvas.getBoundingClientRect();
    const sizes = pointsGeo.attributes.aSize;
    let best = -1, bestD = Infinity;
    for (let i = 0; i < nodePos.length; i++) {
      const p = project(i, rect);
      if (p.facing < 0.3) continue;
      const d = Math.hypot(p.x - cx, p.y - cy);
      const radius = sizes.getX(i) * 0.5 + (touch ? 18 : 10);
      if (d < radius && d < bestD) { best = i; bestD = d; }
    }
    return best;
  }

  function showTip(i) {
    const s = stats[i];
    tip.textContent = `${s.nama} · ${s.count} kisah` + (opts.sila ? ` · sila ${SILA[opts.sila].roman}` : '');
    tip.hidden = false;
    const rect = canvas.getBoundingClientRect();
    const p = project(i, rect);
    const x = clamp(p.x - rect.left + 14, 4, Math.max(4, rect.width - tip.offsetWidth - 4));
    const y = Math.max(4, p.y - rect.top - tip.offsetHeight - 10);
    tip.style.transform = `translate(${x}px, ${y}px)`;
  }
  function hideTip() { tip.hidden = true; hover = -1; hovering = false; }

  function hoverAt(cx, cy) {
    const i = pick(cx, cy, false);
    if (i === hover) return;
    hover = i; hovering = i >= 0;
    canvas.style.cursor = i >= 0 ? 'pointer' : '';
    if (i >= 0) showTip(i); else tip.hidden = true;
  }

  /* ---------- Event pointer ---------- */
  const cleanups = [];
  const on = (target, ev, fn, o) => { target.addEventListener(ev, fn, o); cleanups.push(() => target.removeEventListener(ev, fn, o)); };
  let drag = null, lastMove = 0;

  on(canvas, 'pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now() };
    dragging = true; vel = 0; lastMove = performance.now();
    canvas.style.cursor = 'grabbing';
  });

  on(canvas, 'pointermove', (e) => {
    if (drag && e.pointerId === drag.id) {
      const now = performance.now();
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      spin.rotation.y += dx * 0.0065;
      if (e.pointerType === 'mouse') tilt.rotation.x = clamp(tilt.rotation.x + dy * 0.004, -0.5, 0.9);
      vel = clamp((dx * 0.0065) / (Math.max(1, now - lastMove) / 1000), -5, 5);
      lastMove = now; drag.x = e.clientX; drag.y = e.clientY;
      tip.hidden = true;
      renderOnce();
      return;
    }
    if (e.pointerType === 'mouse') hoverAt(e.clientX, e.clientY);
  });

  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const moved = Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0);
    const dur = performance.now() - drag.t0;
    drag = null; dragging = false; canvas.style.cursor = '';
    if (e.type === 'pointerup' && moved < 8 && dur < 700) {
      vel = 0;
      const i = pick(e.clientX, e.clientY, e.pointerType !== 'mouse');
      if (i >= 0) { showTip(i); onSelect(stats[i].kode); }
    } else if (performance.now() - lastMove > 80) vel = 0;
  };
  on(canvas, 'pointerup', endDrag);
  on(canvas, 'pointercancel', endDrag);
  on(canvas, 'pointerleave', () => { if (!drag) { hideTip(); canvas.style.cursor = ''; } });

  /* ---------- Render loop (berhenti saat tersembunyi / di luar layar) ---------- */
  const shouldRun = () => visible && !document.hidden && !lost;

  function render() {
    pointsMat.uniforms.uTime.value = performance.now() / 1000;
    renderer.render(scene, camera);
  }
  function renderOnce() { if (!running && !lost) render(); }

  function frame(now) {
    raf = 0;
    if (!shouldRun()) { running = false; return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!dragging) {
      if (Math.abs(vel) > 0.02) { spin.rotation.y += vel * dt; vel *= Math.exp(-dt * 3.5); }
      else if (!paused && !hovering && !reduced) spin.rotation.y += 0.1 * dt;
    }
    render();
    raf = requestAnimationFrame(frame);
  }
  function start() {
    if (running || !shouldRun()) return;
    running = true; last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) start(); else stop(); });
  io.observe(stage);
  on(document, 'visibilitychange', () => { if (document.hidden) stop(); else start(); });

  /* ---------- Ukuran, tema, konteks GL ---------- */
  const ro = new ResizeObserver(() => {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    pointsMat.uniforms.uPx.value = renderer.getPixelRatio();
    renderOnce();
  });
  ro.observe(stage);

  const mo = new MutationObserver(() => { applyTheme(); renderOnce(); });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  on(mqReduce, 'change', (e) => { reduced = e.matches; pointsMat.uniforms.uPulse.value = reduced ? 0 : 1; });
  on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); lost = true; stop(); stage.classList.remove('is-ready'); });
  on(canvas, 'webglcontextrestored', () => { lost = false; stage.classList.add('is-ready'); start(); });

  applyTheme();
  render();
  stage.classList.add('is-ready'); // sembunyikan poster SVG, tampilkan canvas
  start();

  return {
    update,
    setPaused(v) { paused = Boolean(v); },
    destroy() {
      stop(); io.disconnect(); ro.disconnect(); mo.disconnect();
      cleanups.forEach((fn) => fn());
      if (pointsGeo) pointsGeo.dispose();
      sphereGeo.dispose(); sphereMat.dispose(); pointsMat.dispose(); renderer.dispose();
      stage.classList.remove('is-ready');
    }
  };
}
