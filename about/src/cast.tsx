// Everybody who appears. Drawn for this page.
import type { ReactNode } from "react";

const INK = "#0c1f16";
const stroke = { fill: "none", stroke: INK, strokeLinecap: "round", strokeLinejoin: "round" } as const;

// One frame, 600 by 600, for every scene. Things may stick out of it.
export const Art = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <div className={`art ${className}`}><svg viewBox="0 0 600 600" preserveAspectRatio="xMaxYMax" aria-hidden="true">{children}</svg></div>
);
// Someone in the scene. The outer group stands still, the inner one is what GSAP moves. over: words, which stay on top of the 3D film.
export const At = ({ x, y, s = 1, name, over, children }: { x: number; y: number; s?: number; name?: string; over?: boolean; children: ReactNode }) => (
  <g className={over ? "over" : undefined} transform={`translate(${x} ${y}) scale(${s})`}><g className={name}>{children}</g></g>
);
export const Bubble = ({ w, children }: { w: number; children: ReactNode }) => (
  <g><path d={`M${-w / 2 + 18}-30h${w - 36}a18 18 0 0118 18v24a18 18 0 01-18 18H14L0 48V30h${-w / 2 + 18}a18 18 0 01-18-18v-24a18 18 0 0118-18z`} fill="#fff" stroke={INK} strokeWidth="5" strokeLinejoin="round" /><text y="8" textAnchor="middle" fontSize="23" fontWeight="600" fill={INK}>{children}</text></g>
);

