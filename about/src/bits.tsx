import { useEffect, useRef, useState, type ReactNode } from "react";
import { goTo } from "./show";

// A plain #link would put a step in the browser's history, and going back to clip-drop would take more than one press.
export const Jump = ({ to, className, children }: { to: string; className?: string; children: ReactNode }) => (
  <a href={`#${to}`} className={className} onClick={(event) => { event.preventDefault(); goTo(document.getElementById(to)!); }}>{children}</a>
);
export const Out = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} target="_blank" rel="noopener">{children}</a>;

export function Paste({ title, text, more }: { title?: string; text: string; more?: ReactNode }) {
  const code = useRef<HTMLElement>(null);
  const [label, setLabel] = useState("Copy");
  useEffect(() => {
    if (label === "Copy") return;
    const timer = setTimeout(() => setLabel("Copy"), 1800);
    return () => clearTimeout(timer);
  }, [label]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setLabel("Copied");
    } catch {
      getSelection()?.selectAllChildren(code.current!);
      setLabel("Selected, now copy it");
    }
  };
  return (
    <div className="rounded-xl bg-paper p-5 text-ink">
      {title && <p className="mb-2 font-bold">{title}</p>}
      <code ref={code} translate="no" className="block min-h-[4.5em] text-[15px] leading-normal break-words" aria-live="polite">{text}</code>
      <p className="row mt-3"><button type="button" className="cta bg-ink text-paper" onClick={copy}><span aria-live="polite">{label}</span></button>{more}</p>
    </div>
  );
}

// Somebody will try it.
export function Dropped() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let timer = 0;
    const over = (event: DragEvent) => event.preventDefault();
    const drop = (event: DragEvent) => {
      event.preventDefault();
      if (!event.dataTransfer?.files.length) return;
      setOn(true);
      clearTimeout(timer);
      timer = window.setTimeout(() => setOn(false), 6000);
    };
    addEventListener("dragover", over);
    addEventListener("drop", drop);
    return () => { clearTimeout(timer); removeEventListener("dragover", over); removeEventListener("drop", drop); };
  }, []);
  return <div role="status" className="fixed inset-x-4 bottom-8 z-20 mx-auto max-w-md">{on && <p className="rounded-xl bg-ink p-5 text-paper">Lovely file, but this is only the brochure. Nothing was uploaded. Get your own page and try that again there.</p>}</div>;
}
