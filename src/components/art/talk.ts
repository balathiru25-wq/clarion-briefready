import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** A conversation as objects. Loose, everybody talks at once. In order, the same bubbles are a list with a tick at the end. */
type Sign = "ask" | "shout" | "lines" | "dots" | "tick";
type Spot = [x: number, y: number];
interface Item { sign: Sign; color: string; size: number; /** Where it floats, as a part of the picture from its middle. */ wide: Spot; tall: Spot; z: number; turn: [number, number, number]; }
export type Cast = "open" | "close";

const PINK = "#ff4f93", BUTTER = "#ffd23f", BLUE = "#3565ff", MINT = "#4fd99a", CREAM = "#fff6e6", INK = "#06281f";
const CASTS: Record<Cast, Item[]> = {
  open: [
    { sign: "ask", color: PINK, size: 1.3, wide: [0.3, 0.16], tall: [0.22, 0.11], z: 0.6, turn: [0.1, -0.5, 0.16] },
    { sign: "lines", color: BUTTER, size: 0.84, wide: [0.42, -0.1], tall: [-0.27, 0.06], z: 0.1, turn: [-0.24, -0.62, -0.2] },
    { sign: "shout", color: BLUE, size: 0.6, wide: [0.23, -0.12], tall: [-0.06, 0.15], z: 0.6, turn: [0.2, 0.42, -0.3] },
    { sign: "dots", color: CREAM, size: 0.7, wide: [0.44, 0.35], tall: [-0.36, 0.17], z: -0.9, turn: [0.34, -0.3, 0.3] },
    { sign: "tick", color: MINT, size: 0.5, wide: [0.325, -0.13], tall: [0.02, 0.02], z: 0.5, turn: [-0.3, 0.3, 0.24] },
    { sign: "ask", color: CREAM, size: 0.44, wide: [0.14, 0.39], tall: [0.44, 0.2], z: -1.6, turn: [0.4, 0.6, -0.4] },
    { sign: "lines", color: PINK, size: 0.4, wide: [0.52, 0.16], tall: [0.46, 0.0], z: -2, turn: [0.5, -0.8, 0.5] },
  ],
  close: [
    { sign: "ask", color: PINK, size: 0.86, wide: [-0.3, 0.32], tall: [-0.3, 0.32], z: 0.6, turn: [0.5, -0.9, 0.5] },
    { sign: "lines", color: BUTTER, size: 0.86, wide: [0.34, 0.12], tall: [0.34, 0.12], z: -0.6, turn: [-0.6, 0.8, -0.5] },
    { sign: "dots", color: CREAM, size: 0.86, wide: [-0.34, -0.14], tall: [-0.34, -0.14], z: 1, turn: [0.6, 0.6, -0.6] },
    { sign: "tick", color: MINT, size: 0.86, wide: [0.26, -0.34], tall: [0.26, -0.34], z: 0, turn: [-0.5, -0.7, 0.6] },
  ],
};
const W = 2, H = 1.36, DEEP = 0.26, EDGE = 0.13;

function bubble() {
  const s = new THREE.Shape(), w = W / 2, h = H / 2, r = 0.46;
  s.moveTo(-w + 0.8, -h);
  s.lineTo(w - r, -h).quadraticCurveTo(w, -h, w, -h + r);
  s.lineTo(w, h - r).quadraticCurveTo(w, h, w - r, h);
  s.lineTo(-w + r, h).quadraticCurveTo(-w, h, -w, h - r);
  s.lineTo(-w, -h - 0.34).quadraticCurveTo(-w + 0.24, -h - 0.02, -w + 0.8, -h);
  const g = new THREE.ExtrudeGeometry(s, { depth: DEEP, bevelEnabled: true, bevelThickness: EDGE, bevelSize: EDGE, bevelSegments: 10, curveSegments: 20 });
  g.translate(0, 0, -DEEP / 2);
  return g;
}

