// The film: one shot, straight down through a building. The scroll lowers the camera, and on every floor somebody gets off.
import { useRef, useState, type ReactNode } from "react";
import { Art, At, Bed, Blanket, Bubble, Cabinet, Clip, Eyes, Film, Jar, Lamp, Meter, Mitt, Nap, Scared, Shades, Speaker, Tall, Tape, Tv } from "./cast";
import { goTo, gsap, running, SplitText, takes, useGSAP, useScene } from "./show";
import { Jump } from "./bits";
import { END, FLOORS, MOVES } from "./times";

const INK = "#0c1f16";

const Mini = ({ tall = false, face }: { tall?: boolean; face?: ReactNode }) => <g transform="scale(.27)">{tall ? <Tall /> : <Clip feet={false} face={face} />}</g>;
// The glass pipe everyone travels in. It runs along the right side of every floor.
const Pipe = ({ from = -2000, to = 4000 }: { from?: number; to?: number }) => <g><path d={`M572 ${from}V${to}`} stroke={INK} strokeWidth="58" /><path d={`M572 ${from}V${to}`} stroke="#d9f5ea" strokeWidth="46" /></g>;
const Shine = () => <path d="M560-2000V4000" stroke="#fff" strokeWidth="6" />;
const Spout = () => <g><path d="M546 66H488" stroke={INK} strokeWidth="58" /><path d="M552 66H480" stroke="#d9f5ea" strokeWidth="46" /><path d="M486 30v72" stroke={INK} strokeWidth="14" strokeLinecap="round" /></g>;

const pokes = ["Five more minutes.", "Do not compress me.", "Talk to my double.", "Is it 4K outside?", "I sleep in full bitrate."];
const news = ["Incomplete, since March.", "Fine. It’s a snippet.", "Finished! For today."];
const kept = ["You kept the cow. It is leaving us.", "You kept the cat. Correct.", "You kept the duck. Nobody asked."];

function Roof() {
  return (
    <section className="floor bg-set">
      <div className="cap">
        <h1>Give your lazy Google Drive a job.</h1>
        <p>Are you tired of a Google Drive that does nothing all day, and a free YouTube channel with nothing on it? cupid-drop puts them both to work.</p>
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
        <At x={440} y={150} name="lamp"><Lamp /></At>
        <At x={270} y={440}><Bed /></At>
        <At x={185} y={366} name="star"><Clip feet={false} face={<Nap />} /></At>
        <At x={256} y={404} name="blanket"><Blanket /></At>
        <g className="zz" fontFamily="Archivo" fontWeight="700" fill="#ffffff"><text x="270" y="330" fontSize="30">z</text><text x="306" y="290" fontSize="42">z</text><text x="350" y="236" fontSize="58">z</text></g>
        {poke >= 0 && <At x={200} y={186} over><Bubble w={290}>{pokes[poke]}</Bubble></At>}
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
        <p>Drop it on your page and press Upload once. Your browser makes a 4K copy on your own device and sends it to your channel. Unlisted, unless you say otherwise. Your page plays that one.</p>
        <p>YouTube squeezes it again, like it does to everybody, so we send a big one.</p>
      </div>
      <Art>
        <defs><clipPath id="screen"><rect x="39" y="188" width="450" height="281" rx="22" /></clipPath></defs>
        <Pipe /><g className="mini m3"><Mini tall /></g><Shine />
        <At x={264} y={344} s={0.94}><Tv /></At>
        <Spout />
        <At x={264} y={318} s={1.25} name="star"><Clip face={<Shades />} /></At>
        <g clipPath="url(#screen)"><At x={176} y={318} name="mittL"><Mitt /></At><At x={352} y={318} name="mittR"><g transform="scale(-1 1)"><Mitt /></g></At></g>
        <At x={264} y={176} name="ouch" over><Bubble w={210}>Again? Really?</Bubble></At>
      </Art>
    </section>
  );
}
function CropRoom() {
  return (
    <section className="floor bg-paper">
      <div className="cap">
        <h2>The tall cousin does Instagram.</h2>
        <p>Phones are tall, so you drag the bright part to what matters, or keep it all on a blurred background. TikTok gets the whole wide picture, because a tall frame would eat most of its pixels.</p>
        <p>The page saves the copy and opens the app’s site. You press Post yourself, because we don’t pretend to be you.</p>
      </div>
      <Art>
        <defs><clipPath id="film"><rect width="960" height="540" rx="16" /></clipPath></defs>
        <g transform="translate(10 70) scale(.6)">
          <g className="legs" fill="none" stroke={INK} strokeLinecap="round"><path d="M430 530v90M560 530v90" strokeWidth="18" /><path d="M396 622h40M526 622h40" strokeWidth="26" /></g>
          <g clipPath="url(#film)"><g className="film"><Film /></g></g><rect className="dimL" x="-670" y="-6" width="674" height="552" fill="#fff" fillOpacity=".72" /><rect className="dimR" x="300" y="-6" width="670" height="552" fill="#fff" fillOpacity=".72" />
          <rect className="win" width="304" height="540" rx="22" fill="none" stroke={INK} strokeWidth="18" />
        </g>
        <g className="kept over" textAnchor="middle" fontSize="25" fontWeight="600" fill={INK}>{kept.map((line) => <text key={line} x="298" y="520">{line}</text>)}</g>
      </Art>
    </section>
  );
}

