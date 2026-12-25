// Makes ../docs/about/index.html, already readable before any script runs, and film.js beside it, the 3D film it fetches later. `node build.mjs --alone` makes a copy that
// also works outside clip-drop, with the font and the film inside it, in preview/index.html.
import { build } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const alone = process.argv.includes("--alone");
const common = { root: at("."), configFile: false, logLevel: "warn", plugins: [react(), tailwind()] };

await build({ ...common, build: { ssr: "src/page.tsx", outDir: ".ssr", rollupOptions: { output: { entryFileNames: "page.mjs" } } } });
const { html } = await import(pathToFileURL(at(".ssr/page.mjs")) + `?${Date.now()}`);
const made = await build({ ...common, build: { write: false, cssCodeSplit: false, modulePreload: false, target: "es2022", rollupOptions: { input: at("src/main.tsx"), external: [/archivo\.woff2$/], output: { format: "iife" } } } });
const files = [made].flat().flatMap(({ output }) => output);
let script = files.find(({ type }) => type === "chunk").code.replaceAll("</script", "<\\/script");
let style = files.find(({ fileName }) => fileName.endsWith(".css")).source.toString();
// The 3D film, in a file of its own: the page is complete without it and asks for it later.
const [film] = [await build({ ...common, plugins: [], build: { write: false, target: "es2022", rollupOptions: {}, lib: { entry: at("src/film.ts"), formats: ["iife"], name: "clipFilm", fileName: "film" } } })].flat().flatMap(({ output }) => output);
rmSync(at(".ssr"), { recursive: true });

if (alone) style = style.replace(/url\(["']?\.\.\/fonts\/archivo\.woff2["']?\)/, `url(data:font/woff2;base64,${readFileSync(at("../docs/fonts/archivo.woff2")).toString("base64")})`);
script = script.replace("/*film*/", createHash("sha256").update(film.code).digest("hex").slice(0, 8)); // so a new page never meets an old film
const parts = { "/*style*/": style, "/*script*/": script, "<!--page-->": html(), "/*home*/": alone ? "" : `if (self === top) location.replace("../?about");` };
let page = readFileSync(at("src/page.html"), "utf8");
for (const [mark, text] of Object.entries(parts)) page = page.replace(mark, () => text);
const out = at(alone ? "preview/index.html" : "../docs/about/index.html");
mkdirSync(fileURLToPath(new URL(".", pathToFileURL(out))), { recursive: true });
if (alone) page = page.replace("<script>" + script, () => "<script>" + film.code.replaceAll("</script", "<\\/script") + "</script>\n<script>" + script);
else writeFileSync(at("../docs/about/film.js"), film.code);
writeFileSync(out, page);
console.log(out, Math.round(page.length / 1024) + " KB, film", Math.round(film.code.length / 1024) + " KB");
