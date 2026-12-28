'use client';

import { useEffect, useRef, type RefObject } from 'react';
import type { FlowConfig } from './config';
import { SAMPLES, traceStrands } from './flowField';

const SHARED = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D u_strands;
uniform vec2 u_res;
uniform float u_time, u_grow, u_flow, u_cursor, u_dpr;
uniform vec4 u_mouse;      // x, y, trailing x, trailing y
uniform vec2 u_press;      // strength now, strength of the trail
uniform vec4 u_quiet;      // text block: left, top, right, bottom
uniform vec3 u_from, u_to;
out vec4 v_color;

float hash(float n) { return fract(sin(n * 91.3458) * 47453.5453); }

vec2 bend(vec2 p, vec2 at, float r) {
  vec2 d = p - at;
  float l = length(d) + 1e-4;
  return (d / l) * r * 0.62 * exp(-(l * l) / (r * r));
}

vec2 place(vec2 p, float order, float id) {
  float loose = 1.0 - order * 0.9;
  float ph = hash(id) * 6.2831;
  p += u_flow * 0.013 * loose * vec2(sin(p.y * 8.0 + u_time * 0.42 + ph), cos(p.x * 6.0 - u_time * 0.36 + ph * 0.5));
  p.y += 0.0016 * order * sin(p.x * 5.0 - u_time * 0.9 + ph);
  p += u_cursor * (bend(p, u_mouse.xy, 0.17) * u_press.x + bend(p, u_mouse.zw, 0.12) * u_press.y * 0.5);
  return p;
}

float quiet(vec2 p) {
  vec2 d = max(max(u_quiet.xy - p, p - u_quiet.zw), 0.0);
  return mix(0.05, 1.0, smoothstep(0.0, 0.16, length(d)));
}

