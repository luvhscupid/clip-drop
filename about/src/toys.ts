// Everybody from cast.tsx again, now as toys. One unit is 100 of the flat drawing's, and y goes up.
import {
  BackSide, BoxGeometry, PlaneGeometry, CanvasTexture, CapsuleGeometry, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, FrontSide, Group, LatheGeometry, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Object3D, Path, Plane, ShaderMaterial, Shape, SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3,
  type BufferGeometry, type Material,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export const C = { ink: "#0c1f16", set: "#19c566", tape: "#ffd23f", white: "#ffffff", sky: "#4fc3e8", hill: "#1c7f5c", hot: "#ff5c3d", pink: "#ff7fa6", grey: "#8fa5c0", orange: "#f08a24" };
type V3 = readonly [number, number, number];

// One material for each colour, one shape for each size.
const paints = new Map<string, MeshStandardMaterial>();
export function paint(color: string, more: Partial<{ roughness: number; clip: Plane[]; glow: number }> = {}) {
  const key = color + JSON.stringify([more.roughness, more.glow, !!more.clip]);
  let made = paints.get(key);
  if (!made) {
    made = new MeshStandardMaterial({ color, roughness: more.roughness ?? 0.42, clippingPlanes: more.clip ?? null, clipShadows: true, side: more.clip ? DoubleSide : FrontSide });
    if (more.glow) made.emissive.set(color), (made.emissiveIntensity = more.glow);
    paints.set(key, made);
  }
  return made;
}
const shapes = new Map<string, BufferGeometry>();
const shape = <G extends BufferGeometry>(key: string, make: () => G) => {
  if (!shapes.has(key)) shapes.set(key, make());
  return shapes.get(key) as G;
};
export const forget = () => {
  shapes.forEach((one) => one.dispose());
  paints.forEach((one) => one.dispose());
  shapes.clear();
  paints.clear();
};

let clip: Plane[] | undefined; // while set, everything made is cut at these planes
export const cutWith = <T>(planes: Plane[], make: () => T) => {
  clip = planes;
  const made = make();
  clip = undefined;
  return made;
};
export function part(geometry: BufferGeometry, color: string | Material, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], size: V3 | number = 1) {
  const mesh = new Mesh(geometry, typeof color === "string" ? paint(color, clip ? { clip } : {}) : color);
  mesh.position.set(...at);
  mesh.rotation.set(...turn);
  if (typeof size === "number") mesh.scale.setScalar(size);
  else mesh.scale.set(...size);
  mesh.castShadow = mesh.receiveShadow = !(mesh.material as Material).transparent;
  return mesh;
}
export const group = (...children: Object3D[]) => {
  const made = new Group();
  made.add(...children);
  return made;
};
export const place = <T extends Object3D>(what: T, x: number, y: number, z = 0, size = 1) => {
  what.position.set(x, y, z);
  what.scale.setScalar(size);
  return what;
};
const block = (w: number, h: number, d: number, r = 0.1) => shape(`block ${w} ${h} ${d} ${r}`, () => new RoundedBoxGeometry(w, h, d, 5, Math.min(r, w / 2, h / 2, d / 2)));
const ball = (r: number) => shape(`ball ${r}`, () => new SphereGeometry(r, 28, 20));
const pill = (r: number, l: number) => shape(`pill ${r} ${l}`, () => new CapsuleGeometry(r, l, 6, 14));
const arc = (r: number, thick: number, angle: number) => shape(`arc ${r} ${thick} ${angle}`, () => new TorusGeometry(r, thick, 10, 24, angle));
const tube = (points: V3[], r: number, tight = 0.5) => new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, "catmullrom", tight), points.length * 14, r, 14);
const flat = (draw: Shape, depth: number, bevel = 0) => new ExtrudeGeometry(draw, { depth, curveSegments: 16, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 });
export function rounded(w: number, h: number, r: number, x = -w / 2, y = -h / 2, into: Path = new Shape()) {
  into.moveTo(x + r, y).lineTo(x + w - r, y).absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  into.lineTo(x + w, y + h - r).absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  into.lineTo(x + r, y + h).absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  into.lineTo(x, y + r).absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return into as Shape;
}
// A frame with a hole, for the television and the phone.
export function frame(w: number, h: number, r: number, edge: number, depth: number, hole = r * 0.6) {
  const outer = rounded(w, h, r);
  outer.holes.push(rounded(w - edge * 2, h - edge * 2, hole, undefined, undefined, new Path()));
  return flat(outer, depth, 0.05);
}

