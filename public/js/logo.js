// The lab logo as a small turning plate of polished steel, rendered straight from the STL.
// Plain WebGL, no library, one draw call. Reflections come from a procedural, cold
// photo studio (pale ceiling, dark floor, two softboxes) plus a faint green bounce
// from below: the living world, reflected in the machine. Colours come from palette.css.
//
// To change the logo, replace public/models/logo.stl (binary STL of a plate lying in XY).

const SPEED = 0.5;        // turntable speed, rad/s
const LINGER = 0.6;       // 0 = constant speed; up to <1 = lingers on the front, hurries past the back
const TILT = -0.1;        // radians; shows a little of the top edge
const DIST = 6;           // camera distance; the model is normalised to 2 units wide
const CREASE = 40;        // degrees: faces meeting at a sharper angle keep a hard edge
const MARGIN = 0.94;      // how much of the canvas the logo may fill at its widest and tallest
const STILL_ANGLE = -0.5; // pose used with prefers-reduced-motion

// Shader colour -> custom property in public/css/palette.css
const PALETTE = [
  ['SNOW', '--bright-snow'],
  ['SLATE', '--pale-slate'],
  ['IRON', '--iron-grey'],
  ['CARBON', '--carbon-black'],
  ['GREEN', '--neon-green'],
];

const VERT = `
attribute vec3 aPos;
attribute vec3 aNor;
uniform mat4 uModel;
uniform mat4 uViewProj;
varying vec3 vPos;
varying vec3 vNor;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vPos = world.xyz;
  vNor = (uModel * vec4(aNor, 0.0)).xyz;
  gl_Position = uViewProj * world;
}`;

const FRAG = `
precision highp float;
varying vec3 vPos;
varying vec3 vNor;
uniform vec3 uEye;

// Colours from palette.css, set by mountLogo (already in linear light)
uniform vec3 SNOW;
uniform vec3 SLATE;
uniform vec3 IRON;
uniform vec3 CARBON;
uniform vec3 GREEN;

vec3 studio(vec3 r) {
  float az = atan(r.x, r.z); // 0 = behind the viewer
  // Dark around the horizon, bright overhead: faces read as dark steel, top edges catch the light.
  vec3 floorC = mix(CARBON, IRON, smoothstep(-0.9, -0.1, r.y));
  vec3 ceilC = mix(IRON, SNOW * 1.3, smoothstep(0.05, 0.75, r.y));
  vec3 c = mix(floorC, ceilC, smoothstep(-0.16, -0.06, r.y));
  float band = smoothstep(-0.4, -0.15, r.y) * smoothstep(0.95, 0.55, r.y);
  c += 1.5 * smoothstep(0.24, 0.08, abs(az - 0.62)) * band; // key softbox, right
  c += 0.8 * smoothstep(0.18, 0.05, abs(az + 1.2)) * band;  // fill softbox, left
  c += GREEN * 0.8 * smoothstep(0.8, 0.2, abs(abs(az) - 2.5)) * smoothstep(-0.05, -0.35, r.y);
  return c;
}

void main() {
  vec3 n = normalize(vNor);
  vec3 v = normalize(uEye - vPos);
  float ndv = clamp(dot(n, v), 0.0, 1.0);
  vec3 f0 = vec3(0.60, 0.62, 0.65); // steel, a touch cold
  vec3 col = studio(reflect(-v, n)) * (f0 + (1.0 - f0) * pow(1.0 - ndv, 5.0));
  col = col / (1.0 + col * 0.25);
  gl_FragColor = vec4(sqrt(col), 1.0);
}`;

export async function mountLogo(canvas, { reduceMotion = false } = {}) {
  const model = fetch(canvas.dataset.model); // consume the <link rel="preload"> either way
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, powerPreference: 'low-power' });
  if (!gl) throw new Error('WebGL unavailable');

  const res = await model;
  if (!res.ok) throw new Error(`model: HTTP ${res.status}`);
  const mesh = buildMesh(await res.arrayBuffer());
  const [reachX, reachY] = reach(mesh.positions);

  const program = createProgram(gl, VERT, FRAG);
  gl.useProgram(program);
  attribute(gl, program, 'aPos', mesh.positions);
  attribute(gl, program, 'aNor', mesh.normals);
  const uModel = gl.getUniformLocation(program, 'uModel');
  const uViewProj = gl.getUniformLocation(program, 'uViewProj');
  gl.uniform3f(gl.getUniformLocation(program, 'uEye'), 0, 0, DIST);
  for (const [name, cssVar] of PALETTE) gl.uniform3fv(gl.getUniformLocation(program, name), cssColor(cssVar));
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);

  let theta = reduceMotion ? STILL_ANGLE : -1.4;
  let last = 0;
  let raf = 0;

  function draw() {
    // At least 2x: the canvas is small, so supersampling is cheap and keeps the edges clean.
    const scale = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);
    const w = Math.round(canvas.clientWidth * scale);
    const h = Math.round(canvas.clientHeight * scale);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);

    const aspect = w / h;
    const focal = MARGIN * Math.min(aspect / reachX, 1 / reachY);
    gl.uniformMatrix4fv(uModel, false, mul(rotX(TILT), rotY(theta - LINGER * Math.sin(theta))));
    gl.uniformMatrix4fv(uViewProj, false, viewProjection(aspect, focal));
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  function frame(now) {
    theta += (Math.min(now - (last || now), 50) / 1000) * SPEED;
    last = now;
    draw();
    raf = requestAnimationFrame(frame);
  }

  new ResizeObserver(() => draw()).observe(canvas);
  canvas.addEventListener('webglcontextlost', () => { cancelAnimationFrame(raf); canvas.parentElement.classList.remove('is-live'); });

  draw();
  canvas.parentElement.classList.add('is-live');
  if (!reduceMotion) raf = requestAnimationFrame(frame);
}

