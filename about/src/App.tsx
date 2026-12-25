import { useRef, useState } from "react";
import { Art, At, Brain, Clip, Crate, Eyes, parcels, Scared, Test, Work } from "./cast";
import { gsap, MOVING, useGSAP } from "./show";
import { Dropped, Out, Paste } from "./bits";
import { Tower } from "./Tower";

const KIT = "https://github.com/luvhscupid/clip-drop-kit";

function Why() {
  const box = useRef<HTMLElement>(null);
  useGSAP(() => {
    gsap.matchMedia().add(MOVING, () => {
      gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: ".art", start: "top 85%", end: "center 45%", scrub: 0.4 } })
        .fromTo(".c1", { x: -260, y: -60, rotation: -38 }, { x: 0, y: 0, rotation: 0, duration: 1 }, 0)
        .fromTo(".c2", { x: 300, y: -40, rotation: 44 }, { x: 0, y: 0, rotation: 0, duration: 1 }, 0)
        .fromTo(".c3", { x: 480, y: -50, rotation: 70 }, { x: 0, y: 0, rotation: 0, duration: 0.8 }, 0.25)
        .fromTo(".t1", { scaleX: 0 }, { scaleX: 1, transformOrigin: "0 50%", duration: 0.3 }, 1.05)
        .fromTo(".t2", { scaleY: 0 }, { scaleY: 1, transformOrigin: "50% 0%", duration: 0.3 }, 1.25);
    });
  }, { scope: box });
  return (
    <section id="why" ref={box} className="gutter overflow-clip bg-paper band">
      <div className="split">
        <div>
          <h2>Why does this exist?</h2>
          <p className="mt-6">Because somebody wanted one nice place for their own clips and files, and a cool way to show them to friends.</p>
          <p className="mt-4">Everything it needed was already lying around for free. Drive could store. YouTube could play. GitHub could hold a page. They just never talked to each other.</p>
          <p className="mt-4">So clip-drop is mostly tape. Very good tape, with a nice glass finish.</p>
        </div>
        <Art className="flow">
          <At x={188} y={420} s={1.12} name="c1"><Crate name="Drive" fill="#19c566" mouth="M-14 6h28" /></At>
          <At x={412} y={420} s={1.12} name="c2"><Crate name="YouTube" fill="#ff7a5c" mouth="M-18 0q18 24 36 0" /></At>
          <At x={300} y={232} s={1.12} name="c3"><Crate name="GitHub" fill="#7fd6ff" mouth="M-10 6q10-12 20 0" /></At>
          <g transform="rotate(-2 300 336)"><path className="t1" d="M62 316h476v40H62z" fill="#ffd23f" stroke="#0c1f16" strokeWidth="5" /></g>
          <g transform="rotate(3 300 440)"><path className="t2" d="M279 372h42v148h-42z" fill="#ffd23f" stroke="#0c1f16" strokeWidth="5" /></g>
        </Art>
      </div>
    </section>
  );
}

const truths = [
  ["Everyone with the link can watch", "Your page and every clip on it are open. That includes your voice chat, and what you said about your own team."],
  ["The copy can be bigger", "If your clip was small, its 4K copy for YouTube can end up bigger than the original. Yes, we know."],
  ["YouTube has limits", "15 minutes a video until you verify your account, then 12 hours or 256 GB. Your own clip-drop starts at 100 uploads a day. If you need more, please drink some water."],
  ["Drive gets tired", "When a file is downloaded a lot, Google holds it back for a while. That’s another reason YouTube does the playing."],
  ["The setup is brand new", "So far it has only been tested with pretend accounts. If yours is the first real one, congratulations, and please tell us what broke."],
  ["None of those apps know us", "clip-drop isn’t made by or connected to Google, YouTube, TikTok or Instagram. They’ve never even waved."],
];
function Honest() {
  const box = useRef<HTMLElement>(null);
  const [mb, setMb] = useState(500);
  const count = Math.floor(15000 / mb);
  useGSAP(() => {
    gsap.matchMedia().add(MOVING, () => {
      gsap.fromTo(".pile", { clipPath: "inset(100% 0 0 0)" }, { clipPath: "inset(0% 0 0 0)", ease: "none", scrollTrigger: { trigger: ".pile", start: "top 90%", end: "bottom 65%", scrub: 0.4 } });
    });
  }, { scope: box });
  return (
    <section id="honest" ref={box} className="gutter bg-ink band text-paper">
      <div className="split">
        <div>
          <h2>The small print, in normal size print.</h2>
          <p className="mt-6">A free Google account comes with up to 15&nbsp;GB, and Gmail and Photos eat from the same plate. Drag to see how many clips that is.</p>
          <label htmlFor="mb" className="mt-6 block font-bold">One clip is <span className="tabular-nums">{mb}</span>&nbsp;MB</label>
          <input id="mb" type="range" min="50" max="1000" step="25" value={mb} onChange={(event) => setMb(+event.target.value)} className="h-11 w-full max-w-md accent-tape" />
          <p><span className="font-show text-5xl font-bold tabular-nums text-tape">{count}</span> clips, if your Drive starts empty. It doesn’t.</p>
        </div>
        <div className="bin" role="img" aria-label={`A box filled with ${count} clips`}>
          <div className="pile" style={{ gridTemplateColumns: `repeat(${Math.ceil(Math.sqrt(count * 1.2))}, minmax(0, 1fr))` }}>{Array.from({ length: count }, (_, i) => <i key={i} />)}</div>
        </div>
      </div>
      <dl className="mt-16 grid gap-x-[7vw] gap-y-10 md:grid-cols-2">
        {truths.map(([name, text]) => <div key={name}><dt className="font-show text-xl leading-tight font-bold text-tape">{name}</dt><dd className="mt-2 max-w-[34em]">{text}</dd></div>)}
      </dl>
    </section>
  );
}

