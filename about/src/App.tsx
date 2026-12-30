import { useRef, useState } from "react";
import { Art, At, Bubble, Clip, Crate, Eyes, Film, Scared } from "./cast";
import { gsap, takes, useScene } from "./show";
import { Dropped, Out, Paste } from "./bits";
import { Tower } from "./Tower";

const KIT = "https://github.com/luvhscupid/clip-drop-kit";

function Why() {
  const box = useRef<HTMLElement>(null);
  useScene(box, () => {
    takes.why = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: ".art", start: "top 85%", end: "center 45%", scrub: 0.4 } })
      .fromTo(".c1", { x: -260, y: -60, rotation: -38 }, { x: 0, y: 0, rotation: 0, duration: 1 }, 0)
      .fromTo(".c2", { x: 300, y: -40, rotation: 44 }, { x: 0, y: 0, rotation: 0, duration: 1 }, 0)
      .fromTo(".c3", { x: 480, y: -50, rotation: 70 }, { x: 0, y: 0, rotation: 0, duration: 0.8 }, 0.25)
      .fromTo(".c4", { x: -420, y: -40, rotation: -80 }, { x: 0, y: 0, rotation: 0, duration: 0.55 }, 0.5)
      .fromTo(".t1", { scaleX: 0 }, { scaleX: 1, transformOrigin: "0 50%", duration: 0.3 }, 1.05)
      .fromTo(".t2", { scaleY: 0 }, { scaleY: 1, transformOrigin: "50% 0%", duration: 0.3 }, 1.25);
  });
  return (
    <section id="why" ref={box} className="gutter overflow-clip bg-paper band">
      <div className="split">
        <div>
          <h2>Why does this exist?</h2>
          <p className="mt-6">Because somebody wanted one nice place for their own clips and files, and a cool way to show them to friends.</p>
          <p className="mt-4">Everything it needed was already lying around for free. Drive could store. YouTube could play. GitHub could hold a page. Vercel could watch the door. They just never talked to each other.</p>
          <p className="mt-4">So cupid-drop is mostly tape. Very good tape, with a nice glass finish.</p>
        </div>
        <Art className="flow">
          <At x={188} y={420} s={1.12} name="c1"><Crate name="Drive" fill="#19c566" mouth="M-14 6h28" /></At>
          <At x={412} y={420} s={1.12} name="c2"><Crate name="YouTube" fill="#ff7a5c" mouth="M-18 0q18 24 36 0" /></At>
          <At x={300} y={232} s={1.12} name="c3"><Crate name="GitHub" fill="#7fd6ff" mouth="M-10 6q10-12 20 0" /></At>
          <At x={300} y={90} s={0.62} name="c4"><Crate name="Vercel" fill="#ff9fbd" mouth="M-14 2q14 12 28 0" /></At>
          <g transform="rotate(-2 300 336)"><path className="t1" d="M62 316h476v40H62z" fill="#ffd23f" stroke="#0c1f16" strokeWidth="5" /></g>
          <g transform="rotate(3 300 440)"><path className="t2" d="M279 372h42v148h-42z" fill="#ffd23f" stroke="#0c1f16" strokeWidth="5" /></g>
        </Art>
      </div>
    </section>
  );
}

