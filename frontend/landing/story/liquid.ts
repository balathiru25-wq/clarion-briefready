// Draws the liquid object with Three.js. The surface is a distance field, so the parts really melt together.
import {
  Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderer,
} from 'three';
import { DISTANCE, FOCAL, FORMS, MELT, PARTS, SEAT } from './forms';

const FRAGMENT = `
precision highp float;
uniform vec2 u_res;
uniform float u_time, u_melt, u_loose;
uniform vec2 u_seat, u_tilt;
uniform vec4 u_at[${PARTS}];     // centre, rounding
uniform vec3 u_half[${PARTS}];
uniform vec3 u_color[${PARTS}];

float part(vec3 p, int i) {
  vec3 q = abs(p - u_at[i].xyz) - u_half[i];
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - u_at[i].w;
}
float melt(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float field(vec3 p) {
  float d = 1e3;
  for (int i = 0; i < ${PARTS}; i++) d = melt(d, part(p, i), u_melt);
  float ripple = sin(p.x * 3.1 + u_time * 0.7) * sin(p.y * 2.7 - u_time * 0.55) * sin(p.z * 3.3 + u_time * 0.4);
  return d + ripple * 0.055 * u_loose;
}
vec3 tint(vec3 p) {
  vec3 c = vec3(0.0);
  float sum = 0.0;
  for (int i = 0; i < ${PARTS}; i++) {
    float w = exp(-max(part(p, i), 0.0) * mix(26.0, 7.0, u_loose));
    c += u_color[i] * w;
    sum += w;
  }
  return c / max(sum, 1e-4);
}
vec3 normal(vec3 p) {
  vec2 e = vec2(1.0, -1.0) * 0.0022;
  return normalize(e.xyy * field(p + e.xyy) + e.yyx * field(p + e.yyx) + e.yxy * field(p + e.yxy) + e.xxx * field(p + e.xxx));
}
// A plain photo studio: a large soft light above, a narrow strip on the side, a pale floor.
vec3 studio(vec3 d) {
  vec3 c = mix(vec3(0.42, 0.49, 0.47), vec3(0.93, 0.96, 0.95), smoothstep(-0.5, 0.7, d.y));
  float top = smoothstep(0.62, 0.8, d.y) * smoothstep(0.75, 0.35, abs(d.x - 0.1));
  float side = smoothstep(0.1, 0.03, abs(d.x + 0.72)) * smoothstep(0.75, 0.3, abs(d.y - 0.1)) * step(0.0, d.z + 0.6);
  return c + vec3(1.25, 1.22, 1.15) * top + vec3(0.8, 0.86, 0.85) * side;
}
mat3 turn(vec2 a) {
  float cx = cos(a.x), sx = sin(a.x), cy = cos(a.y), sy = sin(a.y);
  return mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy) * mat3(1.0, 0.0, 0.0, 0.0, cx, sx, 0.0, -sx, cx);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y - vec2(u_seat.x, 0.0);
  mat3 r = turn(u_tilt);
  vec3 ro = r * vec3(0.0, -u_seat.y, ${DISTANCE.toFixed(1)});
  vec3 rd = r * normalize(vec3(uv, -${FOCAL.toFixed(1)}));
  vec4 result = vec4(0.0);

  // Skip rays that cannot meet the object.
  float b = dot(ro, rd), c = dot(ro, ro) - 6.6;
  float disc = b * b - c;
  bool hit = false;
  vec3 p;
  if (disc > 0.0) {
    float t = max(-b - sqrt(disc), 0.0), far = -b + sqrt(disc), near = 1.0, nearT = t;
    float pixel = 1.3 / (u_res.y * ${FOCAL.toFixed(1)});
    for (int i = 0; i < 60; i++) {
      p = ro + rd * t;
      float d = field(p);
      if (d / t < near) { near = d / t; nearT = t; }
      if (d < 0.0016) { hit = true; break; }
      t += d * 0.92;
      if (t > far) break;
    }
    // Rays that just miss still colour the pixel in part, which keeps edges smooth.
    float cover = hit ? 1.0 : clamp(1.0 - near / pixel, 0.0, 1.0);
    if (cover > 0.0) {
      p = ro + rd * (hit ? t : nearT);
      hit = true;
      vec3 n = normal(p);
      vec3 base = tint(p);
      vec3 light = normalize(r * vec3(-0.35, 0.85, 0.55));
      float diffuse = clamp(dot(n, light) * 0.5 + 0.5, 0.0, 1.0);
      float thin = smoothstep(0.0, 0.34, field(p + light * 0.34));
      float shade = 0.55 + 0.45 * clamp(field(p + n * 0.16) / 0.16, 0.0, 1.0);
      float rim = pow(1.0 - max(dot(n, -rd), 0.0), 4.0);
      vec3 back = transpose(r) * reflect(rd, n);
      vec3 col = base * (0.34 + 0.86 * diffuse * diffuse) * shade;
      col += base * thin * 0.22;
      col = mix(col, studio(back) * shade, 0.055 + 0.6 * rim);
      vec3 h = normalize(light - rd);
      col += vec3(1.0, 0.98, 0.94) * pow(max(dot(n, h), 0.0), 140.0) * 0.75;
      result = vec4(pow(clamp(col, 0.0, 1.0), vec3(0.88)), 1.0) * cover;
    }
  }
  if (!hit) {
    // Soft contact shadow on the floor.
    vec3 wo = vec3(0.0, -u_seat.y, ${DISTANCE.toFixed(1)}), wd = normalize(vec3(uv, -${FOCAL.toFixed(1)}));
    float floorY = -2.0;
    float t = (floorY - wo.y) / wd.y;
    if (wd.y < 0.0 && t > 0.0) {
      vec2 f = (wo + wd * t).xz;
      float s = 0.0;
      for (int i = 0; i < ${PARTS}; i++) {
        vec2 d = max(abs(f - u_at[i].xz) - u_half[i].xz, 0.0);
        float size = u_at[i].w;
        s += size * exp(-dot(d, d) * 2.2 / (0.12 + size)) * (0.6 - 0.16 * u_at[i].y);
      }
      result = vec4(0.05, 0.13, 0.11, 1.0) * clamp(s * 0.13, 0.0, 0.24);
    }
  }
  gl_FragColor = result;
}`;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const MAX_PIXELS = 720_000;