const left = [
  ["3", "sign-ins", "GitHub, Vercel and Google. The free plans are enough. Vercel’s is for personal use, not for a business."],
  ["1", "Google form", "About a dozen boxes. Nobody has ever enjoyed it, but it’s only once."],
  ["1", "look at your iPhone", "Face ID makes your key to the page. No iPhone? Then you sign in with Google’s window, about once an hour."],
];
const Get = () => (
  <section id="get" className="gutter bg-tape band">
    <div className="split items-start!">
      <div>
        <h2>Go ahead, try it. Here’s the instruction.</h2>
        <p className="my-6">Paste this to an AI agent that can run commands on your computer. It does the boring part.</p>
        <Paste text={`Read ${KIT}/blob/main/SETUP-FOR-AGENTS.md and set up my own clip-drop.`} />
        <p className="mt-5 text-base">Rather read first? Good instinct. Here’s the <Out to={`${KIT}/blob/main/SETUP-FOR-AGENTS.md`}>setup file</Out> and <Out to={KIT}>all the code</Out>, MIT licensed.</p>
      </div>
      <div>
        <h3>What’s left for you</h3>
        <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-7">
          {left.map(([n, name, text]) => <div key={name} className="contents"><dt className="font-show text-6xl leading-[.8] font-bold">{n}</dt><dd><b className="block">{name}</b>{text}</dd></div>)}
        </dl>
      </div>
    </div>
  </section>
);

const steps = [
  [<Brain key="b" />, "Brain", "writes a short plan. Nothing is built until you say yes."],
  [<Test key="t1" />, "Test", "sets the checks. They have to fail first, so nobody can cheat with an empty one."],
  [<Work key="w" />, "Work", "builds it in a separate copy of your project."],
  [<Test key="t2" />, "Test", "runs the checks. If one fails, Work gets it back with the exact error."],
  [<Test key="t3" happy />, "All passed?", "Test has a last look, and it’s yours."],
] as const;
const ideas = ["make a page where my friends drop their photos from our trip", "make a page that shows whose turn it is to do the dishes, with proof", "make a soundboard of my friends’ best voice messages", "make a scoreboard for our game nights that remembers who cheats", "make a page for my cat, with a counter for things knocked off tables", "make a page that keeps every recipe my mom sends me in one place", "make a countdown page for our next holiday, with way too much confetti"];