vec4 clip(vec2 p) {
  float aspect = u_res.x / u_res.y;
  return vec4(p.x / aspect * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
}

vec3 tone(float order, float id) {
  return mix(u_from, u_to, smoothstep(0.08, 0.72, order + (hash(id + 3.0) - 0.5) * 0.22));
}
`;

const LINE_VS = `${SHARED}
void main() {
  float id = float(gl_InstanceID);
  vec4 s = texelFetch(u_strands, ivec2(gl_VertexID, gl_InstanceID), 0);
  vec2 p = place(s.xy, s.z, id);
  float depth = hash(id + 11.0);
  float grown = smoothstep(0.0, 0.08, u_grow * 1.1 - float(gl_VertexID) / ${SAMPLES}.0 - depth * 0.1 * (1.0 - u_grow));
  float a = s.w * grown * mix(0.09, 0.44, depth * depth) * mix(1.0, 0.62, s.z) * quiet(p);
  v_color = vec4(tone(s.z, id) * a, a);
  gl_Position = clip(p);
}`;

const DOT_VS = `${SHARED}
uniform float u_lines, u_dots;
void main() {
  float n = float(gl_VertexID);
  float id = floor(hash(n + 0.5) * u_lines);
  float t = fract(hash(n + 7.0) + u_time * (0.012 + hash(n + 19.0) * 0.022)) * ${SAMPLES - 2}.0;
  ivec2 at = ivec2(int(t), int(id));
  vec4 s = mix(texelFetch(u_strands, at, 0), texelFetch(u_strands, at + ivec2(1, 0), 0), fract(t));
  vec2 p = place(s.xy, s.z, id);
  float a = s.w * u_grow * u_grow * mix(0.35, 0.85, hash(n + 31.0)) * quiet(p);
  v_color = vec4(tone(s.z, id) * a, a);
  gl_Position = clip(p);
  gl_PointSize = (1.2 + hash(n + 43.0) * 1.7) * u_dpr;
}`;

const LINE_FS = `#version 300 es
precision mediump float;
in vec4 v_color; out vec4 o;
void main() { o = v_color; }`;

const DOT_FS = `#version 300 es
precision mediump float;
in vec4 v_color; out vec4 o;
void main() { o = v_color * smoothstep(0.5, 0.3, length(gl_PointCoord - 0.5)); }`;

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function build(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram | null {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('Hero artwork could not start:', gl.getProgramInfoLog(program));
    return null;
  }
  return program;
}

interface Props {
  config: FlowConfig;
  /** Strands stay faint behind this element so it is easy to read. */
  quietRef: RefObject<HTMLElement | null>;
}

export function FlowCanvas({ config, quietRef }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const configRef = useRef(config);
  const refreshRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    configRef.current = config;
    refreshRef.current?.();
  }, [config]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    const gl = canvas?.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!canvas || !host || !gl) return; // The hero reads well without the artwork.

    const linePrg = build(gl, LINE_VS, LINE_FS);
    const dotPrg = build(gl, DOT_VS, DOT_FS);
    if (!linePrg || !dotPrg) return;
    const programs = [linePrg, dotPrg];
    const names = ['u_res', 'u_time', 'u_grow', 'u_flow', 'u_cursor', 'u_dpr', 'u_mouse', 'u_press', 'u_quiet', 'u_from', 'u_to', 'u_lines', 'u_dots'] as const;
    const uniforms = programs.map((p) => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)])) as Record<(typeof names)[number], WebGLUniformLocation | null>);
    const texture = gl.createTexture();
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finePointer = window.matchMedia('(pointer: fine)').matches;
    const small = window.innerWidth < 768;
    const mouse = { x: -1, y: -1, tx: -1, ty: -1, lx: -1, ly: -1, press: 0, trail: 0, inside: false };
    const quiet = [0, 0, 0, 0];
    let width = 0, height = 0, dpr = 1, traced = '', lineCount = 0;
    let time = 0, grow = still.matches ? 1 : 0, last = 0, raf = 0, visible = true;
    let quality = 1, slowFrames = 0, frames = 0;

    const measure = () => {
      const box = host.getBoundingClientRect();
      width = Math.max(1, box.width);
      height = Math.max(1, box.height);
      dpr = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75) * (quality < 0.7 ? 0.75 : 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const text = quietRef.current?.getBoundingClientRect();
      if (text) {
        quiet[0] = (text.left - box.left - 60) / height;
        quiet[1] = (text.top - box.top + 6) / height;
        quiet[2] = (text.right - box.left - 30) / height;
        quiet[3] = (text.bottom - box.top + 40) / height;
      }
      const c = configRef.current;
      const max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
      const lines = Math.min(max, Math.round(c.lines * (small ? 0.42 : 1)));
      const aspect = Math.round((width / height) * 100) / 100;
      const key = [c.seed, lines, aspect, c.flow].join();
      if (key !== traced) {
        traced = key;
        lineCount = lines;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, SAMPLES, lines, 0, gl.RGBA, gl.FLOAT, traceStrands(c.seed, lines, aspect, c.flow));
      }
    };

    const draw = () => {
      const c = configRef.current;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const dots = Math.round(lineCount * 0.55 * quality);
      programs.forEach((program, i) => {
        const u = uniforms[i];
        gl.useProgram(program);
        gl.uniform2f(u.u_res, width, height);
        gl.uniform1f(u.u_time, time);
        gl.uniform1f(u.u_grow, 1 - (1 - grow) ** 3);
        gl.uniform1f(u.u_flow, c.flow);
        gl.uniform1f(u.u_cursor, c.cursor);
        gl.uniform1f(u.u_dpr, dpr);
        gl.uniform4f(u.u_mouse, mouse.x, mouse.y, mouse.lx, mouse.ly);
        gl.uniform2f(u.u_press, mouse.press, mouse.trail);
        gl.uniform4f(u.u_quiet, quiet[0], quiet[1], quiet[2], quiet[3]);
        gl.uniform3f(u.u_from, ...rgb(c.from));
        gl.uniform3f(u.u_to, ...rgb(c.to));
        gl.uniform1f(u.u_lines, lineCount);
        if (i === 0) gl.drawArraysInstanced(gl.LINE_STRIP, 0, SAMPLES, Math.round(lineCount * quality));
        else gl.drawArrays(gl.POINTS, 0, dots);
      });
    };

    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      const real = last ? now - last : 16;
      last = now;
      time += dt * configRef.current.speed;
      grow = Math.min(1, grow + dt / 2.6);
      const ease = (rate: number) => 1 - Math.exp(-dt * rate);
      mouse.x += (mouse.tx - mouse.x) * ease(9);
      mouse.y += (mouse.ty - mouse.y) * ease(9);
      mouse.lx += (mouse.tx - mouse.lx) * ease(2.2);
      mouse.ly += (mouse.ty - mouse.ly) * ease(2.2);
      mouse.press += ((mouse.inside ? 1 : 0) - mouse.press) * ease(mouse.inside ? 5 : 1.6);
      mouse.trail += ((mouse.inside ? 1 : 0) - mouse.trail) * ease(1.4);
      draw();
      // Step down gently on slower machines.
      if (++frames > 30 && real < 200) {
        slowFrames = real > 26 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
        if (slowFrames > 24 && quality > 0.4) {
          quality = Math.max(0.4, quality - 0.2);
          slowFrames = 0;
          measure();
        }
      }
      schedule();
    };
    const schedule = () => {
      if (!raf && visible && !document.hidden && !still.matches) raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
    };
    const refresh = () => {
      measure();
      draw();
      schedule();
    };

    const onMove = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      mouse.tx = (e.clientX - box.left) / height;
      mouse.ty = (e.clientY - box.top) / height;
      if (!mouse.inside && mouse.press < 0.05) {
        mouse.x = mouse.lx = mouse.tx;
        mouse.y = mouse.ly = mouse.ty;
      }
      mouse.inside = true;
    };
    const onLeave = () => { mouse.inside = false; };
    const onVisibility = () => (document.hidden ? stop() : schedule());
    const onStill = () => { grow = 1; stop(); draw(); schedule(); };

    refreshRef.current = refresh;
    const sizes = new ResizeObserver(refresh);
    sizes.observe(host);
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) schedule(); else stop();
    });
    seen.observe(host);
    if (finePointer) {
      host.addEventListener('pointermove', onMove);
      host.addEventListener('pointerleave', onLeave);
    }
    document.addEventListener('visibilitychange', onVisibility);
    still.addEventListener('change', onStill);
    void document.fonts?.ready.then(refresh);

    return () => {
      stop();
      refreshRef.current = null;
      sizes.disconnect();
      seen.disconnect();
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      still.removeEventListener('change', onStill);
      gl.deleteTexture(texture);
      gl.deleteVertexArray(vao);
      programs.forEach((p) => gl.deleteProgram(p));
    };
  }, [quietRef]);

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />;
}