// How far the logo reaches from the view axis over a full turn (x/depth and y/depth),
// so the framing fits it at every angle, whatever the shape of the canvas.
function reach(pos) {
  let rx = 0, ry = 0;
  for (let i = 0; i < 72; i++) {
    const m = mul(rotX(TILT), rotY((i / 72) * 2 * Math.PI));
    for (let j = 0; j < pos.length; j += 3) {
      const x = m[0] * pos[j] + m[4] * pos[j + 1] + m[8] * pos[j + 2];
      const y = m[1] * pos[j] + m[5] * pos[j + 1] + m[9] * pos[j + 2];
      const z = m[2] * pos[j] + m[6] * pos[j + 1] + m[10] * pos[j + 2];
      rx = Math.max(rx, Math.abs(x) / (DIST - z));
      ry = Math.max(ry, Math.abs(y) / (DIST - z));
    }
  }
  return [rx, ry];
}

// Read a colour from palette.css (any CSS colour syntax) as linear RGB;
// squaring approximates the sRGB curve.
function cssColor(cssVar) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(cssVar).trim();
  const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
  ctx.fillStyle = value || '#808080';
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return [r, g, b].map((c) => (c / 255) ** 2);
}

// ---------- Mesh ----------

function buildMesh(buffer) {
  const dv = new DataView(buffer);
  const tris = dv.getUint32(80, true);
  if (buffer.byteLength !== 84 + tris * 50) throw new Error('model: expected a binary STL');

  const pos = new Float32Array(tris * 9);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < tris; t++) {
    for (let k = 0; k < 9; k++) {
      const v = dv.getFloat32(84 + t * 50 + 12 + k * 4, true);
      const a = k % 3;
      pos[t * 9 + k] = v;
      if (v < min[a]) min[a] = v;
      if (v > max[a]) max[a] = v;
    }
  }
  // Centre on the origin and scale the longest side to 2 units.
  const scale = 2 / Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  for (let i = 0; i < pos.length; i++) pos[i] = (pos[i] - (min[i % 3] + max[i % 3]) / 2) * scale;

  return { positions: pos, normals: creaseNormals(pos), count: tris * 3 };
}

// Smooth normals across curved walls, but keep edges sharper than CREASE degrees hard.
function creaseNormals(pos) {
  const tris = pos.length / 9;
  const area = new Float32Array(tris * 3); // area-weighted face normals (from CCW winding)
  const unit = new Float32Array(tris * 3);
  const touching = new Map();              // vertex position -> triangles sharing it
  const key = (i) => `${pos[i].toFixed(4)},${pos[i + 1].toFixed(4)},${pos[i + 2].toFixed(4)}`;

  for (let t = 0; t < tris; t++) {
    const o = t * 9;
    const ux = pos[o + 3] - pos[o], uy = pos[o + 4] - pos[o + 1], uz = pos[o + 5] - pos[o + 2];
    const vx = pos[o + 6] - pos[o], vy = pos[o + 7] - pos[o + 1], vz = pos[o + 8] - pos[o + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    area.set([nx, ny, nz], t * 3);
    unit.set([nx / len, ny / len, nz / len], t * 3);
    for (let k = 0; k < 3; k++) {
      const id = key(o + k * 3);
      if (!touching.has(id)) touching.set(id, []);
      touching.get(id).push(t);
    }
  }

  const minDot = Math.cos((CREASE * Math.PI) / 180);
  const out = new Float32Array(pos.length);
  for (let t = 0; t < tris; t++) {
    for (let k = 0; k < 3; k++) {
      let sx = 0, sy = 0, sz = 0;
      for (const u of touching.get(key(t * 9 + k * 3))) {
        const d = unit[t * 3] * unit[u * 3] + unit[t * 3 + 1] * unit[u * 3 + 1] + unit[t * 3 + 2] * unit[u * 3 + 2];
        if (d >= minDot) {
          sx += area[u * 3];
          sy += area[u * 3 + 1];
          sz += area[u * 3 + 2];
        }
      }
      const len = Math.hypot(sx, sy, sz) || 1;
      out.set([sx / len, sy / len, sz / len], t * 9 + k * 3);
    }
  }
  return out;
}

// ---------- WebGL and matrix helpers (column-major) ----------

function createProgram(gl, vertSrc, fragSrc) {
  const program = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vertSrc], [gl.FRAGMENT_SHADER, fragSrc]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

function attribute(gl, program, name, data) {
  const loc = gl.getAttribLocation(program, name);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
}

function viewProjection(aspect, f) {
  const near = 0.1, far = 20;
  const proj = new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) / (near - far), -1,
    0, 0, (2 * far * near) / (near - far), 0,
  ]);
  const view = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -DIST, 1]);
  return mul(proj, view);
}

function rotX(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
}

function rotY(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
}

function mul(a, b) {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + row] * b[col * 4 + k];
      out[col * 4 + row] = s;
    }
  }
  return out;
}