const small = [
  ["The light", "The glow around a clip takes its colours from the clip and keeps up with it, once your browser has worked them out."],
  ["The pencil", "Title, note and subtitles change right beside the clip, and the clip plays on while you do it."],
  ["The subtitles", "Written from speech inside your own browser. It mishears things. So do your friends."],
  ["The pile", "After a game, My PC shows what OBS saved. Pick the good ones. The rest stays between you and your disk."],
];
const shouts = [
  { x: 160, y: 440, w: 196, text: "free the cow" },
  { x: 520, y: 268, w: 130, text: "bro??" },
  { x: 440, y: 440, w: 276, text: "the duck is innocent" },
];
function Friends() {
  const box = useRef<HTMLElement>(null);
  useScene(box, () => {
    gsap.set(".shout", { transformOrigin: "50% 100%" });
    gsap.set(".naked", { transformOrigin: "50% 50%" });
    const tl = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: ".art", start: "top 80%", end: "center 42%", scrub: 0.4 } })
      .fromTo(".naked", { x: 0, rotation: 0 }, { keyframes: { x: [0, -7, 7, -7, 7, 0], rotation: [0, -2, 2, -2, 2, 0] }, duration: 0.45 }, 0)
      .fromTo(".card", { x: 520, y: -60, rotation: 24 }, { x: 0, y: 0, rotation: 0, duration: 0.5, ease: "power1.out" }, 0.3)
      .fromTo(".run", { scaleX: 0 }, { scaleX: 1, transformOrigin: "0 50%", duration: 1 }, 0.85);
    takes.friends = tl;
    gsap.utils.toArray<SVGGElement>(".shout").forEach((one, i) => tl.fromTo(one, { autoAlpha: 0, scale: 0.4 }, { autoAlpha: 1, scale: 1, duration: 0.12, ease: "back.out(2)" }, 1.02 + i * 0.32));
  });
  return (
    <section id="friends" ref={box} className="gutter overflow-clip bg-set band">
      <div className="split">
        <div>
          <h2>Your friends get one link.</h2>
          <p className="mt-6">Press Share, copy it, done. In a chat it doesn’t show up naked: it wears a picture and a title. They press it and watch. No account, no app, no excuse.</p>
          <p className="mt-4">Comments sit on the play bar, at the second they’re about. They’re all yours until you open a clip or a beat to everyone. Then anybody can write there, no name needed, and you can take out whatever you like.</p>
        </div>
        <Art className="flow">
          <rect x="112" y="24" width="376" height="560" rx="46" fill="#0c1f16" /><rect x="132" y="44" width="336" height="520" rx="30" fill="#fff" />
          <At x={300} y={92} name="naked"><rect x="-142" y="-22" width="284" height="44" rx="14" fill="#d9f5ea" /><path d="M-118 0h210" stroke="#1c7f5c" strokeWidth="9" strokeLinecap="round" strokeDasharray="46 16 24 16" /></At>
          <At x={300} y={236} name="card"><rect x="-150" y="-98" width="300" height="238" rx="20" fill="#ffd23f" stroke="#0c1f16" strokeWidth="6" /><svg x="-134" y="-82" width="268" height="151" viewBox="0 0 960 540"><Film /></svg><text x="-132" y="106" fontSize="27" fontFamily="Archivo" fontWeight="700" fill="#0c1f16">The good one</text></At>
          <path d="M170 516h260" stroke="#c9d6cf" strokeWidth="12" strokeLinecap="round" /><path className="run" d="M170 516h208" stroke="#ff5c3d" strokeWidth="12" strokeLinecap="round" />
          {[206, 290, 362].map((x) => <circle key={x} cx={x} cy="516" r="11" fill="#0c1f16" />)}
          {shouts.map(({ x, y, w, text }) => <At key={text} x={x} y={y} name="shout" over><Bubble w={w}>{text}</Bubble></At>)}
        </Art>
      </div>
      <h3 className="mt-20">Small things that moved in</h3>
      <dl className="mt-8 grid gap-x-[7vw] gap-y-8 md:grid-cols-2">
        {small.map(([name, text]) => <div key={name}><dt className="font-show text-xl leading-tight font-bold">{name}</dt><dd className="mt-2 max-w-[34em]">{text}</dd></div>)}
      </dl>
    </section>
  );
}

