// Makes docs/index.html, the one file a visitor gets: docs/page.html with the styles and scripts inside it.
// One file can't be half old and half new in someone's cache. After a change in docs/, run this and commit both:
//   npm install --no-save esbuild@0.28.2   (once; it takes out the spaces and long names that only people need, a fifth of what is sent)
//   node build.mjs
import { createHash } from "node:crypto";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { crc32 } from "node:zlib";

const read = (name) => fs.readFileSync(new URL(`docs/${name}`, import.meta.url), "utf8");
const MODULES = ["clips.mjs", "glass.mjs", "player.mjs", "stats.mjs", "sound.mjs", "subtitles.mjs", "notes.mjs", "beats.mjs", "tube.mjs", "walls.mjs", "ambient.mjs", "room.mjs", "turns.mjs", "passkey.mjs", "visitors.mjs", "calm.mjs", "owner.mjs", "manage.mjs", "fitplan.mjs", "later.mjs", "fitter.mjs", "joinplan.mjs", "join.mjs", "desk.mjs", "app.mjs"]; // each one after those it imports
// The Tunes tab is a file of its own, docs/tunes.js, which only comes when somebody opens that tab. What it shares with the
// page it gets from there. index.html asks for it by what is in it, so nobody gets an old one with a new page.
const TUNES = ["sleeve.mjs", "fade.mjs", "hand.mjs", "card.mjs", "meters.mjs", "hear.mjs", "sorter.mjs", "tunes.mjs"];
const SHARED = "in_clips, in_glass, in_notes, in_beats, in_visitors, in_calm";
const NOTES = /^[ \t]*\/\/.*\n/gm; // lines that are only a comment: they stay in the files here, visitors don't need them
const LOCAL = /^import (\{[^}]+\}) from "\.\/([\w-]+)\.mjs";$/gm;

// A module becomes a function that gives its exports, so names in different files can't clash.
function wrap(file) {
  const names = [];
  const code = read(file)
    .replace(NOTES, "")
    .replace(/^import (\w+) from "\.\/config\.js";\n/m, "") // stays outside: see below
    .replace(LOCAL, (_, what, from) => `const ${what} = in_${from};`)
    .replace('import("./tunes.mjs")', () => `import(new URL("./tunes.js?${tunesHash()}", import.meta.url)).then((one) => one.default(${SHARED}))`)
    .replace('"./tunes.js"', () => `"./tunes.js?${tunesHash()}"`)
    .replace(/\bimport\("\.\/([\w-]+)\.mjs"\)/g, "Promise.resolve(in_$1)")
    .replace(/^export ((?:async )?function|const) (\w+)/gm, (_, kind, name) => (names.push(name), `${kind} ${name}`));
  if (/^(import|export)\b/m.test(code)) throw new Error(`${file}: build.mjs can't read one of its import or export lines`);
  return `// ---- ${file}\nconst in_${file.replace(".mjs", "")} = (() => {\n${code}\nreturn { ${names.join(", ")} };\n})();\n`;
}

const tunesHash = () => createHash("sha256").update(tunes()).digest("hex").slice(0, 8);
export function tunes() {
  const style = read("tunes.css").replace(/^\/\*[^*]*\*\/\n/gm, "");
  return `// Made by build.mjs from tunes.css and ${TUNES.join(", ")}. Change those, not this.
export default (${SHARED}) => {
if ([${SHARED}].includes(undefined)) { // a page from before this file, brought back from a store: it gets the new one, unless something is going up in it
  const last = Number(sessionStorage.oldTunes ?? 0);
  sessionStorage.oldTunes = Date.now();
  if (Date.now() - last > 60000 && dispatchEvent(new Event("beforeunload", { cancelable: true }))) reloadFresh();
  throw new Error("this page is older than its tunes");
}
document.head.append(Object.assign(document.createElement("style"), { textContent: ${JSON.stringify(style)} }));
${TUNES.map(wrap).join("\n")}
return in_tunes;
};
`;
}