export const Eyes = () => (
  <g><circle cx="-18" cy="-8" r="13" fill="#fff" /><circle cx="18" cy="-8" r="13" fill="#fff" /><circle cx="-16" cy="-4" r="6.5" fill={INK} /><circle cx="20" cy="-4" r="6.5" fill={INK} /><path d="M-9 14q9 9 18 0" {...stroke} strokeWidth="4.5" /></g>
);
export const Scared = () => (
  <g><circle cx="-18" cy="-8" r="16" fill="#fff" /><circle cx="18" cy="-8" r="16" fill="#fff" /><circle cx="-17" cy="-1" r="5" fill={INK} /><circle cx="19" cy="-1" r="5" fill={INK} /><ellipse cx="0" cy="19" rx="8" ry="9" fill={INK} /></g>
);
export const Shades = () => (
  <g><path d="M-38-16h76" {...stroke} strokeWidth="6" /><path d="M-35-16h30q0 22-15 22t-15-22zM5-16h30q0 22-15 22T5-16z" fill={INK} /><path d="M-28-10h6M12-10h6" stroke="#fff" strokeWidth="4" strokeLinecap="round" /><path d="M-7 17q11 6 18-4" {...stroke} strokeWidth="4.5" /></g>
);
export const Nap = () => (
  <g><path d="M-29-5q10 9 21 0M8-5q10 9 21 0" {...stroke} strokeWidth="5" /><ellipse cx="0" cy="16" rx="5" ry="6" fill={INK} /><path d="M-64-40q36-44 98-30l-6 28z" fill="#ff5c3d" /><path d="M-68-40h98" stroke="#fff" strokeWidth="14" strokeLinecap="round" /><circle cx="38" cy="-68" r="12" fill="#fff" /></g>
);
// A clip is its own picture with feet.
export function Clip({ face = <Eyes />, feet = true }: { face?: ReactNode; feet?: boolean }) {
  return (
    <g>
      {feet && <><path d="M-26 40v24M26 40v24" {...stroke} strokeWidth="8" /><path d="M-40 65h18M22 65h18" {...stroke} strokeWidth="11" /></>}
      <rect x="-72" y="-49" width="144" height="94" rx="15" fill={INK} />
      <rect x="-63" y="-40" width="126" height="76" rx="8" fill="#4fc3e8" />
      <circle cx="43" cy="-22" r="9" fill="#ffd23f" />
      <path d="M-63 14q24-24 48-6t40-4 38 2v22a8 8 0 01-8 8h-110a8 8 0 01-8-8z" fill="#1c7f5c" />
      {face}
    </g>
  );
}
export const Tall = () => (
  <g>
    <path d="M-17 92v22M17 92v22" {...stroke} strokeWidth="8" /><path d="M-31 115h18M13 115h18" {...stroke} strokeWidth="11" />
    <rect x="-49" y="-92" width="98" height="188" rx="15" fill={INK} /><rect x="-40" y="-83" width="80" height="170" rx="8" fill="#4fc3e8" />
    <circle cx="22" cy="-62" r="9" fill="#ffd23f" /><path d="M-40 34q22-22 42-6t38-4v55a8 8 0 01-8 8h-64a8 8 0 01-8-8z" fill="#1c7f5c" />
    <g transform="translate(0 -18) scale(.9)"><Eyes /></g>
  </g>
);
export const Jar = () => (
  <g>
    <path d="M-88 128v-22M88 128v-22" {...stroke} strokeWidth="17" />
    <rect x="-112" y="-128" width="224" height="244" rx="58" fill="#fff" opacity=".5" /><rect x="-112" y="-128" width="224" height="244" rx="58" fill="none" stroke="#fff" strokeWidth="6" />
    <path d="M-90-54q0-50 48-50M90 46q0 50-48 50" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
    <circle cx="-36" cy="-24" r="12" fill={INK} /><circle cx="36" cy="-24" r="12" fill={INK} /><path d="M-20 2q20 20 40 0" {...stroke} strokeWidth="7" />
    <text y="70" textAnchor="middle" fontSize="28" fontFamily="Archivo" fontWeight="700" fill={INK}>clip-drop</text>
  </g>
);
export const Bed = () => (
  <g>
    <path d="M-250 150V-90q0-26 26-26h60q26 0 26 26V60M250 150V10" {...stroke} strokeWidth="20" />
    <rect x="-250" y="56" width="500" height="66" rx="16" fill="#fff" /><path d="M-216 40q-6-54 50-50h84q46 4 40 58z" fill="#fff" stroke={INK} strokeWidth="7" />
  </g>
);
export const Blanket = () => (
  <g><path d="M-160 0q40-20 80 0t80 0 80 0 80 0 80 0V146a16 16 0 01-16 16h-368a16 16 0 01-16-16z" fill="#ffd23f" stroke={INK} strokeWidth="7" strokeLinejoin="round" /><path d="M-160 0q40-20 80 0t80 0 80 0 80 0 80 0v34q-40 20-80 0t-80 0-80 0-80 0-80 0z" fill="#fff" stroke={INK} strokeWidth="7" strokeLinejoin="round" /><path d="M-116 76h44M-20 112h44M88 74h44M150 124h36M-110 130h30" stroke="#ff5c3d" strokeWidth="10" strokeLinecap="round" /></g>
);
export const Lamp = () => <g><path d="M0 0V420" {...stroke} strokeWidth="10" /><path d="M-54 44q4-48 54-48t54 48z" fill={INK} /><g className="glow"><path d="M-44 50L-108 420H108L44 50z" fill="#fff" opacity=".28" /><circle cy="48" r="16" fill="#fff" /></g></g>;
export const Tv = () => (
  <g>
    <path d="M-120 190l-34 52M120 190l34 52M-40-190l-70-80M40-190l66-86" {...stroke} strokeWidth="14" /><circle cx="-112" cy="-272" r="14" fill="#ff5c3d" /><circle cx="108" cy="-278" r="14" fill="#ff5c3d" />
    <rect x="-270" y="-194" width="540" height="394" rx="44" fill={INK} /><rect x="-240" y="-166" width="480" height="300" rx="24" fill="#ff7fa6" />
    <path d="M0-166L-190 134h380z" fill="#ffd3de" /><ellipse cy="108" rx="150" ry="18" fill="#d9486f" />
    <rect x="-200" y="160" width="400" height="12" rx="6" fill="#fff" opacity=".35" /><rect className="bar" x="-200" y="160" width="400" height="12" rx="6" fill="#ff5c3d" />
  </g>
);
export const Mitt = () => <g><path d="M-300-26h210v52h-210z" fill="#ff5c3d" /><path d="M-96-84h44q20 0 20 20V64q0 20-20 20h-44q-20 0-20-20V-64q0-20 20-20z" fill={INK} /></g>;