function Belt() {
  const box = useRef<HTMLDivElement>(null);
  useGSAP(() => {
    gsap.matchMedia().add(MOVING, () => {
      const track = box.current!.querySelector<HTMLElement>(".track")!;
      const tl = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: box.current, start: "top top", end: "bottom bottom", scrub: 0.4, invalidateOnRefresh: true } });
      tl.fromTo(track, { x: 0 }, { x: () => document.documentElement.clientWidth - track.scrollWidth, duration: 4 }, 0);
      const parcel = gsap.utils.toArray<SVGGElement>(".parcel");
      gsap.set(box.current!.querySelectorAll(".mate, .parcel"), { transformOrigin: "50% 100%" });
      gsap.set(parcel, { autoAlpha: (i: number) => (i ? 0 : 1) });
      gsap.utils.toArray<SVGGElement>(".mate").forEach((mate, i) => {
        tl.fromTo(mate, { rotation: 0 }, { keyframes: { rotation: [0, -7, 9, 0], y: [0, -14, 8, 0] }, duration: 0.6 }, Math.max(0, i - 0.3));
        if (i) tl.set(parcel[i - 1], { autoAlpha: 0 }, i - 0.02).set(parcel[i], { autoAlpha: 1 }, i - 0.02).fromTo(parcel[i], { scaleX: 1.25, scaleY: 0.75 }, { scaleX: 1, scaleY: 1, duration: 0.2, ease: "back.out(3)", immediateRender: false }, i - 0.02);
      });
    });
  }, { scope: box });
  return (
    <div ref={box} className="belt">
      <div className="hall">
        <ol className="track">
          {steps.map(([who, name, text], i) => (
            <li key={i}><p><b className="font-show text-2xl">{name}</b> {text}</p><svg viewBox="0 0 200 180" aria-hidden="true"><g className="mate">{who}</g></svg></li>
          ))}
        </ol>
        <svg className="load" viewBox="-100 -90 200 160" aria-hidden="true">{parcels.map((one, i) => <g key={i} className="parcel">{one}</g>)}</svg>
      </div>
    </div>
  );
}
function Team() {
  const [idea, setIdea] = useState(0);
  return (
    <section id="team" className="bg-set">
      <div className="gutter pt-[clamp(64px,11vw,150px)] pb-10">
        <h2>Want to make a thing like this?</h2>
        <div className="split mt-6 items-start!">
          <p>clip-drop’s first version came out of three <Out to="https://cupidjs.pages.dev/">Cupid.js</Out> jobs, all on one day: December 22, 2026. The uploader, the first page and the script for OBS. After that, Claude kept building on it directly, so Cupid.js doesn’t get to take credit for the glass.</p>
          <p>Cupid.js is a free plugin for Claude Code. You keep talking to the agent you already trust, and when there’s something to build, it calls in a team. It’s young, like everything here, so read what it asks you before you say yes.</p>
        </div>
      </div>
      <Belt />
      <div className="gutter pt-12 pb-[clamp(64px,11vw,150px)]">
        <div className="split items-start!">
          <Paste title="First, give your agent this" text="Read https://cupidjs.pages.dev/setup.md and set up Cupid.js for me." />
          <Paste title="Then ask for something" text={`/js:exec ${ideas[idea]}`} more={<button type="button" className="link" onClick={() => setIdea((n) => (n + 1) % ideas.length)}>Another idea</button>} />
        </div>
        <p className="mt-6 text-base">Idea still blurry? Start it with <b translate="no">/js:think</b> and you talk it through first. It’s tested on Windows and Linux, and it asks before it installs anything.</p>
      </div>
    </section>
  );
}

function End() {
  const box = useRef<HTMLElement>(null);
  useGSAP(() => {
    gsap.matchMedia().add(MOVING, () => {
      gsap.set(".scared", { autoAlpha: 0 });
      gsap.set(".last", { transformOrigin: "50% 100%" });
      gsap.set(".flap", { transformOrigin: "100% 0%" });
      gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: box.current, start: "top 75%", end: "max", scrub: 0.4 } })
        .to(".flap", { rotation: 60, duration: 0.3 }, 0.2).to(".last", { rotation: 14, duration: 0.3 }, 0.25)
        .set(".calm", { autoAlpha: 0 }, 0.45).set(".scared", { autoAlpha: 1 }, 0.45)
        .to(".last", { y: 128, rotation: 0, duration: 0.22, ease: "power2.in" }, 0.5)
        .to(".last", { keyframes: [{ scaleX: 1.16, scaleY: 0.8 }, { scaleX: 0.95, scaleY: 1.07 }, { scaleX: 1, scaleY: 1 }], duration: 0.24 }, 0.72)
        .set(".scared", { autoAlpha: 0 }, 0.86).set(".calm", { autoAlpha: 1 }, 0.86);
    });
  }, { scope: box });
  return (
    <footer ref={box} className="gutter relative overflow-clip bg-ink band text-paper">
      <div className="split">
        <div className="relative z-1">
          <p className="font-show text-[clamp(42px,8vw,116px)] leading-none font-bold tracking-tight">Go drop something.</p>
          <p className="mt-6">Drive is awake now. It would be rude not to.</p>
          <p className="mt-2"><b>-cupid.js</b> (“js” means “just”)</p>
          <p className="row mt-6 text-base [&>a]:inline-flex [&>a]:min-h-11 [&>a]:items-center"><Out to={KIT}>clip-drop on GitHub</Out><Out to="https://github.com/luvhscupid/cupid.js">Cupid.js on GitHub</Out></p>
        </div>
        <Art className="flow">
          <path d="M330 218L1600 10" stroke="#fff" strokeWidth="13" strokeLinecap="round" />
          <At x={300} y={330} s={1.4} name="last"><rect x="-76" y="-53" width="152" height="102" rx="19" fill="#fff" /><g fill="none" stroke="#fff" strokeLinecap="round"><path d="M-26 46v18M26 46v18" strokeWidth="9" /><path d="M-40 65h18M22 65h18" strokeWidth="12" /></g><Clip feet={false} face={<g><g className="calm"><Eyes /></g><g className="scared off"><Scared /></g></g>} /></At>
          <g className="flap"><path d="M262 206l84-14 8 84-80 12z" fill="#ffd23f" /></g>
        </Art>
      </div>
    </footer>
  );
}

function Tape() {
  const bar = useRef<HTMLDivElement>(null);
  useGSAP(() => {
    gsap.matchMedia().add(MOVING, () => { gsap.fromTo(bar.current, { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: true } }); });
  });
  return <div ref={bar} className="tape" aria-hidden="true" />;
}

export const App = () => (
  <><main><Tower /><Why /><Honest /><Get /><Team /></main><End /><Tape /><Dropped /></>
);
