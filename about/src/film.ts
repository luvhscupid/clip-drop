// The page's scenes as a real 3D dollhouse. A file of its own, loaded after the page is there. It draws only when the scroll has
// moved something, so a page that stands still costs nothing. Without it the drawings from cast.tsx play the same film.
import {
  BoxGeometry, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry, PMREMGenerator, Scene, ShadowMaterial, Vector3, WebGLRenderer,
  type Object3D,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { gsap as Gsap } from "gsap";
import { drawers, levels } from "./things";
import { END, FLOORS, MOVES } from "./times";
import {
  bedToy, C, cabinetToy, cassetteToy, clipToy, crateToy, cutWith, elbowToy, face, filmToy, forget, frame, group, jarToy, lampToy, legs, meterToy, mittToy, paint, part, phoneToy, pipeToy, place, poleToy, quiltToy, ringToy, speakerToy, spoutToy, tallToy, tapeToy, tvToy, zToy,
} from "./toys";

type Takes = Record<string, gsap.core.Timeline | undefined>;
type Look = { width: number; height: number; x: number; y: number; eyeX: number; eyeY: number };
// A stage stands behind a part of the page. One unit is 100 CSS pixels, from the top left corner of that part, y going up, so
// what stands at z = 0 is exactly where the drawing was.
type Stage = { name: string; host: HTMLElement; scene: Scene; flow?: HTMLCanvasElement; lay: () => void; look: (time: number) => Look; last: number };

const U = 100;
const LINE = 0.22; // how thick the storeys are
const flash = (hex: string) => { const { r, g, b } = new Color(hex); return { r, g, b }; };

export function start({ gsap, takes, onStop, force }: { gsap: typeof Gsap; takes: Takes; onStop: () => void; force: boolean }) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.className = "stage";
  const gl = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power", failIfMajorPerformanceCaveat: !force });
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = PCFShadowMap;
  gl.localClippingEnabled = true;
  const air = new PMREMGenerator(gl);
  const room = new RoomEnvironment();
  const sky = air.fromScene(room, 0.04).texture;
  room.dispose();
  const camera = new PerspectiveCamera();
  const paper = getComputedStyle(document.documentElement).getPropertyValue("--color-paper").trim() || "#ffffff";

  const open = () => {
    const scene = new Scene();
    scene.environment = sky;
    scene.environmentIntensity = 0.4;
    const sun = new DirectionalLight("#fff6e8", 1.9);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(innerWidth > 899 ? 2048 : 1024);
    sun.shadow.radius = 5;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    scene.add(new HemisphereLight("#ffffff", "#a8c4b6", 0.75), sun, sun.target);
    scene.userData.sun = sun;
    return scene;
  };
  // A flat colour that stays exactly the page's own, with only the shadows added on top.
  const plain = (color: string) => new MeshBasicMaterial({ color });
  const dim = new ShadowMaterial({ opacity: 0.24, color: "#04140c" });
  const sheet = new PlaneGeometry();
  const surface = (material: MeshBasicMaterial, lying = false) => {
    const lit = new Mesh(sheet, material);
    const shade = new Mesh(sheet, dim);
    shade.receiveShadow = true;
    shade.position.z = 0.004;
    const made = group(lit, shade);
    made.userData.shade = shade;
    if (lying) made.rotation.x = -Math.PI / 2;
    return made;
  };
  const from = (o: Object3D) => ({ x: o.position.x, y: o.position.y });

  /* ---- The film: five floors ---- */
  function film(): Stage {
    const host = document.querySelector<HTMLElement>(".shot")!;
    const floors = [...host.querySelectorAll<HTMLElement>(".floor")];
    const scene = open();
    const tl = gsap.timeline({ paused: true, defaults: { ease: "none" } });
    const walls = ["#19c566", "#ff9fbd", "#ffd23f", paper, "#ff7a5c"].map(plain);
    const grounds = ["#14a856", "#e97f9f", "#ecb91c", "#e4e2d6", "#e2603f"].map(plain);
    const rooms = walls.map((wall, i) => {
      const back = surface(wall);
      const ground = surface(grounds[i], true);
      const over = new Mesh(sheet, grounds[i]);
      over.rotation.x = Math.PI / 2;
      over.visible = i > 0;
      const slab = new Mesh(new BoxGeometry(), plain(C.ink));
      const things = new Group();
      scene.add(back, ground, over, slab, things);
      return { back, ground, over, slab, things, travellers: [] as Object3D[], top: 0 };
    });
    const [roof, bed, studio, crop, base] = rooms.map(({ things }) => things);
    const mini = (kind: number) => place(kind === 2 ? tallToy() : clipToy(kind ? "shades" : "nap"), 5.72, 20, 0, 0.27);
    const travel = (floor: number, kind: number, at: number, time = 0.8) => {
      const one = mini(kind);
      rooms[floor].travellers.push(one);
      rooms[floor].things.add(one);
      tl.fromTo(one.position, { y: 7 }, { y: -17, duration: time, ease: "power1.in" }, at).fromTo(one.rotation, { z: 0.25 }, { z: -0.4, y: 1.2, duration: time }, at);
    };

    // Roof
    const star = place(clipToy("plain"), 3, -0.92);
    const calm = star.children[4];
    const scared = face("scared");
    scared.visible = false;
    star.add(scared);
    const strip = group(place(tapeToy(0.56, 0.62, 0.05), -0.27, -0.3, 0.2));
    place(strip, 3.32, 0.02);
    const jar = place(group(place(jarToy(), 0, 1.44)), 3, -6);
    roof.add(poleAt(), star, strip, jar, elbowToy(), place(ringToy(), 5.72, -5.98));
    const ring = group(ringToy());
    ring.rotation.z = Math.PI / 2;
    roof.add(place(ring, 4.04, -5.2));
    tl.to(strip.rotation, { z: -1.2, duration: 0.14, ease: "power1.in" }, 0.04).to(star.rotation, { z: -0.26, duration: 0.12, ease: "power1.in" }, 0.06)
      .set(calm, { visible: false }, 0.1).set(scared, { visible: true }, 0.1)
      .to(star.position, { y: -4.3, duration: 0.28, ease: "power2.in" }, 0.2).to(star.rotation, { z: 0.14, x: 0.5, duration: 0.28 }, 0.2).to(star.scale, { x: 0.62, y: 0.62, z: 0.62, duration: 0.16 }, 0.3)
      .to(strip.position, { x: 1.1, y: -5.93, z: 0.9, duration: 0.4, ease: "power1.in" }, 0.34).to(strip.rotation, { x: -Math.PI / 2, y: 0, z: -4.2, duration: 0.4 }, 0.34)
      .to(jar.scale, { keyframes: [{ x: 1.14, y: 0.86, z: 1.14 }, { x: 0.92, y: 1.1, z: 0.92 }, { x: 1.08, y: 0.94, z: 1.08 }, { x: 0.96, y: 1.05, z: 0.96 }, { x: 1, y: 1, z: 1 }], duration: 0.45 }, 0.48)
      .to(star.rotation, { y: Math.PI * 2, z: 3, duration: 0.3 }, 0.5).to(star.scale, { x: 0.2, y: 0.2, z: 0.2, duration: 0.3 }, 0.5).set(star, { visible: false }, 0.8);
    [0, 1, 2].forEach((kind) => {
      const one = place(mini(kind), 3, -5.2, 0, 0.27);
      one.visible = false;
      rooms[0].travellers.push(one);
      roof.add(one);
      const at = 0.76 + kind * 0.1;
      tl.fromTo(one.position, { x: 3, y: -5.2 }, { x: 5.72, duration: 0.2 }, at + 0.02).to(one.position, { y: -17, duration: 0.62, ease: "power1.in" }, at + 0.22).set(one.userData, { on: true }, at);
      one.userData.on = false;
    });

    // Bedroom
    let at: number = FLOORS[1][0];
    const pipes = [0, 1].map(() => place(pipeToy(), 5.72, 0));
    const pipe = (n: number) => group(pipes[n], place(ringToy(), 5.72, -5.98), place(spoutToy(), 3.1, -0.66));
    const sleeper = place(clipToy("nap"), 1.55, -3.36, 0.1);
    const quilt = place(quiltToy(), 2.76, -5.1);
    const lamp = lampToy();
    const zs = [[2.75, -2.85, 0.5], [3.2, -2.35, 0.72], [3.75, -1.7, 1]].map(([x, y, size]) => place(zToy(), x, y, 0.4, size));
    travel(1, 1, at - 0.3);
    travel(1, 2, at - 0.18);
    bed.add(pipe(0), place(bedToy(), 2.7, -4.5), sleeper, quilt, place(lamp.all, 4.5, -1.75, -1.35), ...zs);
    const lie = { ...from(sleeper) };
    tl.fromTo(sleeper.position, { x: 5, z: 0 }, { x: lie.x, z: 0.1, duration: 0.42 }, at - 0.18).fromTo(sleeper.position, { y: -0.66 }, { keyframes: { y: [-0.66, -0.3, lie.y], easeEach: "power1.in" }, duration: 0.42 }, at - 0.18)
      .fromTo(sleeper.scale, { x: 0.3, y: 0.3, z: 0.3 }, { x: 1.05, y: 1.05, z: 1.05, duration: 0.42 }, at - 0.18).fromTo(sleeper.rotation, { z: -3.5, y: 2, x: 0 }, { z: 0.1, y: 0.2, x: -0.12, duration: 0.42 }, at - 0.18)
      .fromTo(quilt.scale, { y: 0.12 }, { y: 0.82, duration: 0.25, ease: "back.out(1.6)" }, at + 0.3)
      .fromTo(walls[1].color, flash("#ff9fbd"), { ...flash("#1b5c43"), duration: 0.01 }, at + 0.66).fromTo(grounds[1].color, flash("#e97f9f"), { ...flash("#164c38"), duration: 0.01 }, at + 0.66)
      .set(lamp.cone, { visible: false }, at + 0.66).fromTo(lamp.bulb.color, flash("#fff6cf"), { ...flash("#3c4a42"), duration: 0.01 }, at + 0.66)
      .to(lamp.all.rotation, { keyframes: { z: [0, -0.07, 0.035, 0] }, duration: 0.3 }, at + 0.62);
    const dark = at + 0.66;
    zs.forEach((z, i) => {
      const size = z.scale.x;
      tl.fromTo(z.scale, { x: 0.001, y: 0.001, z: 0.001 }, { x: size, y: size, z: size, duration: 0.14 }, at + 0.7 + i * 0.09).fromTo(z.position, { y: z.position.y - 0.4 }, { y: z.position.y, duration: 0.14 }, at + 0.7 + i * 0.09)
        .fromTo(z.rotation, { y: -0.5 }, { y: 0.45, duration: 0.6 }, at + 0.7);
    });

    // Studio
    at = FLOORS[2][0];
    const tv = tvToy();
    const double = place(clipToy("shades", true), 2.64, -3.62, 0.25, 1.2);
    const mitts = [-1, 1].map((side) => {
      const mitt = mittToy();
      mitt.all.scale.x = -side;
      return { ...mitt, side };
    });
    travel(2, 2, at - 0.25);
    studio.add(pipe(1), place(tv.all, 2.64, -3.42, 0, 0.94), double, ...mitts.flatMap(({ all, arm }) => [all, arm]));
    const stand = { ...from(double) };
    tl.fromTo(double.position, { x: 5, z: 0.2 }, { x: stand.x, z: 0.3, duration: 0.4 }, at - 0.15).fromTo(double.position, { y: -0.66 }, { keyframes: { y: [-0.66, -0.5, stand.y], easeEach: "power1.in" }, duration: 0.4 }, at - 0.15)
      .fromTo(double.scale, { x: 0.27, y: 0.27, z: 0.27 }, { x: 1.2, y: 1.2, z: 1.2, duration: 0.4 }, at - 0.15).fromTo(double.rotation, { z: 5, y: 1 }, { z: 0, y: 0, duration: 0.4 }, at - 0.15)
      .fromTo(tv.play.scale, { x: 0.001 }, { x: 1, duration: 0.95 }, at + 0.25)
      .to(double.scale, { x: 0.62, y: 1.4, z: 1.35, duration: 0.18 }, at + 0.73);
    mitts.forEach(({ all, side }) => tl.fromTo(all.position, { x: 2.64 + side * 1.9, y: -3.5, z: 0.3 }, { x: 2.64 + side * 1.5, duration: 0.3, ease: "power2.in" }, at + 0.45).fromTo(all.scale, { x: -side * 0.001, y: 0.001, z: 0.001 }, { x: -side, y: 1, z: 1, duration: 0.3, ease: "power2.in" }, at + 0.45).to(all.position, { x: 2.64 + side * 0.84, duration: 0.16 }, at + 0.75));

    // Crop room
    at = FLOORS[3][0];
    const cut = [new Plane(new Vector3(1, 0, 0)), new Plane(new Vector3(-1, 0, 0))];
    const show = cutWith(cut, () => {
      const made = filmToy();
      made.all.add(...[1.2, 8.4].map((x) => part(new BoxGeometry(0.22, 1.2, 0.5), C.ink, [x, -5.9, 0])));
      return made;
    });
    const win = group(place(part(frame(3.22, 5.6, 0.24, 0.2, 0.34), C.ink), 0, -2.7, 0.75));
    const feet = place(legs(0.55, 0, 0.5), 0, -5.45, 0.5);
    feet.scale.set(1.7, 0.001, 1.7);
    win.add(feet);
    const veil = new MeshBasicMaterial({ color: paper, transparent: true, opacity: 0.68, depthWrite: false });
    const veils = [0, 1].map(() => {
      const one = new Mesh(sheet, veil);
      one.renderOrder = 5;
      return one;
    });
    const reel = place(group(show.all, win, ...veils), 0.12, -0.72, -0.1, 0.6);
    const edge = { near: 0 };
    crop.add(reel, part(new BoxGeometry(5.95, 1.32, 1.5), "#efece0", [2.98, -5.34, 0]));
    const pan = (x: number, when: number, time: number) => tl.to(win.position, { x, duration: time, ease: "power2.inOut" }, when);
    win.position.x = 1.6;
    pan(7.95, at + 0.12, 0.42);
    pan(4.96, at + 0.76, 0.32);
    tl.fromTo(show.cow.position, { y: -3.05 }, { y: -2.4, duration: 0.7 }, at - 0.2).fromTo(show.cow.rotation, { z: 0.24 }, { z: -0.2, duration: 0.7 }, at - 0.2).fromTo(show.ufo.rotation, { z: -0.08 }, { z: 0.08, duration: 0.7 }, at - 0.2)
      .to(edge, { near: 1, duration: 0.18 }, at + 1.12).to(veil, { opacity: 0, duration: 0.1 }, at + 1.14).to(feet.scale, { y: 1.7, duration: 0.14, ease: "back.out(2)" }, at + 1.28).to(show.cat.rotation, { y: 0.35, duration: 0.3 }, at + 1.2);

    // Basement
    at = FLOORS[4][0];
    const beat = place(cassetteToy(), 4.5, -2.14, 0.1);
    const speaker = speakerToy();
    const cabinet = cabinetToy(drawers);
    const meter = meterToy(levels);
    base.add(place(meter.all, 0.14, -0.98, -0.9), place(cabinet.all, 0.14, -2.7, -0.2), place(speaker.all, 4.5, -6, 0), beat);
    rooms[4].travellers.push(beat); // not seen in the room above on its way
    tl.fromTo(beat.position, { y: 6 }, { y: -2.14, duration: 0.42, ease: "power2.in" }, at - 0.22).fromTo(beat.rotation, { z: 0.9, y: -1 }, { z: 0, y: 0, duration: 0.42, ease: "power2.in" }, at - 0.22)
      .to(speaker.all.scale, { keyframes: { y: [1, 0.93, 1.02, 1] }, duration: 0.16 }, at + 0.2);
    meter.bars.forEach((bar, i) => tl.fromTo(bar.scale, { y: 0.08 }, { keyframes: { y: [0.08, 0.95, 0.4, 0.8, 0.3, 1, 0.5, 0.9, 0.55, 1].map((high, n) => (n ? Math.max(0.12, high - ((i * 3 + n) % 4) * 0.09) : high)) }, duration: 1.36 }, at + 0.2));
    MOVES.forEach((when, i) => {
      tl.to(beat.position, { keyframes: { y: [-2.14, -1.72, -2.14] }, duration: 0.2 }, at + when - 0.1).to(beat.rotation, { keyframes: { z: [0, i % 2 ? -0.12 : 0.12, 0] }, duration: 0.2 }, at + when - 0.1);
      speaker.cones.forEach(({ scale, position }) => tl.to(scale, { keyframes: { x: [1, 1.08, 1], y: [1, 1.08, 1] }, duration: 0.14 }, at + when + 0.06).to(position, { keyframes: { z: [0.78, 0.9, 0.78] }, duration: 0.14 }, at + when + 0.06));
      cabinet.fronts.forEach(({ drawer, color }, n) => {
        const mine = n === 2 - i;
        if (mine) tl.to(drawer.position, { z: 0.95, duration: 0.1, ease: "back.out(2)" }, at + when).set(color, flash(C.tape), at + when);
        else if (n === 3 - i && i) tl.to(drawer.position, { z: 0.5, duration: 0.1 }, at + when).set(color, flash(C.white), at + when);
      });
    });

    // The camera goes down, and on every floor it steps from one side to the other, so the rooms turn a little.
    const cam = { floor: 0, x: -1, y: 0.35 };
    FLOORS.forEach(([begin, end], i) => {
      if (i) tl.to(cam, { floor: i, duration: begin - FLOORS[i - 1][1], ease: "power2.inOut" }, FLOORS[i - 1][1]).to(cam, { x: -1, duration: begin - FLOORS[i - 1][1], ease: "power1.inOut" }, FLOORS[i - 1][1]);
      tl.to(cam, { x: 1, duration: end - begin, ease: "sine.inOut" }, begin);
    });
    tl.to({}, { duration: 0.01 }, END - 0.01);
    let scale = 1;
    let height = 1;
    const spot = new Vector3();
    return {
      name: "tower", host, scene, last: -1,
      lay() {
        height = host.clientHeight / U;
        const width = host.clientWidth / U;
        const made = floors.map((floor) => {
          const svg = floor.querySelector<SVGSVGElement>(".art svg")!;
          svg.style.setProperty("--drop", "0px");
          const box = svg.getBoundingClientRect();
          const all = floor.getBoundingClientRect();
          const size = Math.min(box.width, box.height) / 600;
          const ground = all.height - LINE * U;
          svg.style.setProperty("--drop", `${ground - (box.bottom - all.top)}px`);
          return { size, x: (box.right - all.left - 600 * size) / U, ground: ground / U };
        });
        scale = Math.min(...made.map(({ size }) => size));
        const near = 1.9 * scale;
        const far = -1.9 * scale;
        rooms.forEach(({ back, ground, over, slab, things }, i) => {
          const { size, x, ground: down } = made[i];
          const y = -i * height;
          const wide = width * 2;
          things.position.set(x, y - down + 6 * size, 0);
          things.scale.setScalar(size);
          rooms[i].top = (down - 6 * size) / size;
          if (i === 1 || i === 2) {
            const long = rooms[i].top + 6;
            pipes[i - 1].scale.y = long;
            pipes[i - 1].position.y = long / 2 - 6;
          }
          back.position.set(width / 2, y - height / 2 + (i ? 0 : 6), far);
          back.scale.set(wide, height + (i ? 0 : 12), 1);
          if (i) {
            // What stands one floor higher throws its shadow through the storey, so the top of a wall takes none.
            const free = ((size * 1.1 - far) * 0.46) / height;
            const shade = back.userData.shade as Mesh;
            shade.scale.y = 1 - free;
            shade.position.y = -free / 2;
          }
          for (const one of [ground, over]) one.scale.set(wide, near - far, 1);
          ground.position.set(width / 2, y - height + LINE, (near + far) / 2);
          over.position.set(width / 2, y - 0.001, (near + far) / 2);
          slab.position.set(width / 2, y - height + LINE / 2 - 0.002, (near + far) / 2);
          slab.scale.set(wide, LINE, near - far);
        });
      },
      look(time) {
        tl.time(time);
        rooms.forEach(({ things }, i) => { things.visible = Math.abs(cam.floor - i) < 1.05; });
        rooms.forEach(({ travellers, top }) => travellers.forEach((one) => { one.visible = one.userData.on !== false && one.position.y < top + 0.6 && one.position.y > -6.8; }));
        mitts.forEach(({ all, arm, side }) => {
          const wall = 2.64 + side * 2.26;
          arm.position.set((wall + all.position.x) / 2, all.position.y, all.position.z);
          arm.scale.set(Math.max(0.001, Math.abs(wall - all.position.x)), Math.abs(all.scale.y), Math.abs(all.scale.y));
          all.visible = arm.visible = all.scale.y > 0.01;
        });
        const [a, b] = [win.position.x - 1.5, win.position.x + 1.5];
        const [c, d] = [a - 0.1, b + 0.1];
        const left = -0.15 + (c + 0.15) * edge.near;
        const right = 10.05 + (d - 10.05) * edge.near;
        scene.updateMatrixWorld();
        cut[0].constant = -reel.localToWorld(spot.set(left, 0, 0)).x;
        cut[1].constant = reel.localToWorld(spot.set(right, 0, 0)).x;
        [[left - 0.6, a], [b, right + 0.6]].forEach(([l, r], i) => {
          veils[i].position.set((l + r) / 2, -2.7, 0.86);
          veils[i].scale.set(Math.max(0.001, r - l), 6, 1);
          veils[i].visible = veil.opacity > 0.01;
        });
        const night = time > dark ? Math.max(0, 1 - Math.abs(cam.floor - 1) * 1.6) : 0;
        scene.userData.sun.intensity = 1.9 - 1.1 * night;
        scene.environmentIntensity = 0.4 - 0.12 * night;
        const width = host.clientWidth / U;
        return { width, height, x: width / 2, y: -height * (cam.floor + 0.5), eyeX: cam.x * 1.7 * scale, eyeY: cam.y };
      },
    };
  }
  function poleAt() {
    const pole = poleToy(C.ink);
    pole.position.set(10.2, 1.03, -0.14);
    pole.rotation.z = -Math.PI / 2 + 0.176;
    return pole;
  }

  /* ---- Three small scenes that scroll along with the text ---- */
  function flow(name: string, box: string, build: (all: Group, tl: gsap.core.Timeline) => number): Stage {
    const host = document.querySelector<HTMLElement>(box)!;
    const scene = open();
    const all = new Group();
    const tl = gsap.timeline({ paused: true, defaults: { ease: "none" } });
    const foot = build(all, tl);
    const ground = new Mesh(sheet, dim);
    ground.receiveShadow = true;
    ground.rotation.x = -Math.PI / 2;
    scene.add(all, ground);
    const own = document.createElement("canvas");
    own.className = "small";
    own.setAttribute("aria-hidden", "true");
    const EXTRA = 0.1; // the canvas is this much larger than the drawing on every side
    const turn = { x: -1.6 };
    tl.to(turn, { x: 1.6, duration: tl.duration() }, 0);
    let side = 1;
    return {
      name, host, scene, flow: own, last: -1,
      lay() {
        const size = host.clientWidth / 600;
        side = (host.clientWidth * (1 + EXTRA * 2)) / U;
        const edge = side * (EXTRA / (1 + EXTRA * 2));
        all.position.set(edge, -edge, 0);
        all.scale.setScalar(size);
        ground.position.set(side / 2, -edge + foot * size, 0);
        ground.scale.set(side * 1.5, side * 0.9, 1);
      },
      look(time) {
        tl.time(time);
        return { width: side, height: side, x: side / 2, y: -side / 2, eyeX: turn.x, eyeY: side * 0.14 };
      },
    };
  }
  const why = () => flow("why", "#why .art", (all, tl) => {
    const crates = [place(crateToy("Drive", "#19c566", "flat"), 1.92, -4.2, 0, 1.06), place(crateToy("YouTube", "#ff7a5c", "happy"), 4.1, -4.2, 0, 1.06), place(crateToy("GitHub", "#7fd6ff", "sad"), 3, -2.28, 0, 1.06), place(crateToy("Vercel", "#ff9fbd", "happy"), 3, -0.8, 0, 0.58)];
    crates.forEach((one, i) => {
      const { x, y } = from(one);
      const when = [0, 0, 0.3, 0.5][i];
      const time = [1, 1, 0.75, 0.55][i];
      tl.fromTo(one.position, { x: x + [-0.9, 0.9, 0, -0.6][i], y: y + [1.4, 2.2, 1.2, 1][i], z: -16 - i * 5 }, { x, y, z: 0, duration: time, ease: "power1.out" }, when).fromTo(one.rotation, { x: 2.2, y: [-2.4, 2.8, 1.8, -2][i], z: 1 }, { x: 0, y: [0.12, -0.1, 0.16, -0.18][i], z: 0, duration: time, ease: "power1.out" }, when);
    });
    const across = group(place(tapeToy(4.6, 0.42), 2.3, 0, 0));
    place(across, 0.72, -3.28, 1.14);
    across.rotation.z = -0.03;
    const down = group(place(tapeToy(0.34, 1.5), 0, -0.75, 0));
    place(down, 3.04, -3.55, 1.17);
    down.rotation.z = 0.04;
    all.add(...crates, across, down);
    across.visible = down.visible = false;
    tl.set(across, { visible: true }, 1.05).set(down, { visible: true }, 1.25).fromTo(across.scale, { x: 0.001 }, { x: 1, duration: 0.3 }, 1.05).fromTo(down.scale, { y: 0.001 }, { y: 1, duration: 0.3 }, 1.25);
    return -5.16;
  });
  const friends = () => flow("friends", "#friends .art", (all, tl) => {
    const phone = phoneToy();
    place(phone.naked, 3, -0.92, 0.06);
    place(phone.card, 3, -2.36, 0.1);
    place(phone.rail, 3, -5.16, 0.04);
    const run = place(group(phone.run), 1.7, -5.16, 0.05);
    all.add(place(phone.all, 3, -3.04), phone.naked, phone.card, phone.rail, run);
    tl.fromTo(phone.naked.position, { x: 3 }, { keyframes: { x: [3, 2.93, 3.07, 2.93, 3.07, 3] }, duration: 0.45 }, 0).fromTo(phone.naked.rotation, { z: 0 }, { keyframes: { z: [0, 0.035, -0.035, 0.035, -0.035, 0] }, duration: 0.45 }, 0)
      .fromTo(phone.card.position, { x: 8.2, y: -1.4, z: 1.6 }, { x: 3, y: -2.36, z: 0.1, duration: 0.5, ease: "power1.out" }, 0.3).fromTo(phone.card.rotation, { z: -0.42, y: -0.9 }, { z: 0, y: 0, duration: 0.5, ease: "power1.out" }, 0.3)
      .fromTo(phone.cow.rotation, { z: 0.2 }, { z: -0.2, duration: 1.05 }, 0.8)
      .fromTo(phone.run.scale, { y: 0.001 }, { y: 1.88, duration: 1 }, 0.85).fromTo(phone.run.position, { x: 0 }, { x: 1.04, duration: 1 }, 0.85);
    return -5.86;
  });
  const end = () => flow("end", "footer .art", (all, tl) => {
    const star = clipToy("plain", true);
    const calm = star.children[4];
    const scared = face("scared");
    scared.visible = false;
    star.add(scared, part(new BoxGeometry(1.5, 1, 0.3), paint("#ffffff"), [0, 0.02, -0.06]));
    (star.children[0] as Mesh).material = paint("#ffffff");
    star.children[5].traverse((one) => { if (one instanceof Mesh) one.material = paint("#ffffff"); });
    const hang = place(group(star), 3, -3.3, 0, 1.4);
    const pole = poleToy("#ffffff");
    pole.position.set(10.1, -0.92, -0.2);
    pole.rotation.z = -Math.PI / 2 + 0.18;
    const flap = place(group(place(tapeToy(0.86, 0.94), -0.42, -0.42, 0.29)), 3.46, -1.96);
    all.add(pole, hang, flap);
    tl.to(flap.rotation, { z: 0.85, duration: 0.3 }, 0.2).to(hang.rotation, { z: -0.24, duration: 0.3 }, 0.25).set(calm, { visible: false }, 0.45).set(scared, { visible: true }, 0.45)
      .to(hang.position, { y: -4.6, duration: 0.22, ease: "power2.in" }, 0.5).to(hang.rotation, { z: 0, duration: 0.22, ease: "power2.in" }, 0.5)
      .to(hang.scale, { keyframes: [{ x: 1.62, y: 1.12, z: 1.62 }, { x: 1.33, y: 1.5, z: 1.33 }, { x: 1.4, y: 1.4, z: 1.4 }], duration: 0.24 }, 0.72).set(scared, { visible: false }, 0.86).set(calm, { visible: true }, 0.86);
    return -5.62;
  });

  const stages = [film(), why(), friends(), end()];
  let sharp = 2;
  const ratio = () => Math.min(devicePixelRatio || 1, innerWidth > 899 ? 1.75 : 2, sharp);
  const seen = new Set<Element>();
  const eyes = new IntersectionObserver((all) => all.forEach(({ target, isIntersecting }) => { seen[isIntersecting ? "add" : "delete"](target); stages.forEach((one) => { if (one.host === target) one.last = -1; }); }), { rootMargin: "12%" });
  let ready = false;
  let stale = true;
  const change = new ResizeObserver(() => { stale = true; });
  stages.forEach((stage) => {
    if (stage.flow) stage.host.append(stage.flow);
    eyes.observe(stage.host);
    change.observe(stage.host);
  });

  function draw(stage: Stage, time: number) {
    const { width, height, x, y, eyeX, eyeY } = stage.look(time);
    const far = height * 1.55;
    camera.fov = (Math.atan(height / 2 / far) * 360) / Math.PI;
    camera.near = far * 0.35;
    camera.far = far + 34;
    camera.position.set(x + eyeX, y + eyeY, far);
    // The camera moves, the plane at z = 0 stays put: like looking through a window while you step aside.
    camera.setViewOffset(width, height, -eyeX, eyeY, width, height);
    const { sun } = stage.scene.userData as { sun: DirectionalLight };
    const wide = Math.max(width, height) * 0.62;
    sun.target.position.set(x, y, 0);
    sun.position.set(x - wide * 0.6, y + wide * 0.8, wide * 1.8);
    const eye = sun.shadow.camera;
    if (eye.right !== wide) {
      eye.left = eye.bottom = -wide;
      eye.right = eye.top = wide;
      eye.near = 0.1;
      eye.far = wide * 4.5;
      eye.updateProjectionMatrix();
    }
    const px = ratio();
    const [w, h] = [Math.round(width * U), Math.round(height * U)];
    if (stage.flow) {
      const room = gl.domElement;
      const fit = Math.min(1, room.width / (w * px), room.height / (h * px));
      gl.setViewport(0, 0, w * fit, h * fit);
      gl.render(stage.scene, camera);
      const [cw, ch] = [Math.floor(w * fit * px), Math.floor(h * fit * px)];
      if (stage.flow.width !== cw || stage.flow.height !== ch) Object.assign(stage.flow, { width: cw, height: ch });
      const ctx = stage.flow.getContext("2d")!;
      ctx.clearRect(0, 0, cw, ch);
      ctx.drawImage(room, 0, room.height - ch, cw, ch, 0, 0, cw, ch);
    } else {
      if (canvas.parentElement !== stage.host) stage.host.prepend(canvas);
      if (canvas.width !== Math.floor(w * px) || canvas.height !== Math.floor(h * px)) gl.setSize(w, h, false);
      gl.setViewport(0, 0, w, h);
      gl.render(stage.scene, camera);
    }
  }
  let slow = 0;
  let before = 0;
  function tick() {
    if (!ready) return;
    if (stale) {
      stale = false;
      gl.setPixelRatio(ratio());
      stages.forEach((stage) => { stage.lay(); stage.last = -1; });
    }
    const due = stages.filter((stage) => seen.has(stage.host) && takes[stage.name] && takes[stage.name]!.time() !== stage.last);
    if (!due.length) {
      before = 0;
      return;
    }
    // Under 20 pictures a second for a while: first fewer pixels, and if that doesn't help, the drawings take over.
    const now = performance.now();
    if (before) slow = Math.max(0, slow + (now - before > 50 ? 1 : -1));
    before = now;
    if (slow > 15 && !force) {
      if (sharp === 1) return stop();
      sharp = 1;
      slow = before = 0;
      stale = true;
    }
    // What scrolls along borrows the big canvas and is copied out of it, so the big scene comes last, and again if it was borrowed.
    const small = due.filter(({ flow }) => flow);
    const big = stages.filter((stage) => !stage.flow && seen.has(stage.host) && (due.includes(stage) || small.length));
    for (const stage of [...small, ...big]) if (takes[stage.name]) draw(stage, (stage.last = takes[stage.name]!.time()));
  }
  let over = false;
  function stop() {
    if (over) return;
    over = true;
    gsap.ticker.remove(tick);
    eyes.disconnect();
    change.disconnect();
    onStop();
    stages.forEach((stage) => {
      stage.flow?.remove();
      stage.scene.traverse((one) => { if (one instanceof Mesh) one.geometry.dispose(); });
    });
    document.querySelectorAll<SVGElement>(".art svg").forEach((svg) => svg.style.removeProperty("--drop"));
    canvas.remove();
    forget();
    air.dispose();
    gl.dispose();
    gl.forceContextLoss();
  }
  canvas.addEventListener("webglcontextlost", stop);
  addEventListener("pagehide", stop, { once: true });
  gsap.ticker.add(tick);
  // Everything is prepared before the drawings step aside, so the first scroll doesn't stutter.
  gl.setPixelRatio(ratio());
  gl.setSize(stages[0].host.clientWidth, stages[0].host.clientHeight, false);
  const prepared = Promise.all(stages.map((stage) => { stage.lay(); stage.look(0); return gl.compileAsync(stage.scene, camera); })).then(() => {
    if (over) return;
    for (const time of FLOORS.map(([, end]) => end)) {
      stages[0].look(time);
      gl.render(stages[0].scene, camera);
    }
    ready = stale = true;
    tick();
  });
  return { stop, prepared, info: gl.info };
}
