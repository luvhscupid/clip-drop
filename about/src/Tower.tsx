// The film: one shot, straight down through a building. The scroll lowers the camera, and on every floor somebody gets off.
import { useRef, useState, type ReactNode } from "react";
import { Art, At, Bed, Blanket, Bubble, Clip, Eyes, Film, Jar, Lamp, Mitt, Nap, Scared, Shades, Tall, Tv } from "./cast";
import { goTo, gsap, MOVING, SplitText, useGSAP } from "./show";
import { Jump } from "./bits";

const INK = "#0c1f16";
// When each floor is reached and left, in screens of scrolling.
const FLOORS = [[0, 1.35], [1.8, 2.9], [3.35, 4.55], [5, 6.7]] as const;
const END = 6.9;

const Mini = ({ tall = false, face }: { tall?: boolean; face?: ReactNode }) => <g transform="scale(.27)">{tall ? <Tall /> : <Clip feet={false} face={face} />}</g>;
// The glass pipe everyone travels in. It runs along the right side of every floor.
const Pipe = ({ from = -2000, to = 4000 }: { from?: number; to?: number }) => <g><path d={`M572 ${from}V${to}`} stroke={INK} strokeWidth="58" /><path d={`M572 ${from}V${to}`} stroke="#d9f5ea" strokeWidth="46" /></g>;
const Shine = () => <path d="M560-2000V4000" stroke="#fff" strokeWidth="6" />;
const Spout = () => <g><path d="M546 66H488" stroke={INK} strokeWidth="58" /><path d="M552 66H480" stroke="#d9f5ea" strokeWidth="46" /><path d="M486 30v72" stroke={INK} strokeWidth="14" strokeLinecap="round" /></g>;

const pokes = ["Five more minutes.", "Do not compress me.", "Talk to my double.", "Is it 4K outside?", "I sleep in full bitrate."];
const kept = ["You kept the cow. It is leaving us.", "You kept the cat. Correct.", "You kept the duck. Nobody asked."];