export function Film() {
  return (
    <g>
      <path d="M0 0h960v540H0z" fill="#7fd6ff" /><circle cx="520" cy="290" r="118" fill="#ffd23f" />
      <path d="M0 350q120-90 250-30t260-20 220 10 230-30v260H0z" fill="#1c7f5c" /><path d="M0 420h960v120H0z" fill={INK} /><path d="M0 420h960v14H0z" fill="#19c566" />
      <path d="M70 160h180l70 262H0z" fill="#fff" opacity=".6" /><ellipse cx="160" cy="140" rx="116" ry="32" fill="#e4eef5" /><path d="M60 146h200q-30 30-100 30T60 146z" fill="#8fa5c0" /><path d="M106 118q8-62 54-62t54 62z" fill="#ff7fa6" /><circle cx="96" cy="148" r="7" fill="#ffd23f" /><circle cx="160" cy="155" r="7" fill="#ff5c3d" /><circle cx="224" cy="148" r="7" fill="#ffd23f" />
      <g transform="translate(160 290) rotate(-14)"><path d="M-46 14v36M-24 18v34M20 18v34M42 14v36" stroke="#fff" strokeWidth="12" strokeLinecap="round" /><rect x="-60" y="-34" width="116" height="60" rx="28" fill="#fff" /><path d="M-30-34h34q4 24-16 26t-18-26zM20 26q0-22 18-22t16 16z" fill={INK} /><path d="M-60-10q-26 4-22 34" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" /><rect x="44" y="-58" width="50" height="48" rx="18" fill="#fff" /><path d="M52-20h36a8 8 0 010 18H60a8 8 0 01-8-18z" fill="#ffb0b8" /><circle cx="62" cy="-38" r="5" fill={INK} /><circle cx="80" cy="-38" r="5" fill={INK} /><path d="M50-54l-10-12M88-56l10-10" stroke="#ffd9a0" strokeWidth="7" strokeLinecap="round" /></g>
      <g transform="translate(490 330)"><path d="M-74 72h140l22-12" fill="none" stroke="#ff5c3d" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" /><circle cx="-44" cy="90" r="12" fill="#fff" /><circle cx="40" cy="90" r="12" fill="#fff" /><path d="M-52-6q-54-10-46-62" fill="none" stroke="#f08a24" strokeWidth="15" strokeLinecap="round" /><path d="M-34 20v44M26 20v44" stroke="#f08a24" strokeWidth="19" strokeLinecap="round" /><rect x="-62" y="-32" width="112" height="66" rx="32" fill="#f08a24" /><path d="M-34-30v24M-14-32v24M6-32v20" stroke="#b85a10" strokeWidth="8" strokeLinecap="round" /><path d="M22-86l6-32 24 18h18l24-18 4 32z" fill="#f08a24" /><circle cx="60" cy="-62" r="42" fill="#f08a24" /><path d="M24-76h74" stroke={INK} strokeWidth="7" /><path d="M28-76h30q0 22-15 22t-15-22zM64-76h30q0 22-15 22T64-76z" fill={INK} /><path d="M50-40q10 10 20 0" {...stroke} strokeWidth="5" /></g>
      <g transform="translate(818 376)"><path d="M-12 40v26M16 40v26M-22 68h20M8 68h20" stroke="#ff7a2e" strokeWidth="8" strokeLinecap="round" /><path d="M-58-4q-14-26-22-20t10 44q14 28 60 28 50 0 54-40 0-28-32-26-34 6-70 14z" fill="#fff6d8" /><circle cx="34" cy="-46" r="32" fill="#fff6d8" /><path d="M58-50h36a9 9 0 010 18H60z" fill="#ff7a2e" /><circle cx="42" cy="-52" r="6" fill={INK} /><path d="M-30 6q26 26 54 0" fill="none" stroke="#dcc894" strokeWidth="7" strokeLinecap="round" /></g>
    </g>
  );
}

export function Crate({ name, fill, mouth }: { name: string; fill: string; mouth: string }) {
  return <g><rect x="-90" y="-80" width="180" height="160" rx="14" fill={fill} stroke={INK} strokeWidth="8" /><circle cx="-26" cy="-22" r="10" fill={INK} /><circle cx="26" cy="-22" r="10" fill={INK} /><path d={mouth} {...stroke} strokeWidth="7" /><text y="56" textAnchor="middle" fontSize="25" fontFamily="Archivo" fontWeight="700" fill={INK}>{name}</text></g>;
}