export interface Liquid {
  /** 0 to 2: Understand, Clarify, Align. */
  setStage(stage: number): void;
  setPointer(x: number, y: number): void;
  setRunning(running: boolean): void;
  dispose(): void;
}

export function createLiquid(canvas: HTMLCanvasElement): Liquid {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0);
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = {
    u_res: { value: new Vector2(1, 1) },
    u_time: { value: 0 },
    u_melt: { value: MELT[0] },
    u_loose: { value: 1 },
    u_seat: { value: new Vector2() },
    u_tilt: { value: new Vector2() },
    u_at: { value: Array.from({ length: PARTS }, () => new Vector4()) },
    u_half: { value: Array.from({ length: PARTS }, () => new Vector3()) },
    u_color: { value: Array.from({ length: PARTS }, () => new Vector3()) },
  };
  const material = new ShaderMaterial({
    uniforms, fragmentShader: FRAGMENT, transparent: true, premultipliedAlpha: true, depthTest: false,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
  });
  const plane = new Mesh(new PlaneGeometry(2, 2), material);
  plane.frustumCulled = false;
  scene.add(plane);

  let stage = 0, time = 0, last = 0, raf = 0, running = false, scale = 1, slow = 0, frames = 0;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(MAX_PIXELS / (w * h))) * scale;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    renderer.getDrawingBufferSize(uniforms.u_res.value);
  };

  const pose = () => {
    const from = Math.min(1, Math.floor(stage));
    const raw = stage - from;
    const a = FORMS[from], b = FORMS[from + 1];
    for (let i = 0; i < PARTS; i++) {
      // Parts leave one after another, so the change travels through the object.
      const delay = (i / PARTS) * 0.35;
      const l = Math.min(1, Math.max(0, (raw - delay) / 0.65));
      const t = l * l * l * (l * (l * 6 - 15) + 10);
      const p = a[i], q = b[i];
      const arc = Math.sin(t * Math.PI);
      const breath = Math.sin(time * 0.8 + i * 1.7) * mix(0.05, 0.012, Math.min(1, stage));
      uniforms.u_at.value[i].set(
        mix(p.at[0], q.at[0], t) + Math.cos(time * 0.5 + i * 2.1) * breath,
        mix(p.at[1], q.at[1], t) + breath,
        mix(p.at[2], q.at[2], t) + arc * 0.5 * (i % 2 ? 1 : -1),
        mix(p.round, q.round, t) * (1 + breath * 0.8),
      );
      uniforms.u_half.value[i].set(mix(p.half[0], q.half[0], t), mix(p.half[1], q.half[1], t), mix(p.half[2], q.half[2], t));
      uniforms.u_color.value[i].set(mix(p.color[0], q.color[0], t), mix(p.color[1], q.color[1], t), mix(p.color[2], q.color[2], t));
    }
    const s = raw * raw * (3 - 2 * raw);
    uniforms.u_melt.value = mix(MELT[from], MELT[from + 1], s) + Math.sin(raw * Math.PI) * 0.12;
    uniforms.u_loose.value = Math.max(0, 1 - stage * 0.75) ** 1.5;
    uniforms.u_seat.value.set(mix(SEAT[from][0], SEAT[from + 1][0], s), mix(SEAT[from][1], SEAT[from + 1][1], s));
    const rest = [0.35, 0, 0.42];
    uniforms.u_tilt.value.set(
      0.1 + pointer.y * 0.16,
      mix(rest[from], rest[from + 1], s) + Math.sin(time * 0.25) * mix(0.18, 0.05, Math.min(1, stage)) + pointer.x * 0.24,
    );
    uniforms.u_time.value = time;
  };

  const frame = (now: number) => {
    raf = 0;
    const real = last ? now - last : 16;
    const dt = Math.min(0.05, real / 1000);
    last = now;
    time += dt;
    const ease = 1 - Math.exp(-dt * 4);
    pointer.x += (pointer.tx - pointer.x) * ease;
    pointer.y += (pointer.ty - pointer.y) * ease;
    pose();
    renderer.render(scene, camera);
    if (++frames > 20 && real < 400) {
      slow = real > 25 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 14 && scale > 0.45) {
        scale = Math.max(0.45, scale * 0.8);
        slow = 0;
        resize();
      }
    }
    if (running) raf = requestAnimationFrame(frame);
  };

  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  resize();

  return {
    setStage: (value) => { stage = Math.min(2, Math.max(0, value)); },
    setPointer: (x, y) => { pointer.tx = x; pointer.ty = y; },
    setRunning: (value) => {
      if (value === running) return;
      running = value;
      last = 0;
      if (running) raf = requestAnimationFrame(frame);
      else cancelAnimationFrame(raf);
    },
    dispose: () => {
      running = false;
      cancelAnimationFrame(raf);
      sizes.disconnect();
      plane.geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
}