function Roof() {
  return (
    <section className="floor bg-set">
      <div className="cap">
        <h1>Give your lazy Google Drive a job.</h1>
        <p>Are you tired of a Google Drive that does nothing all day, and a free YouTube channel with nothing on it? clip-drop puts them both to work.</p>
        <p className="row"><Jump to="get" className="cta bg-ink text-paper">Get your own</Jump><Jump to="why" className="link">Skip the show</Jump></p>
      </div>
      <Art>
        <path d="M404 503h136q32 0 32 32v3400" fill="none" stroke={INK} strokeWidth="58" /><path d="M404 503h136q32 0 32 32v3400" fill="none" stroke="#d9f5ea" strokeWidth="46" />
        <g className="mini m1"><Mini face={<Nap />} /></g><g className="mini m2"><Mini face={<Shades />} /></g><g className="mini m3"><Mini tall /></g>
        <path d="M330 18L1500-190" stroke={INK} strokeWidth="13" strokeLinecap="round" />
        <At x={300} y={92} name="star"><Clip feet={false} face={<g><g className="calm"><Eyes /></g><g className="scared"><Scared /></g></g>} /></At>
        <g className="strip"><path d="M276 0l52-9 5 58-50 8z" fill="#ffd23f" stroke={INK} strokeWidth="5" strokeLinejoin="round" /></g>
        <At x={300} y={440} name="jar"><Jar /></At>
      </Art>
    </section>
  );
}
function Bedroom() {
  const [poke, setPoke] = useState(-1);
  return (
    <section className="floor night bg-dusk text-paper">
      <div className="cap">
        <h2>The original stays home.</h2>
        <p>It goes to your own Google Drive, exactly as it was. No squeezing, no edits, not even a haircut. When someone presses Download, this is the one they get.</p>
        <p><button type="button" className="cta bg-paper text-ink" onClick={() => setPoke((n) => (n + 1) % pokes.length)}>Poke it</button></p>
      </div>
      <Art>
        <Pipe /><g className="mini m2"><Mini face={<Shades />} /></g><g className="mini m3"><Mini tall /></g><Shine /><Spout />
        <At x={150} y={100} name="lamp"><g transform="translate(0 -20)"><path d="M0-200V-2000" stroke={INK} strokeWidth="6" /><Lamp /></g></At>
        <At x={270} y={440}><Bed /></At>
        <At x={185} y={366} name="star"><Clip feet={false} face={<Nap />} /></At>
        <At x={256} y={404} name="blanket"><Blanket /></At>
        <g className="zz" fontFamily="Archivo" fontWeight="700" fill="#ffffff"><text x="270" y="330" fontSize="30">z</text><text x="306" y="290" fontSize="42">z</text><text x="350" y="236" fontSize="58">z</text></g>
        {poke >= 0 && <At x={215} y={246}><Bubble w={290}>{pokes[poke]}</Bubble></At>}
      </Art>
      <p className="sr-only" role="status">{pokes[poke] ?? ""}</p>
    </section>
  );
}
function Studio() {
  return (
    <section className="floor bg-tape">
      <div className="cap">
        <h2>Its stunt double goes on YouTube.</h2>
        <p>Your browser makes a 4K copy on your own device and sends it to your channel. Unlisted, unless you say otherwise. Your page plays that one.</p>
        <p>YouTube then squeezes the copy again. It does that to everybody, so we send it a big one.</p>
      </div>
      <Art>
        <defs><clipPath id="screen"><rect x="39" y="188" width="450" height="281" rx="22" /></clipPath></defs>
        <Pipe /><g className="mini m3"><Mini tall /></g><Shine />
        <At x={264} y={344} s={0.94}><Tv /></At>
        <Spout />
        <At x={264} y={318} s={1.25} name="star"><Clip face={<Shades />} /></At>
        <g clipPath="url(#screen)"><At x={176} y={318} name="mittL"><Mitt /></At><At x={352} y={318} name="mittR"><g transform="scale(-1 1)"><Mitt /></g></At></g>
        <At x={264} y={176} name="ouch"><Bubble w={210}>Again? Really?</Bubble></At>
      </Art>
    </section>
  );
}
function CropRoom() {
  return (
    <section className="floor bg-paper">
      <div className="cap">
        <h2>The tall cousin does TikTok and Instagram.</h2>
        <p>Phones are tall, so you drag the bright part to what matters. Or keep the whole picture on a blurred background, if you can’t bear to choose.</p>
        <p>The page saves the copy and opens the app’s site. You press Post yourself, because we don’t pretend to be you.</p>
      </div>
      <Art>
        <defs><clipPath id="film"><rect width="960" height="540" rx="16" /></clipPath></defs>
        <g transform="translate(10 70) scale(.6)">
          <g className="legs" fill="none" stroke={INK} strokeLinecap="round"><path d="M430 530v90M560 530v90" strokeWidth="18" /><path d="M396 622h40M526 622h40" strokeWidth="26" /></g>
          <g clipPath="url(#film)"><g className="film"><Film /></g></g><rect className="dimL" x="-670" y="-6" width="674" height="552" fill="#fff" fillOpacity=".72" /><rect className="dimR" x="300" y="-6" width="670" height="552" fill="#fff" fillOpacity=".72" />
          <rect className="win" width="304" height="540" rx="22" fill="none" stroke={INK} strokeWidth="18" />
        </g>
        <g className="kept" textAnchor="middle" fontSize="25" fontWeight="600" fill={INK}>{kept.map((line) => <text key={line} x="298" y="520">{line}</text>)}</g>
      </Art>
    </section>
  );
}