export function build() {
  const script = `import cfg from "./config.js";\n${MODULES.map(wrap).join("\n")}`;
  if (/<\/script/i.test(script)) throw new Error("a script holds a closing script tag");
  const put = (page, mark, text) => {
    if (!page.includes(mark)) throw new Error(`docs/page.html lacks ${mark}`);
    return page.replace(mark, () => text);
  };
  let page = put(read("page.html"), '<link rel="stylesheet" href="style.css">', `<style>\n${read("style.css").replace(/^\/\*[^*]*\*\/\n/gm, "")}</style>`);
  page = put(page, '<script type="module" src="app.mjs"></script>', `<script type="module">\n${script}</script>`);
  page = put(page, '"./tunes.js" }', `"./tunes.js?${tunesHash()}" }`);
  return page.replace("<!doctype html>", "<!doctype html>\n<!-- Made by build.mjs from page.html, style.css and the .mjs files. Change those, not this. -->");
}

/* ---- what visitors get is the same, pressed ----
   Its first line names the text above it was made from, so the tests can tell without the press whether it is up to date. */
export const markOf = (text) => createHash("sha256").update(text).digest("hex").slice(0, 16);
// In styles only the spaces go: a browser reads them exactly as they were written.
const HOW = { js: { minify: true, format: "esm" }, css: { minifyWhitespace: true, loader: "css" } };
export function pressed(text, transformSync) {
  const press = (kind, code) => transformSync(code, { ...HOW[kind], target: "esnext", charset: "utf8", legalComments: "none", lineLimit: 400 }).code;
  const mark = `Made by build.mjs, from ${markOf(text)}. Change the files it reads, not this.`;
  if (!text.startsWith("<!doctype")) return `// ${mark}\n${press("js", text)}`;
  return text
    .replace(/<!-- Made by .*? -->/, `<!-- ${mark} -->`)
    .replace(/(<style>)\n([\s\S]*?)(<\/style>)/, (_, open, code, close) => open + press("css", code) + close)
    .replace(/(<script type="module">)\n([\s\S]*?)(<\/script>)/, (_, open, code, close) => open + press("js", code) + close);
}

// The Chrome helper as one file to download: a zip with its files as they are, not pressed. Its dates never change, so
// the same files always give the same zip.
export function zip() {
  const [files, index] = [[], []];
  let at = 0;
  const names = ["manifest.json", "background.js", "clip.js", "studio.js"];
  for (const name of names) {
    const body = Buffer.from(read(`helper/${name}`).replace(/\r\n/g, "\n"));
    const path = Buffer.from(name);
    const facts = Buffer.alloc(26);
    facts.writeUInt16LE(20, 0);
    facts.writeUInt16LE(((2026 - 1980) << 9) | (12 << 5) | 25, 8);
    facts.writeUInt32LE(crc32(body), 10);
    facts.writeUInt32LE(body.length, 14);
    facts.writeUInt32LE(body.length, 18);
    facts.writeUInt16LE(path.length, 22);
    files.push(Buffer.from("PK\x03\x04", "latin1"), facts, path, body);
    const place = Buffer.alloc(14);
    place.writeUInt32LE(at, 10);
    index.push(Buffer.from("PK\x01\x02\x14\x00", "latin1"), facts, place, path);
    at += 30 + path.length + body.length;
  }
  const list = Buffer.concat(index);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(names.length, 4);
  end.writeUInt16LE(names.length, 6);
  end.writeUInt32LE(list.length, 8);
  end.writeUInt32LE(at, 12);
  return Buffer.concat([...files, list, Buffer.from("PK\x05\x06", "latin1"), end]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { transformSync } = await import("esbuild").catch(() => {
    console.error("This needs esbuild. Run: npm install --no-save esbuild@0.28.2");
    process.exit(1);
  });
  fs.writeFileSync(new URL("docs/tunes.js", import.meta.url), pressed(tunes(), transformSync));
  fs.writeFileSync(new URL("docs/index.html", import.meta.url), pressed(build(), transformSync));
  fs.writeFileSync(new URL("docs/helper/clip-drop-tiktok.zip", import.meta.url), zip());
}