// Words, painted with the page's own font.
export function words(text: string, size: number, color: string, extra?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  extra?.(ctx, 512, 128);
  ctx.fillStyle = color;
  ctx.font = `700 ${size}px Archivo, "Arial Black", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 68);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return new MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: DoubleSide });
}

// Glass that costs next to nothing: clear in the middle, white where it curves away.
export const glass = (tint = "#eafff6", body = 0.1) => (side: typeof BackSide | typeof FrontSide) =>
  new ShaderMaterial({
    transparent: true, depthWrite: false, side,
    uniforms: { tint: { value: new Color(tint) }, body: { value: side === BackSide ? body * 0.6 : body } },
    vertexShader: "varying vec3 n; varying vec3 v; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }",
    fragmentShader: `uniform vec3 tint; uniform float body; varying vec3 n; varying vec3 v;
      void main() {
        vec3 m = normalize(n) * (gl_FrontFacing ? 1. : -1.); float rim = pow(1. - abs(dot(m, v)), 2.4);
        float shine = smoothstep(.93, .97, dot(m, normalize(vec3(-.55, .5, .68)))) * .75 + smoothstep(.965, .985, dot(m, normalize(vec3(.62, -.1, .75)))) * .3;
        gl_FragColor = vec4(mix(tint, vec3(1.), clamp(rim + shine, 0., 1.)), clamp(body + rim * .85 + shine, 0., .96));
        #include <colorspace_fragment>
      }`,
  });
const both = (geometry: BufferGeometry, make: ReturnType<typeof glass>) => {
  const back = new Mesh(geometry, make(BackSide));
  const front = new Mesh(geometry, make(FrontSide));
  back.renderOrder = 1;
  front.renderOrder = 3;
  return group(back, front);
};

const eye = (x: number, y: number, z: number, r: number, look: V3 = [0.02, -0.04, 0], inner = 0.5) =>
  group(part(ball(r), C.white, [x, y, z], [0, 0, 0], [1, 1, 0.55]), part(ball(r * inner), C.ink, [x + look[0], y + look[1], z + r * 0.46], [0, 0, 0], [1, 1, 0.5]));
const smile = (x: number, y: number, z: number, r: number, thick: number, angle = Math.PI * 0.72, sad = false) =>
  part(arc(r, thick, angle), C.ink, [x, y, z], [0, 0, (sad ? Math.PI / 2 : -Math.PI / 2) - angle / 2]);

export type Mood = "plain" | "scared" | "shades" | "nap";
export function face(mood: Mood) {
  if (mood === "plain") return group(eye(-0.18, 0.08, 0.2, 0.135), eye(0.18, 0.08, 0.2, 0.135), smile(0, -0.05, 0.25, 0.11, 0.024));
  if (mood === "scared") return group(eye(-0.18, 0.08, 0.2, 0.165, [0.01, -0.07, 0], 0.3), eye(0.18, 0.08, 0.2, 0.165, [0.01, -0.07, 0], 0.3), part(ball(0.09), C.ink, [0, -0.2, 0.22], [0, 0, 0], [0.9, 1.1, 0.5]));
  if (mood === "shades") {
    const lens = shape("lens", () => flat(new Shape().moveTo(-0.16, 0.12).lineTo(0.16, 0.12).quadraticCurveTo(0.16, -0.12, 0, -0.12).quadraticCurveTo(-0.16, -0.12, -0.16, 0.12), 0.05, 0.015));
    return group(
      part(lens, paint(C.ink, { roughness: 0.12 }), [-0.2, 0.05, 0.24]), part(lens, paint(C.ink, { roughness: 0.12 }), [0.2, 0.05, 0.24]), part(pill(0.03, 0.72), C.ink, [0, 0.17, 0.28], [0, 0, Math.PI / 2]),
      part(pill(0.014, 0.07), C.white, [-0.26, 0.1, 0.32], [0, 0, 1.2]), part(pill(0.014, 0.07), C.white, [0.14, 0.1, 0.32], [0, 0, 1.2]), smile(0.02, -0.12, 0.23, 0.11, 0.024, Math.PI * 0.5),
    );
  }
  return group(
    smile(-0.19, 0.08, 0.23, 0.11, 0.026), smile(0.19, 0.08, 0.23, 0.11, 0.026), part(ball(0.055), C.ink, [0, -0.16, 0.22], [0, 0, 0], [1, 1.2, 0.5]),
    part(cap(), C.hot, [-0.16, 0.5, 0], [0, 0, 0.1]), part(pill(0.1, 0.92), C.white, [-0.16, 0.46, 0.04], [0, 0, Math.PI / 2 + 0.06], [1, 1, 1.9]), part(ball(0.13), C.white, [0.5, 0.66, 0.08]),
  );
}
// The nightcap: a cone that falls over to one side.
const cap = () => shape("cap", () => {
  const made = new CylinderGeometry(0.03, 0.5, 1, 20, 14, true).translate(0, 0.5, 0);
  const p = made.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const up = p.getY(i);
    const bend = up * 1.7;
    const r = p.getX(i);
    p.setXYZ(i, 0.42 * (1 - Math.cos(bend)) + r * Math.cos(bend * 0.9), 0.36 * Math.sin(bend) - r * Math.sin(bend * 0.9) * 0.8, p.getZ(i) * 0.42);
  }
  made.computeVertexNormals();
  return made;
});
export const legs = (x = 0.26, y = -0.42, length = 0.2) => group(...[-x, x].flatMap((at) => [part(pill(0.045, length), C.ink, [at, y - length / 2, 0]), part(pill(0.065, 0.14), C.ink, [at + Math.sign(at) * 0.05, y - length - 0.06, 0.05], [0, 0.3 * Math.sign(at), Math.PI / 2])]));

export function clipToy(mood: Mood, feet = false) {
  const hills = shape("hills", () => flat(new Shape().moveTo(-0.63, -0.14).bezierCurveTo(-0.39, 0.1, -0.3, 0.05, -0.15, -0.08).bezierCurveTo(0.05, -0.22, 0.1, 0.0, 0.25, -0.04).bezierCurveTo(0.4, -0.08, 0.5, -0.02, 0.63, -0.06).lineTo(0.63, -0.3).quadraticCurveTo(0.63, -0.36, 0.56, -0.36).lineTo(-0.56, -0.36).quadraticCurveTo(-0.63, -0.36, -0.63, -0.3).closePath(), 0.05, 0.01));
  const looks = face(mood);
  const made = group(part(block(1.44, 0.94, 0.34, 0.14), C.ink, [0, 0.02, 0]), part(block(1.26, 0.76, 0.06, 0.03), C.sky, [0, 0.02, 0.16]), part(hills, C.hill, [0, 0.02, 0.17]), part(ball(0.09), C.tape, [0.43, 0.22, 0.2], [0, 0, 0], [1, 1, 0.5]), looks);
  if (feet) made.add(legs());
  return made;
}
export const tallToy = () => group(part(block(0.98, 1.88, 0.34, 0.14), C.ink, [0, -0.02, 0]), part(block(0.8, 1.7, 0.06, 0.03), C.sky, [0, -0.02, 0.16]), part(block(0.8, 0.6, 0.08, 0.04), C.hill, [0, -0.56, 0.17]), part(ball(0.09), C.tape, [0.22, 0.62, 0.2], [0, 0, 0], [1, 1, 0.5]), place(face("plain"), 0, 0.18), legs(0.17, -0.95));

export function jarToy() {
  const profile: [number, number][] = [[0, -1.16], [0.5, -1.16], [0.8, -1.13], [1.02, -1.0], [1.13, -0.76], [1.15, -0.4], [1.15, 0], [1.15, 0.36], [1.1, 0.66], [0.99, 0.88], [0.89, 1.02], [0.86, 1.12], [0.86, 1.22]];
  const curve = new CatmullRomCurve3(profile.map(([x, y]) => new Vector3(x, y, 0)), false, "catmullrom", 0.5).getPoints(72).map(({ x, y }) => new Vector2(Math.max(0, x), y));
  const front = (x: number) => Math.sqrt(1.15 ** 2 - x ** 2);
  const label = part(new CylinderGeometry(1.165, 1.165, 0.4, 24, 1, true, -0.85, 1.7), words("clip-drop", 78, C.ink), [0, -0.6, 0]);
  label.renderOrder = 4;
  return group(
    both(new LatheGeometry(curve, 48), glass()), part(shape("lip", () => new TorusGeometry(0.88, 0.06, 12, 48)), paint(C.white, { roughness: 0.2 }), [0, 1.22, 0], [Math.PI / 2, 0, 0]),
    part(ball(0.125), C.ink, [-0.36, 0.24, front(0.36)], [0, -0.32, 0], [1, 1, 0.5]), part(ball(0.125), C.ink, [0.36, 0.24, front(0.36)], [0, 0.32, 0], [1, 1, 0.5]), smile(0, 0.1, 1.15, 0.22, 0.036, Math.PI * 0.7),
    label, ...[[-0.72, 0.5], [0.72, 0.5], [0, -0.8]].map(([x, z]) => part(pill(0.09, 0.14), C.ink, [x, -1.24, z])),
  );
}
export const pipeToy = () => both(shape("pipe", () => new CylinderGeometry(0.28, 0.28, 1, 32, 1, true)), glass("#d9f5ea", 0.22));
export const elbowToy = () => {
  const round = Array.from({ length: 9 }, (_, i) => [5.12 + 0.6 * Math.sin((i / 8) * (Math.PI / 2)), -5.8 + 0.6 * Math.cos((i / 8) * (Math.PI / 2)), 0] as const);
  return both(tube([[4.06, -5.2, 0], [4.4, -5.2, 0], [4.8, -5.2, 0], ...round, [5.72, -6.1, 0]], 0.28, 0.5), glass("#d9f5ea", 0.22));
};
export const spoutToy = () => group(both(tube([[2.62, 0, 0], [2.3, 0, 0], [1.96, 0, 0]], 0.28), glass("#d9f5ea", 0.22)), part(shape("ring", () => new TorusGeometry(0.31, 0.06, 12, 28)), C.ink, [1.92, 0, 0], [0, Math.PI / 2, 0]));
export const ringToy = () => part(shape("ring", () => new TorusGeometry(0.31, 0.06, 12, 28)), C.ink, [0, 0, 0], [Math.PI / 2, 0, 0]);
export const tapeToy = (w: number, h: number, d = 0.05) => part(block(w, h, d, 0.02), paint(C.tape, { roughness: 0.6 }));
export const poleToy = (color: string) => part(pill(0.07, 14), color, [6.9, 1.35, -0.1], [0, 0, -Math.PI / 2 + 0.17]);

export const bedToy = () => group(
  part(tube([[-2.5, -1.5, 0.9], [-2.5, 0.55, 0.9], [-2.5, 1.0, 0.5], [-2.5, 1.0, -0.5], [-2.5, 0.55, -0.9], [-2.5, -1.5, -0.9]], 0.1, 0.25), C.ink), part(tube([[2.5, -1.5, 0.9], [2.5, -0.3, 0.9], [2.5, -0.05, 0.6], [2.5, -0.05, -0.6], [2.5, -0.3, -0.9], [2.5, -1.5, -0.9]], 0.1, 0.25), C.ink),
  part(block(4.9, 0.62, 1.8, 0.2), paint(C.white, { roughness: 0.8 }), [0, -0.9, 0]), part(block(4.9, 0.16, 1.7, 0.06), C.ink, [0, -1.26, 0]), part(block(1.5, 0.55, 1.3, 0.27), paint("#e9f6ff", { roughness: 0.85 }), [-1.45, -0.42, -0.05], [0, 0, 0.12]),
);
export function quiltToy() {
  const soft = (w: number, h: number, d: number, puff: number) => {
    const made = new BoxGeometry(w, h, d, 44, 12, 18);
    const p = made.getAttribute("position");
    const v = new Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const near = new Vector3(Math.max(-w / 2 + 0.2, Math.min(w / 2 - 0.2, v.x)), Math.max(-h / 2 + 0.2, Math.min(h / 2 - 0.2, v.y)), Math.max(-d / 2 + 0.2, Math.min(d / 2 - 0.2, v.z)));
      const out = v.clone().sub(near).normalize();
      v.copy(near).addScaledVector(out, 0.2 + puff * Math.abs(Math.sin(v.x * 3.9) * Math.sin(v.y * 3.1 + v.z * 3.1 + 0.6)));
      if (v.y > 0) v.y += 0.05 * Math.sin(v.x * 3.9);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    made.computeVertexNormals();
    return made;
  };
  const cloth = (color: string) => paint(color, { roughness: 0.9 });
  return group(part(soft(4, 1.3, 2.1, 0.09), cloth(C.tape), [0, 0.65, 0]), part(soft(4.12, 0.42, 2.2, 0.03), cloth(C.white), [0, 1.24, 0]), ...([[-1.2, 0.72], [-0.1, 0.36], [1.05, 0.76], [1.5, 0.3], [-1.35, 0.24]] as const).map(([x, y]) => part(pill(0.05, 0.3), C.hot, [x, y, 1.13], [0, 0, Math.PI / 2])));
}
export function lampToy() {
  const bulb = new MeshBasicMaterial({ color: "#fff6cf" });
  const shade = shape("shade", () => new LatheGeometry([[0.1, 0.05], [0.34, -0.04], [0.5, -0.24], [0.56, -0.46]].map(([x, y]) => new Vector2(x, y)), 32));
  const beam = new MeshBasicMaterial({ color: "#fff6cf", transparent: true, opacity: 0.32, depthWrite: false });
  const cone = part(new CylinderGeometry(0.5, 1.15, 3.7, 32, 1, true), beam, [0, -2.35, 0]);
  cone.renderOrder = 2;
  const inside = paint(C.ink).clone();
  inside.side = DoubleSide;
  return { all: group(part(pill(0.05, 4.1), C.ink, [0, -2.1, 0]), part(shape("foot", () => new CylinderGeometry(0.5, 0.56, 0.1, 32)), C.ink, [0, -4.2, 0]), part(shade, inside), part(ball(0.16), bulb, [0, -0.42, 0]), cone), bulb, cone };
}
export const zToy = () => group(part(block(0.44, 0.11, 0.12, 0.04), C.white, [0, 0.2, 0]), part(block(0.5, 0.11, 0.12, 0.04), C.white, [0, 0, 0], [0, 0, 0.72]), part(block(0.44, 0.11, 0.12, 0.04), C.white, [0, -0.2, 0]));

export function tvToy() {
  const bar = part(block(4, 0.12, 0.08, 0.04), paint(C.hot, { glow: 0.5 }), [0, 0, 0]);
  bar.position.x = 2;
  const play = place(group(bar), -2, -1.66, 1.14);
  const spot = new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.2, depthWrite: false, side: DoubleSide });
  const beam = part(new CylinderGeometry(0.12, 1.5, 2.95, 32, 1, true), spot, [0, 0.15, 0.1]);
  beam.renderOrder = 2;
  const shell = frame(5.4, 3.94, 0.44, 0.3, 1.9, 0.24);
  return {
    all: group(
      part(shell, C.ink, [0, -0.03, -0.9]), part(block(5.2, 3.7, 0.12, 0.05), C.pink, [0, 0, -0.86]), part(block(5.0, 0.62, 0.3, 0.1), C.ink, [0, -1.66, 0.9]), part(block(4.86, 0.16, 1.7, 0.03), "#d9486f", [0, -1.32, -0.05]),
      part(shape("spot", () => new CylinderGeometry(1.5, 1.5, 0.04, 40)), paint("#ffd3de"), [0, -1.22, 0.1], [0, 0, 0], [1, 1, 0.5]), beam, part(block(4.02, 0.08, 0.06, 0.03), "#4a5b52", [0, -1.66, 1.09]), play,
      part(pill(0.06, 1), C.ink, [-0.75, 2.3, 0], [0, 0, 0.72]), part(pill(0.06, 1), C.ink, [0.75, 2.3, 0], [0, 0, -0.66]), part(ball(0.15), C.hot, [-1.12, 2.72, 0]), part(ball(0.15), C.hot, [1.1, 2.74, 0]),
      part(pill(0.08, 0.5), C.ink, [-1.4, -2.25, 0.4], [0, 0, -0.55]), part(pill(0.08, 0.5), C.ink, [1.4, -2.25, 0.4], [0, 0, 0.55]),
    ),
    play,
  };
}
// A glove on an arm. The arm grows out of the side of the television.
export const mittToy = () => {
  const arm = part(block(1, 0.5, 0.5, 0.05), C.hot);
  return { all: group(part(block(0.8, 1.6, 1.0, 0.24), C.ink), part(pill(0.17, 0.3), C.ink, [0.05, 0.62, 0.5], [0.7, 0, 0])), arm };
};

export function filmToy() {
  const hills = flat(new Shape().moveTo(-0.5, -3.3).lineTo(0, -3.5).bezierCurveTo(1.2, -2.6, 1.9, -3.1, 2.5, -3.2).bezierCurveTo(3.3, -3.35, 4.2, -3.3, 5.1, -3.4).bezierCurveTo(6, -3.5, 6.4, -2.7, 7.3, -3.3).bezierCurveTo(8.2, -3.7, 8.9, -3.2, 9.6, -3.0).lineTo(10.1, -2.9).lineTo(10.1, -5.2).lineTo(-0.5, -5.2).closePath(), 0.25, 0.04);
  const cow = group(
    part(block(1.16, 0.62, 0.6, 0.28), C.white), ...[[-0.4, 0.2], [-0.18, -0.2], [0.2, 0.2], [0.4, -0.2]].map(([x, z]) => part(pill(0.07, 0.24), C.white, [x, -0.38, z])), part(ball(0.2), C.ink, [-0.12, 0.17, 0.2], [0, 0, 0], [1, 0.8, 0.7]), part(ball(0.18), C.ink, [0.34, -0.12, 0.22], [0, 0, 0], [1, 0.8, 0.6]),
    part(block(0.5, 0.48, 0.46, 0.18), C.white, [0.72, 0.34, 0]), part(block(0.44, 0.2, 0.4, 0.09), "#ffb0b8", [0.84, 0.2, 0.05]), part(ball(0.055), C.ink, [0.66, 0.42, 0.23]), part(ball(0.055), C.ink, [0.86, 0.42, 0.23]),
    part(pill(0.04, 0.1), "#ffd9a0", [0.52, 0.64, 0], [0, 0, 0.6]), part(pill(0.04, 0.1), "#ffd9a0", [0.92, 0.64, 0], [0, 0, -0.6]), part(tube([[-0.56, 0.1, 0], [-0.78, 0.0, 0], [-0.78, -0.24, 0]], 0.035), C.white),
  );
  const cat = group(
    part(block(1.7, 0.1, 0.5, 0.05), C.hot, [0.02, -0.72, 0]), part(block(0.36, 0.1, 0.5, 0.05), C.hot, [0.92, -0.65, 0], [0, 0, 0.5]), ...[-0.46, 0.4].flatMap((x) => [part(ball(0.13), C.white, [x, -0.88, 0.16], [0, 0, 0], [1, 1, 0.6]), part(ball(0.13), C.white, [x, -0.88, -0.16], [0, 0, 0], [1, 1, 0.6])]),
    part(block(1.12, 0.66, 0.6, 0.3), C.orange, [-0.06, 0, 0]), ...[-0.34, 0.26].map((x) => part(pill(0.1, 0.36), C.orange, [x, -0.42, 0.12])), ...[-0.34, -0.14, 0.06].map((x) => part(arc(0.33, 0.045, Math.PI * 0.8), "#b85a10", [x, -0.02, 0], [Math.PI * 0.1, Math.PI / 2, 0])),
    part(tube([[-0.56, 0.05, 0], [-0.96, 0.2, 0], [-0.98, 0.66, 0]], 0.08), C.orange), part(ball(0.42), C.orange, [0.6, 0.62, 0.05], [0, 0, 0], [1, 1, 0.85]), ...[0.34, 0.86].map((x) => part(shape("ear", () => new CylinderGeometry(0.01, 0.16, 0.34, 4)), C.orange, [x, 1.02, 0.05], [0, 0.7, x < 0.6 ? 0.25 : -0.25])),
    place(face("shades"), 0.62, 0.62, 0.18, 0.9),
  );
  const duck = group(
    part(ball(0.5), "#fff6d8", [0, 0, 0], [0, 0, 0.1], [1.12, 0.74, 0.8]), part(pill(0.1, 0.24), "#fff6d8", [-0.6, 0.18, 0], [0, 0, 0.6]), part(ball(0.32), "#fff6d8", [0.34, 0.46, 0]), part(block(0.42, 0.14, 0.26, 0.07), "#ff7a2e", [0.76, 0.42, 0]), part(ball(0.06), C.ink, [0.44, 0.54, 0.27]), part(arc(0.24, 0.035, Math.PI * 0.8), "#dcc894", [0.02, 0.06, 0.4], [0, 0, Math.PI * 1.1]),
    ...[-0.12, 0.16].flatMap((x) => [part(pill(0.04, 0.2), "#ff7a2e", [x, -0.5, 0]), part(block(0.24, 0.05, 0.2, 0.02), "#ff7a2e", [x + 0.05, -0.66, 0.04])]),
  );
  const dish = new LatheGeometry([[0, 0.22], [0.5, 0.2], [1.06, 0.06], [1.16, 0], [1.0, -0.12], [0.6, -0.3], [0, -0.34]].map(([x, y]) => new Vector2(x, y)).reverse(), 40);
  const ray = new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.45, depthWrite: false, side: DoubleSide, clippingPlanes: clip });
  const beam = part(new CylinderGeometry(0.75, 1.5, 2.4, 32, 1, true), ray, [1.6, -2.95, 0], [0, 0, 0], [1, 1, 0.5]);
  beam.renderOrder = 2;
  const ufo = group(part(dish, "#e4eef5", [0, 0, 0], [0, 0, 0], [1, 1, 0.55]), part(ball(0.56), C.pink, [0, 0.2, 0], [0, 0, 0], [1, 0.95, 0.6]), ...[-0.62, 0, 0.62].map((x) => part(ball(0.08), x ? C.tape : C.hot, [x, -0.16, 0.5 - Math.abs(x) * 0.18])));
  return {
    all: group(part(block(10.6, 5.4, 0.12, 0.05), "#7fd6ff", [4.8, -2.7, -0.75]), part(ball(1.18), C.tape, [5.2, -2.9, -0.62], [0, 0, 0], [1, 1, 0.12]), part(hills, C.hill, [0, 0, -0.62]), part(block(10.6, 1.2, 1.3, 0.05), C.ink, [4.8, -4.8, 0]), part(block(10.6, 0.14, 1.34, 0.04), C.set, [4.8, -4.22, 0]), beam, place(ufo, 1.6, -1.44), place(cow, 1.55, -2.85), place(cat, 4.9, -3.2, 0.1), place(duck, 8.1, -3.72, 0.1)),
    cow, cat, ufo,
  };
}

const plate = (text: string, w = 1.7) => {
  const made = new Mesh(shape(`plate ${w}`, () => new PlaneGeometry(w, w / 4)), words(text, 74, C.ink));
  made.renderOrder = 4;
  return made;
};
export const crateToy = (name: string, color: string, mood: "flat" | "happy" | "sad") => {
  const label = plate(name);
  label.position.set(0, -0.55, 1.02);
  return group(part(block(2, 1.8, 2, 0.16), color), part(ball(0.12), C.ink, [-0.3, 0.26, 1], [0, 0, 0], [1, 1, 0.5]), part(ball(0.12), C.ink, [0.3, 0.26, 1], [0, 0, 0], [1, 1, 0.5]), mood === "flat" ? part(pill(0.045, 0.24), C.ink, [0, -0.1, 1.02], [0, 0, Math.PI / 2]) : smile(0, mood === "sad" ? -0.24 : 0.04, 1.02, 0.17, 0.045, Math.PI * 0.7, mood === "sad"), label);
};

// The team. Each stands on y = 0.
export const brainToy = () => group(
  ...([[0, 1.02, 0, 0.6], [-0.5, 0.74, 0, 0.46], [0.5, 0.74, 0, 0.46], [-0.34, 1.22, 0.02, 0.42], [0.36, 1.22, 0.02, 0.42], [-0.3, 0.48, 0.05, 0.4], [0.3, 0.48, 0.05, 0.4], [0, 1.42, 0, 0.36], [0, 0.6, 0.12, 0.5]] as const).map(([x, y, z, r]) => part(ball(r), C.white, [x, y, z], [0, 0, 0], [1, 1, 0.82])),
  part(tube([[0, 1.74, 0.16], [-0.1, 1.5, 0.36], [0.1, 1.32, 0.5], [0, 1.14, 0.54]], 0.045), C.pink), part(tube([[-0.72, 1.2, 0.24], [-0.5, 1.26, 0.38], [-0.4, 1.06, 0.44]], 0.045), C.pink), part(tube([[0.72, 1.2, 0.24], [0.5, 1.26, 0.38], [0.4, 1.06, 0.44]], 0.045), C.pink),
  ...[-0.27, 0.27].flatMap((x) => [part(ball(0.2), C.white, [x, 0.76, 0.52], [0, 0, 0], [1, 1, 0.5]), part(arc(0.21, 0.045, Math.PI * 2), C.ink, [x, 0.76, 0.58]), part(ball(0.08), C.ink, [x + 0.03, 0.76, 0.62], [0, 0, 0], [1, 1, 0.5])]), part(pill(0.03, 0.08), C.ink, [0, 0.76, 0.6], [0, 0, Math.PI / 2]), part(pill(0.035, 0.16), C.ink, [0, 0.42, 0.6], [0, 0, Math.PI / 2]),
);
export const workToy = () => group(
  part(block(1.28, 1.05, 0.95, 0.24), C.sky, [0, 0.56, 0]), part(shape("hat", () => new SphereGeometry(0.68, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2)), C.tape, [0, 1.02, 0], [0, 0, 0], [1, 0.82, 0.86]), part(shape("brim", () => new CylinderGeometry(0.84, 0.84, 0.11, 36)), C.tape, [0, 1.02, 0.06], [0, 0, 0], [1, 1, 0.9]), part(pill(0.07, 0.9), "#f2b800", [0, 1.54, 0], [Math.PI / 2, 0, 0], [1, 1, 0.8]),
  part(ball(0.09), C.ink, [-0.22, 0.68, 0.47], [0, 0, 0], [1, 1, 0.5]), part(ball(0.09), C.ink, [0.22, 0.68, 0.47], [0, 0, 0], [1, 1, 0.5]), smile(0, 0.5, 0.48, 0.18, 0.036, Math.PI * 0.64), part(pill(0.07, 0.3), C.ink, [-0.74, 0.36, 0.1], [0, 0, -0.7]), part(pill(0.07, 0.36), C.ink, [0.76, 0.5, 0.1], [0, 0, -0.62]),
  part(pill(0.045, 0.5), "#b85a10", [0.98, 0.86, 0.14], [0, 0, -0.3]), part(block(0.42, 0.2, 0.2, 0.05), paint("#dfe8ee", { roughness: 0.2 }), [1.07, 1.14, 0.14], [0, 0, -0.3]),
);
export const testToy = (happy = false) => group(
  part(shape("rim", () => new TorusGeometry(0.62, 0.12, 16, 48)), C.ink, [-0.04, 0.96, 0]), part(shape("disc", () => new CylinderGeometry(0.6, 0.6, 0.1, 48)), C.white, [-0.04, 0.96, 0], [Math.PI / 2, 0, 0]), part(pill(0.13, 0.5), C.ink, [0.66, 0.24, 0], [0, 0, 0.8]),
  part(ball(0.09), C.ink, [-0.24, 0.96, 0.06], [0, 0, 0], [1, 1, 0.5]), part(ball(0.09), C.ink, [0.18, 0.96, 0.06], [0, 0, 0], [1, 1, 0.5]), part(pill(0.04, 0.22), C.ink, [-0.27, 1.2, 0.07], [0, 0, happy ? 1.75 : 1.2]), part(pill(0.04, 0.18), C.ink, [0.2, 1.2, 0.07], [0, 0, happy ? 1.4 : 1.75]),
  happy ? smile(-0.03, 0.78, 0.07, 0.19, 0.036) : smile(-0.03, 0.56, 0.07, 0.17, 0.036, Math.PI * 0.6, true),
);
const paper = () => group(part(block(1.06, 1.32, 0.09, 0.05), C.white, [0, 0.66, 0]), part(pill(0.03, 0.44), C.ink, [-0.06, 0.98, 0.06], [0, 0, Math.PI / 2]), part(pill(0.03, 0.56), C.ink, [0, 0.72, 0.06], [0, 0, Math.PI / 2]), part(pill(0.03, 0.34), C.ink, [-0.1, 0.46, 0.06], [0, 0, Math.PI / 2]));
const parcel = (color: string) => group(part(block(1.24, 0.92, 1, 0.1), color, [0, 0.46, 0]), part(block(1.32, 0.3, 1.08, 0.08), color, [0, 1.0, 0]));
export const parcelToys = () => {
  const flag = shape("flag", () => flat(new Shape().moveTo(0, 0).lineTo(0.62, 0).lineTo(0.46, -0.2).lineTo(0.62, -0.4).lineTo(0, -0.4).closePath(), 0.05, 0.01));
  const cross = [0.75, -0.75].map((turn) => part(pill(0.08, 0.6), C.hot, [0, 0.44, 0.52], [0, 0, turn]));
  return [
    paper(), group(paper(), part(pill(0.04, 0.95), C.ink, [0.32, 0.86, 0.1]), part(flag, C.hot, [0.34, 1.32, 0.08])), parcel("#f3b56b"), group(parcel("#f3b56b"), ...cross),
    group(parcel(C.tape), part(tube([[-0.22, 0.42, 0.52], [-0.05, 0.26, 0.54], [0.28, 0.64, 0.52]], 0.055, 0.1), C.ink), part(ball(0.24), C.hot, [-0.26, 1.3, 0], [0, 0, 0.4], [1.2, 0.75, 0.6]), part(ball(0.24), C.hot, [0.26, 1.3, 0], [0, 0, -0.4], [1.2, 0.75, 0.6]), part(ball(0.11), C.hot, [0, 1.24, 0.06])),
  ];
};
export const treadToy = () => part(block(1.3, 0.05, 0.42, 0.02), C.tape);