function Basement() {
  return (
    <section className="floor bg-loud">
      <div className="cap">
        <h2>The beats live in the basement.</h2>
        <p>Tunes is the tab for music you made. WAV, FLAC or MP3 goes in exactly as it is. It gets a cover, and meters that bounce along, so it looks like you know what you’re doing.</p>
        <p>Every beat has a drawer, even the scrapped ones. And when you finally fix the mix, you swap the sound and the link stays.</p>
      </div>
      <Art>
        <At x={14} y={98} name="meter"><Meter /></At>
        <At x={14} y={270}><Cabinet /></At>
        <At x={450} y={294} name="speaker"><Speaker /></At>
        <At x={450} y={214} name="star"><Tape /></At>
        {news.map((line) => <At key={line} x={426} y={42} name="news" over><Bubble w={316}>{line}</Bubble></At>)}
      </Art>
    </section>
  );
}

export function Tower() {
  const box = useRef<HTMLDivElement>(null);
  useScene(box, () => {
    const floors = gsap.utils.toArray<HTMLElement>(".floor", box.current);
    const [roof, bed, studio, crop, base] = floors.map((floor) => gsap.utils.selector(floor));
    const tl = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: box.current, start: "top top", end: "bottom bottom", scrub: 0.4 } });
    takes.tower = tl;
    const drop = (who: gsap.TweenTarget, at: number, from: number, to: number, time: number) => tl.fromTo(who, { x: 572, y: from }, { x: 572, y: to, duration: time, ease: "power1.in" }, at);
    gsap.set(box.current!.querySelectorAll(".jar, .blanket, .lamp, .ouch"), { transformOrigin: "50% 100%" });
    gsap.set(box.current!.querySelectorAll(".star"), { transformOrigin: "50% 50%" });
    gsap.set(roof(".strip"), { transformOrigin: "100% 0%" });
    // The camera
    FLOORS.slice(1).forEach(([start], i) => tl.to(".tower", { yPercent: -100 * (i + 1), duration: start - FLOORS[i][1], ease: "power2.inOut" }, FLOORS[i][1]));

    // Roof: the tape gives up, and the jar makes three out of one
    gsap.set(roof(".scared"), { autoAlpha: 0 });
    gsap.set(roof(".mini"), { x: 300, y: 503, autoAlpha: 0 });
    tl.to(roof(".strip"), { rotation: 70, duration: 0.14, ease: "power1.in" }, 0.04)
      .to(roof(".star"), { rotation: 15, duration: 0.12, ease: "power1.in" }, 0.06)
      .set(roof(".calm"), { autoAlpha: 0 }, 0.1).set(roof(".scared"), { autoAlpha: 1 }, 0.1)
      .to(roof(".star"), { y: 330, rotation: -8, duration: 0.28, ease: "power2.in" }, 0.2)
      .to(roof(".star"), { scale: 0.55, duration: 0.14 }, 0.36)
      .to(roof(".strip"), { y: 900, rotation: 260, duration: 0.6, ease: "power1.in" }, 0.34)
      .to(roof(".jar"), { keyframes: [{ scaleX: 1.14, scaleY: 0.86 }, { scaleX: 0.92, scaleY: 1.1 }, { scaleX: 1.08, scaleY: 0.94, rotation: -3 }, { scaleX: 0.96, scaleY: 1.05, rotation: 3 }, { scaleX: 1, scaleY: 1, rotation: 0 }], duration: 0.45, ease: "none" }, 0.48)
      .to(roof(".star"), { rotation: 340, scale: 0.2, duration: 0.3 }, 0.5).set(roof(".star"), { autoAlpha: 0 }, 0.8);
    [".m1", ".m2", ".m3"].forEach((name, i) => tl.set(roof(name), { autoAlpha: 1 }, 0.76 + i * 0.1).to(roof(name), { x: 572, duration: 0.2 }, 0.78 + i * 0.1).to(roof(name), { y: 1900, duration: 0.62, ease: "power1.in" }, 0.98 + i * 0.1));

    // Bedroom: straight to bed. The lamp goes off the way lamps do, at once
    let at: number = FLOORS[1][0];
    gsap.set(bed(".zz text"), { autoAlpha: 0 });
    drop(bed(".m2"), at - 0.3, -700, 1700, 0.8); drop(bed(".m3"), at - 0.18, -700, 1700, 0.8);
    tl.fromTo(bed(".star"), { x: 330, y: -326, scale: 0.3, rotation: 200 }, { x: 0, duration: 0.42 }, at - 0.18)
      .to(bed(".star"), { keyframes: { y: [-326, -390, 0], easeEach: "power1.in" }, scale: 1, rotation: 0, duration: 0.42 }, at - 0.18)
      .fromTo(bed(".blanket"), { y: 0, scaleY: 0.12 }, { y: 0, scaleY: 1, duration: 0.25, ease: "back.out(1.6)" }, at + 0.3)
      .fromTo(floors[1], { backgroundColor: "#ff9fbd", color: INK }, { backgroundColor: "#1b5c43", color: "#ffffff", duration: 0.01 }, at + 0.66)
      .set(bed(".glow"), { autoAlpha: 0 }, at + 0.66)
      .to(bed(".lamp"), { keyframes: { rotation: [0, 4, -2, 0] }, duration: 0.3 }, at + 0.62)
      .fromTo(bed(".zz text"), { autoAlpha: 0, x: -24, y: 34 }, { autoAlpha: 1, x: 0, y: 0, stagger: 0.09, duration: 0.14 }, at + 0.7);

    // Studio: fame, then the squeeze
    at = FLOORS[2][0];
    drop(studio(".m3"), at - 0.25, -700, 1700, 0.8);
    tl.fromTo(studio(".star"), { x: 200, scale: 0.25, rotation: -300 }, { x: 0, duration: 0.4 }, at - 0.15)
      .to(studio(".star"), { keyframes: { y: [-200, -190, 0], easeEach: "power1.in" }, scale: 1, rotation: 0, duration: 0.4 }, at - 0.15)
      .fromTo(studio(".bar"), { scaleX: 0 }, { scaleX: 1, transformOrigin: "0 50%", duration: 0.95 }, at + 0.25)
      .fromTo(studio(".mittL"), { x: -240 }, { x: 0, duration: 0.3, ease: "power2.in" }, at + 0.45).fromTo(studio(".mittR"), { x: 240 }, { x: 0, duration: 0.3, ease: "power2.in" }, at + 0.45)
      .to(studio(".mittL"), { x: 64, duration: 0.16 }, at + 0.75).to(studio(".mittR"), { x: -64, duration: 0.16 }, at + 0.75)
      .to(studio(".star"), { scaleX: 0.5, scaleY: 1.16, duration: 0.18 }, at + 0.73)
      .fromTo(studio(".ouch"), { autoAlpha: 0, scale: 0.5 }, { autoAlpha: 1, scale: 1, duration: 0.1, ease: "back.out(2)" }, at + 0.84);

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
      .to(crop(".kept"), { y: 26, duration: 0.1 }, at + 1.26);

    // Basement: a cassette falls on the speaker, and with every bounce it gets a better drawer
    at = FLOORS[4][0];
    gsap.set(base(".star, .speaker, .level"), { transformOrigin: "50% 100%" });
    gsap.set(base(".cone"), { transformOrigin: "50% 50%" });
    gsap.set(base(".news"), { autoAlpha: 0, transformOrigin: "50% 100%" });
    tl.fromTo(base(".star"), { y: -760, rotation: -50 }, { y: 0, rotation: 0, duration: 0.42, ease: "power2.in" }, at - 0.22)
      .to(base(".speaker"), { keyframes: { scaleY: [1, 0.93, 1.02, 1] }, duration: 0.16 }, at + 0.2);
    base(".level").forEach((one, i) => tl.fromTo(one, { scaleY: 0.08 }, { keyframes: { scaleY: [0.08, 0.95, 0.4, 0.8, 0.3, 1, 0.5, 0.9, 0.55, 1].map((high, n) => (n ? Math.max(0.12, high - ((i * 3 + n) % 4) * 0.09) : high)) }, duration: 1.36 }, at + 0.2));
    const picked = base(".drawer rect");
    MOVES.forEach((when, i) => {
      tl.to(base(".star"), { keyframes: { y: [0, -42, 0], rotation: [0, i % 2 ? 7 : -7, 0] }, duration: 0.2 }, at + when - 0.1)
        .to(base(".cone"), { keyframes: { scale: [1, 1.1, 1] }, duration: 0.14 }, at + when + 0.06)
        .set(picked, { fill: (n: number) => (n === 2 - i ? "#ffd23f" : "#ffffff") }, at + when);
      if (i) tl.set(base(".news")[i - 1], { autoAlpha: 0 }, at + when);
      tl.fromTo(base(".news")[i], { autoAlpha: 0, scale: 0.5 }, { autoAlpha: 1, scale: 1, duration: 0.08, ease: "back.out(2)", immediateRender: false }, at + when);
    });
    tl.to({}, { duration: 0.01 }, END - 0.01);
  });
  useGSAP((_, safe) => {
    // The title comes in word by word, once.
    const intro = safe!(() => {
      if (!running() || scrollY > 40) return;
      const title = SplitText.create(box.current!.querySelector("h1")!, { type: "words" });
      gsap.from(title.words, { y: 40, autoAlpha: 0, duration: 0.7, stagger: 0.05, ease: "expo.out", onComplete: () => title.revert() });
    });
    document.fonts.ready.then(intro as () => void);
  }, { scope: box });

  // Someone going through the page with the keyboard gets the camera to come along.
  const follow = (event: React.FocusEvent) => {
    const floor = (event.target as Element).closest(".floor");
    const i = floor ? [...floor.parentElement!.children].indexOf(floor) : -1;
    if (i < 0 || !running() || !(event.target as Element).matches(":focus-visible")) return;
    goTo(box.current!.offsetTop + ((FLOORS[i][0] + (i ? 0.45 : 0)) / END) * (box.current!.offsetHeight - innerHeight));
  };
  return (
    <div ref={box} className="reel" style={{ "--len": END * 88 + 100 } as React.CSSProperties} onFocus={follow}>
      <div className="shot"><div className="tower"><Roof /><Bedroom /><Studio /><CropRoom /><Basement /></div></div>
    </div>
  );
}