export function Tower() {
  const box = useRef<HTMLDivElement>(null);
  useGSAP((_, safe) => {
    const media = gsap.matchMedia();
    media.add(MOVING, () => {
      const floors = gsap.utils.toArray<HTMLElement>(".floor", box.current);
      const [roof, bed, studio, crop] = floors.map((floor) => gsap.utils.selector(floor));
      const tl = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: box.current, start: "top top", end: "bottom bottom", scrub: 0.4 } });
      const drop = (who: gsap.TweenTarget, at: number, from: number, to: number, time: number) => tl.fromTo(who, { x: 572, y: from }, { x: 572, y: to, duration: time, ease: "power1.in" }, at);
      // The camera
      FLOORS.slice(1).forEach(([start], i) => tl.to(".tower", { yPercent: -100 * (i + 1), duration: start - FLOORS[i][1], ease: "power2.inOut" }, FLOORS[i][1]));

      // Roof: the tape gives up, and the jar makes three out of one
      gsap.set(roof(".scared"), { autoAlpha: 0 });
      gsap.set(roof(".mini"), { x: 300, y: 503, autoAlpha: 0 });
      tl.to(roof(".strip"), { rotation: 70, svgOrigin: "340 -6", duration: 0.14, ease: "power1.in" }, 0.04)
        .to(roof(".star"), { rotation: 15, duration: 0.12, ease: "power1.in" }, 0.06)
        .set(roof(".calm"), { autoAlpha: 0 }, 0.1).set(roof(".scared"), { autoAlpha: 1 }, 0.1)
        .to(roof(".star"), { y: 330, rotation: -8, duration: 0.28, ease: "power2.in" }, 0.2)
        .to(roof(".star"), { scale: 0.55, duration: 0.14 }, 0.36)
        .to(roof(".strip"), { y: 900, rotation: 260, svgOrigin: "340 -6", duration: 0.6, ease: "power1.in" }, 0.34)
        .to(roof(".jar"), { keyframes: [{ scaleX: 1.14, scaleY: 0.86 }, { scaleX: 0.92, scaleY: 1.1 }, { scaleX: 1.08, scaleY: 0.94, rotation: -3 }, { scaleX: 0.96, scaleY: 1.05, rotation: 3 }, { scaleX: 1, scaleY: 1, rotation: 0 }], svgOrigin: "0 128", duration: 0.45, ease: "none" }, 0.48)
        .to(roof(".star"), { rotation: 340, scale: 0.2, duration: 0.3 }, 0.5).set(roof(".star"), { autoAlpha: 0 }, 0.8);
      [".m1", ".m2", ".m3"].forEach((name, i) => tl.set(roof(name), { autoAlpha: 1 }, 0.76 + i * 0.1).to(roof(name), { x: 572, duration: 0.2 }, 0.78 + i * 0.1).to(roof(name), { y: 1900, duration: 0.62, ease: "power1.in" }, 0.98 + i * 0.1));

      // Bedroom: straight to bed. The lamp goes off the way lamps do, at once
      let at: number = FLOORS[1][0];
      gsap.set(bed(".zz text"), { autoAlpha: 0 });
      drop(bed(".m2"), at - 0.3, -700, 1700, 0.8); drop(bed(".m3"), at - 0.18, -700, 1700, 0.8);
      tl.fromTo(bed(".star"), { x: 330, y: -326, scale: 0.3, rotation: 200 }, { x: 0, duration: 0.42 }, at - 0.18)
        .to(bed(".star"), { keyframes: { y: [-326, -390, 0], easeEach: "power1.in" }, scale: 1, rotation: 0, duration: 0.42 }, at - 0.18)
        .fromTo(bed(".blanket"), { y: 0, scaleY: 0.12 }, { y: 0, scaleY: 1, svgOrigin: "0 162", duration: 0.25, ease: "back.out(1.6)" }, at + 0.3)
        .fromTo(floors[1], { backgroundColor: "#ff9fbd", color: INK }, { backgroundColor: "#1b5c43", color: "#ffffff", duration: 0.01 }, at + 0.66)
        .set(bed(".glow"), { autoAlpha: 0 }, at + 0.66)
        .to(bed(".lamp"), { keyframes: { rotation: [0, 7, -4, 0] }, svgOrigin: "0 -1500", duration: 0.3 }, at + 0.62)
        .fromTo(bed(".zz text"), { autoAlpha: 0, x: -24, y: 34 }, { autoAlpha: 1, x: 0, y: 0, stagger: 0.09, duration: 0.14 }, at + 0.7);

      // Studio: fame, then the squeeze
      at = FLOORS[2][0];
      drop(studio(".m3"), at - 0.25, -700, 1700, 0.8);
      tl.fromTo(studio(".star"), { x: 200, scale: 0.25, rotation: -300 }, { x: 0, duration: 0.4 }, at - 0.15)
        .to(studio(".star"), { keyframes: { y: [-200, -230, 0], easeEach: "power1.in" }, scale: 1, rotation: 0, duration: 0.4 }, at - 0.15)
        .fromTo(studio(".bar"), { scaleX: 0 }, { scaleX: 1, transformOrigin: "0 50%", duration: 0.95 }, at + 0.25)
        .fromTo(studio(".mittL"), { x: -240 }, { x: 0, duration: 0.3, ease: "power2.in" }, at + 0.45).fromTo(studio(".mittR"), { x: 240 }, { x: 0, duration: 0.3, ease: "power2.in" }, at + 0.45)
        .to(studio(".mittL"), { x: 34, duration: 0.16 }, at + 0.75).to(studio(".mittR"), { x: -34, duration: 0.16 }, at + 0.75)
        .to(studio(".star"), { scaleX: 0.5, scaleY: 1.16, duration: 0.18 }, at + 0.73)
        .fromTo(studio(".ouch"), { autoAlpha: 0, scale: 0.5 }, { autoAlpha: 1, scale: 1, svgOrigin: "0 48", duration: 0.1, ease: "back.out(2)" }, at + 0.84);

      // Crop room: the frame looks at everybody, picks the cat and walks off as the cousin
      at = FLOORS[3][0];
      const look = (x: number) => [[crop(".win"), x], [crop(".dimL"), x], [crop(".dimR"), x]] as const;
      const pan = (x: number, when: number, time: number) => look(x).forEach(([el, to]) => tl.to(el, { x: to, duration: time, ease: "power2.inOut" }, when));
      look(8).forEach(([el, x]) => gsap.set(el, { x }));
      gsap.set(crop(".legs"), { scaleY: 0, transformOrigin: "50% 0%" });
      const lines = crop(".kept text");
      gsap.set(lines, { autoAlpha: (i: number) => (i ? 0 : 1) });
      const say = (n: number, when: number) => lines.forEach((line, i) => tl.set(line, { autoAlpha: i === n ? 1 : 0 }, when));
      pan(656, at + 0.12, 0.42); say(2, at + 0.4);
      pan(344, at + 0.76, 0.32); say(1, at + 0.96);
      tl.to(crop(".dimL, .dimR"), { fillOpacity: 1, duration: 0.16 }, at + 1.14)
        .to(crop(".legs"), { scaleY: 1, duration: 0.14, ease: "back.out(2)" }, at + 1.28)
        .to(crop(".kept"), { y: 26, duration: 0.1 }, at + 1.26)
        .to({}, { duration: 0.01 }, END - 0.01);
      return () => {};
    });
    // The title comes in word by word, once.
    const intro = safe!(() => {
      if (!matchMedia(MOVING).matches || scrollY > 40) return;
      const title = SplitText.create(box.current!.querySelector("h1")!, { type: "words" });
      gsap.from(title.words, { y: 40, autoAlpha: 0, duration: 0.7, stagger: 0.05, ease: "expo.out", onComplete: () => title.revert() });
    });
    document.fonts.ready.then(intro as () => void);
  }, { scope: box });

  // Someone going through the page with the keyboard gets the camera to come along.
  const follow = (event: React.FocusEvent) => {
    const floor = (event.target as Element).closest(".floor");
    const i = floor ? [...floor.parentElement!.children].indexOf(floor) : -1;
    if (i < 0 || !document.documentElement.classList.contains("on") || !(event.target as Element).matches(":focus-visible")) return;
    goTo(box.current!.offsetTop + ((FLOORS[i][0] + (i ? 0.45 : 0)) / END) * (box.current!.offsetHeight - innerHeight));
  };
  return (
    <div ref={box} className="reel" style={{ "--len": END * 88 + 100 } as React.CSSProperties} onFocus={follow}>
      <div className="shot"><div className="tower"><Roof /><Bedroom /><Studio /><CropRoom /></div></div>
    </div>
  );
}