/** The sign on the front, from round rods and balls that stand out a little. */
function sign(kind: Sign, m: THREE.Material) {
  const g = new THREE.Group(), T = 0.105;
  const add = (geo: THREE.BufferGeometry, x: number, y: number, turn = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, 0); o.rotation.z = turn; g.add(o); };
  const rod = (x: number, y: number, long: number, turn = 0) => add(new THREE.CapsuleGeometry(T, long, 8, 18), x, y, turn);
  const ball = (x: number, y: number, r = T * 1.15) => add(new THREE.SphereGeometry(r, 24, 18), x, y);
  if (kind === "ask") {
    const c = new THREE.CatmullRomCurve3([[-0.27, 0.2], [-0.2, 0.39], [0, 0.47], [0.22, 0.38], [0.26, 0.17], [0.12, 0.02], [0.01, -0.1], [0, -0.19]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    add(new THREE.TubeGeometry(c, 60, T, 16), 0, 0);
    ball(-0.27, 0.2, T); ball(0, -0.19, T); ball(0, -0.45, T * 1.2);
  } else if (kind === "shout") { rod(0, 0.16, 0.42); ball(0, -0.4, T * 1.25); }
  else if (kind === "dots") [-0.45, 0, 0.45].forEach((x) => ball(x, 0, 0.145));
  else if (kind === "lines") { rod(0, 0.3, 1, Math.PI / 2); rod(-0.12, 0, 0.76, Math.PI / 2); rod(-0.28, -0.3, 0.44, Math.PI / 2); }
  else { rod(-0.24, -0.1, 0.32, 0.8); rod(0.14, 0.04, 0.72, -0.7); }
  g.scale.z = 0.6;
  g.position.z = DEEP / 2 + EDGE;
  return g;
}

const smooth = (v: number) => { const x = Math.min(1, Math.max(0, v)); return x * x * (3 - 2 * x); };
/** Lands a little too far, then comes back. */
const pop = (v: number) => { const x = Math.min(1, Math.max(0, v)) - 1; return 1 + 2.4 * x * x * x + 1.4 * x * x; };

export interface Talk { resize(width: number, height: number): void; draw(passed: number, clarity: number, pointer: { x: number; y: number; on: boolean }): void; poke(x: number, y: number): void; settle(): void; dispose(): void }

/** Throws when the browser has no WebGL. */
export function talk(canvas: HTMLCanvasElement, cast: Cast): Talk {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  camera.position.z = 13;
  const light = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const around = light.fromScene(room, 0.03);
  scene.environment = around.texture;
  scene.environmentIntensity = 0.55;
  const key = new THREE.DirectionalLight("#fff3de", 2.3);
  key.position.set(-4, 6, 7);
  const rim = new THREE.DirectionalLight("#7effc8", 1.6);
  rim.position.set(6, -3, -4);
  scene.add(key, rim);

  const body = bubble();
  const gloss = (color: string) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 });
  const items = CASTS[cast].map((it) => {
    const group = new THREE.Group();
    const dark = it.color === BLUE || it.color === PINK;
    group.add(new THREE.Mesh(body, gloss(it.color)), sign(it.sign, gloss(dark ? CREAM : INK)));
    scene.add(group);
    return { ...it, group, push: new THREE.Vector2(), speed: new THREE.Vector2(), spin: 0, spinning: 0 };
  });

  let width = 1, height = 1, time = 6, born = 0;
  const span = 2 * camera.position.z * Math.tan((camera.fov * Math.PI) / 360);
  const world = (x: number, y: number) => [(x - 0.5) * span * (width / height), (0.5 - y) * span] as const;
  return {
    resize(w, h) {
      width = w; height = h;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 768 ? 1.5 : 1.75));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    settle() { born = 9; },
    poke(x, y) {
      const [px, py] = world(x, y);
      for (const it of items) if (Math.hypot(it.group.position.x - px, it.group.position.y - py) < it.group.scale.x * 1.1) it.spinning = 11;
    },
    draw(passed, clarity, pointer) {
      const dt = Math.min(0.05, passed / 1000);
      time += dt; born += Math.min(0.3, passed / 1000);
      const wide = width / height > 1, room = span * (width / height);
      const fit = cast === "close" ? Math.min(1, room / 4.6) : wide ? Math.min(1, 0.35 + room / 19) : Math.min(0.72, room / 5);
      const [px, py] = world(pointer.x, pointer.y);
      // The last sheet of a list lies lowest, so the tick always ends it.
      const row = cast === "close" ? 1.42 * fit : 0.92 * fit;
      const listed = cast === "close" ? items : [items[0], items[1], items[2], items[3], items[5], items[6], items[4]];
      items.forEach((it, i) => {
        const place = wide ? it.wide : it.tall, order = listed.indexOf(it);
        const k = smooth(clarity * 1.35 - order * 0.05);
        const x = place[0] * room + Math.sin(time * 0.5 + i * 1.9) * 0.12;
        const y = place[1] * span + Math.sin(time * 0.72 + i * 2.6) * 0.17;
        // On a tall screen the opening has room for two short rows, not for a column.
        const rows = cast === "open" && !wide;
        const homeX = rows ? ((order % 4) - (order < 4 ? 1.5 : 1)) * 0.24 * room : cast === "close" ? (order % 2 ? 0.34 : -0.34) * fit : 0.31 * room;
        const homeY = rows ? (order < 4 ? 0.15 : 0.04) * span : ((listed.length - 1) / 2 - order) * row;
        const cx = x + (homeX - x) * k, cy = y + (homeY - y) * k;
        // It makes room for the pointer and swings back.
        const dx = cx + it.push.x - px, dy = cy + it.push.y - py, far = Math.hypot(dx, dy) || 1;
        const shove = pointer.on ? Math.max(0, 1 - far / 2.3) * 26 : 0;
        it.speed.x += ((dx / far) * shove - it.push.x * 15 - it.speed.x * 4.4) * dt;
        it.speed.y += ((dy / far) * shove - it.push.y * 15 - it.speed.y * 4.4) * dt;
        it.push.x += it.speed.x * dt; it.push.y += it.speed.y * dt;
        it.spin += it.spinning * dt; it.spinning *= Math.exp(-1.5 * dt);
        if (it.spinning < 0.6) { it.spinning = 0; it.spin += (Math.round(it.spin / (2 * Math.PI)) * 2 * Math.PI - it.spin) * Math.min(1, dt * 4); }
        const loose = 1 - k, look = pointer.on ? 0.28 : 0;
        it.group.position.set(cx + it.push.x, cy + it.push.y, it.z * loose);
        it.group.rotation.set(
          it.turn[0] * loose + Math.sin(time * 0.6 + i) * 0.13 * loose - (py / span) * look - it.speed.y * 0.09,
          it.turn[1] * loose + Math.cos(time * 0.5 + i * 1.4) * 0.2 * loose + (px / room) * look + it.speed.x * 0.09 + it.spin - 0.2 * k,
          it.turn[2] * loose + Math.sin(time * 0.43 + i * 2) * 0.06 * loose);
        const size = it.size + ((cast === "close" ? 0.86 : 0.45) - it.size) * k;
        it.group.scale.setScalar(Math.max(0.001, size * fit * pop((born - i * 0.07) / 0.7)));
      });
      renderer.render(scene, camera);
    },
    dispose() {
      scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
      room.dispose(); around.dispose(); light.dispose(); renderer.dispose();
    },
  };
}