const truths = [
  ["Everyone with the link can watch", "Your page is open, with every clip, beat and file on it. That includes your voice chat, and what you said about your own team."],
  ["The copy can be bigger", "If your clip was small, its 4K copy for YouTube can end up bigger than the original. Yes, we know."],
  ["YouTube has limits", "15 minutes a video until you verify your account, then 12 hours or 256 GB. Your own cupid-drop starts at 100 uploads a day. If you need more, please drink some water."],
  ["Drive gets tired", "When a file is downloaded a lot, Google holds it back for a while. Clips hide behind YouTube. Beats can’t, and a big WAV gets there sooner than an MP3."],
  ["Nobody checks the guest list", "Open a clip for comments and strangers can write there too. Links, repeats and floods are turned away. Bad taste gets in."],
  ["None of those apps know us", "cupid-drop isn’t made by or connected to Google, YouTube, TikTok or Instagram. They’ve never even waved."],
];
function Honest() {
  const box = useRef<HTMLElement>(null);
  const [mb, setMb] = useState(500);
  const count = Math.floor(15000 / mb);
  useScene(box, () => {
    gsap.fromTo(".pile", { clipPath: "inset(100% 0 0 0)" }, { clipPath: "inset(0% 0 0 0)", ease: "none", scrollTrigger: { trigger: ".pile", start: "top 90%", end: "bottom 65%", scrub: 0.4 } });
  });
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
        <h2>Go ahead, try&nbsp;it. Here’s the instruction.</h2>
        <p className="my-6">Paste this to an AI agent that can run commands on your computer. It does the boring part.</p>
        <Paste text={`Read ${KIT}/blob/main/SETUP-FOR-AGENTS.md and set up my own clip-drop.`} />
        <p className="mt-5 text-base">Rather read first? Good instinct. Here’s the <Out to={`${KIT}/blob/main/SETUP-FOR-AGENTS.md`}>setup file</Out> and <Out to={KIT}>all the code</Out>, MIT licensed.</p>
        <h3 className="mt-10">Two honest things about the box</h3>
        <p className="mt-4">It was packed again on December 30. It has the clips, the 4K copies, the subtitles, Tunes, the glow and your own comments. Your friends’ comments and the picture in the chat are in it too, as extras: each needs a small server of its own.</p>
        <p className="mt-4">And so far it has only been tested with pretend accounts. If yours is the first real one, congratulations, and please tell us what broke.</p>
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

function End() {
  const box = useRef<HTMLElement>(null);
  useScene(box, () => {
    gsap.set(".scared", { autoAlpha: 0 });
    gsap.set(".last", { transformOrigin: "50% 100%" });
    gsap.set(".flap", { transformOrigin: "100% 0%" });
    takes.end = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: box.current, start: "top 75%", end: "max", scrub: 0.4 } })
      .to(".flap", { rotation: 60, duration: 0.3 }, 0.2).to(".last", { rotation: 14, duration: 0.3 }, 0.25)
      .set(".calm", { autoAlpha: 0 }, 0.45).set(".scared", { autoAlpha: 1 }, 0.45)
      .to(".last", { y: 128, rotation: 0, duration: 0.22, ease: "power2.in" }, 0.5)
      .to(".last", { keyframes: [{ scaleX: 1.16, scaleY: 0.8 }, { scaleX: 0.95, scaleY: 1.07 }, { scaleX: 1, scaleY: 1 }], duration: 0.24 }, 0.72)
      .set(".scared", { autoAlpha: 0 }, 0.86).set(".calm", { autoAlpha: 1 }, 0.86);
  });
  return (
    <footer ref={box} className="gutter relative overflow-clip bg-ink band text-paper">
      <div className="split">
        <div className="relative z-1">
          <p className="font-show text-[clamp(42px,8vw,116px)] leading-none font-bold tracking-tight">Go drop something.</p>
          <p className="mt-6">Drive is awake now. It would be rude not to.</p>
          <p className="row mt-6 text-base [&>a]:inline-flex [&>a]:min-h-11 [&>a]:items-center"><Out to={KIT}>cupid-drop on GitHub</Out></p>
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
  useScene(bar, () => {
    gsap.fromTo(bar.current, { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: true } });
  });
  return <div ref={bar} className="tape" aria-hidden="true" />;
}

export const App = () => (
  <><main><Tower /><Why /><Friends /><Honest /><Get /></main><End /><Tape /><Dropped /></>
);