export const Brain = () => (
  <g><path d="M52 138q-34-4-32-36 2-22 22-26-2-40 34-42 14-20 40-12 30-2 34 28 32 8 28 40 4 40-34 46-20 18-46 6-28 14-46-4z" fill="#fff" stroke={INK} strokeWidth="6" /><path d="M100 26q-10 18 4 30t-4 26M52 62q14 2 16 16M148 58q-16 2-16 18" fill="none" stroke="#ff7fa6" strokeWidth="7" strokeLinecap="round" /><circle cx="74" cy="102" r="20" fill="#fff" stroke={INK} strokeWidth="6" /><circle cx="126" cy="102" r="20" fill="#fff" stroke={INK} strokeWidth="6" /><path d="M94 102h12M90 134h20" {...stroke} strokeWidth="6" /><circle cx="78" cy="102" r="7" fill={INK} /><circle cx="130" cy="102" r="7" fill={INK} /></g>
);
export const Work = () => (
  <g><path d="M36 128l-20 24M164 128l20-32" {...stroke} strokeWidth="11" /><path d="M172 70l28 18-10 14-28-18z" fill="#fff" stroke={INK} strokeWidth="5" /><rect x="36" y="66" width="128" height="104" rx="22" fill="#4fc3e8" stroke={INK} strokeWidth="6" /><path d="M36 78q0-56 64-56t64 56z" fill="#ffd23f" stroke={INK} strokeWidth="6" /><rect x="24" y="70" width="152" height="15" rx="7" fill="#ffd23f" stroke={INK} strokeWidth="5" /><circle cx="78" cy="112" r="9" fill={INK} /><circle cx="122" cy="112" r="9" fill={INK} /><path d="M82 138q18 14 36 0" {...stroke} strokeWidth="7" /></g>
);
export const Test = ({ happy = false }: { happy?: boolean }) => (
  <g><path d="M140 128l38 40" {...stroke} strokeWidth="20" /><circle cx="96" cy="84" r="70" fill={INK} /><circle cx="96" cy="84" r="56" fill="#fff" /><path d={happy ? "M58 60q14-12 28-4M108 56q14-8 28 4" : "M58 54l32 12M134 62l-28 4"} {...stroke} strokeWidth="9" /><circle cx="76" cy="84" r="9" fill={INK} /><circle cx="118" cy="84" r="9" fill={INK} /><path d={happy ? "M76 106q20 22 40 0" : "M80 114q16-12 32 0"} {...stroke} strokeWidth="7" /></g>
);

// The thing on the belt, one picture for each step.
const Paper = () => <g><path d="M-52-66h84l24 24V66H-52z" fill="#fff" stroke={INK} strokeWidth="6" strokeLinejoin="round" /><path d="M-30-30h50M-30-6h62M-30 18h40" stroke={INK} strokeWidth="6" strokeLinecap="round" /></g>;
const Box = ({ fill }: { fill: string }) => <g><rect x="-62" y="-50" width="124" height="116" rx="12" fill={fill} stroke={INK} strokeWidth="7" /><path d="M-62-14H62" stroke={INK} strokeWidth="6" /></g>;
export const parcels = [
  <Paper key="plan" />,
  <g key="checks"><Paper /><path d="M30 30v-86" stroke={INK} strokeWidth="6" strokeLinecap="round" /><path d="M33-56h58l-16 20 16 20H33z" fill="#ff5c3d" stroke={INK} strokeWidth="5" strokeLinejoin="round" /></g>,
  <Box key="built" fill="#4fc3e8" />,
  <g key="back"><Box fill="#4fc3e8" /><path d="M-26 12l52 34M26 12l-52 34" stroke="#ff5c3d" strokeWidth="13" strokeLinecap="round" /><path d="M-40-62l26 26" stroke={INK} strokeWidth="7" strokeLinecap="round" /></g>,
  <g key="done"><Box fill="#ffd23f" /><path d="M-24 28l18 18 34-38" {...stroke} strokeWidth="12" /><path d="M0-50q-44-40-48-8t48 8q44-40 48-8t-48 8z" fill="#ff5c3d" stroke={INK} strokeWidth="6" strokeLinejoin="round" /></g>,
];
