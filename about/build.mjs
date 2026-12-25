// Makes ../docs/about/index.html: one file, already readable before any script runs. `node build.mjs --alone` makes a copy that
// also works outside clip-drop, with the font inside it, in preview/index.html.
import { build } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const alone = process.argv.includes("--alone");
const common = { root: at("."), configFile: false, logLevel: "warn", plugins: [react(), tailwind()] };

await build({ ...common, build: { ssr: "src/page.tsx", outDir: ".ssr", rollupOptions: { output: { entryFileNames: "page.mjs" } } } });
const { html } = await import(pathToFileURL(at(".ssr/page.mjs")) + `?${Date.now()}`);
const made = await build({ ...common, build: { write: false, cssCodeSplit: false, modulePreload: false, target: "es2022", rollupOptions: { input: at("src/main.tsx"), external: [/archivo\.woff2$/], output: { format: "iife" } } } });
const files = [made].flat().flatMap(({ output }) => output);
const script = files.find(({ type }) => type === "chunk").code.replaceAll("</script", "<\\/script");
let style = files.find(({ fileName }) => fileName.endsWith(".css")).source.toString();
rmSync(at(".ssr"), { recursive: true });

if (alone) style = style.replace(/url\(["']?\.\.\/fonts\/archivo\.woff2["']?\)/, `url(data:font/woff2;base64,${readFileSync(at("../docs/fonts/archivo.woff2")).toString("base64")})`);
const parts = { "/*style*/": style, "/*script*/": script, "<!--page-->": html(), "/*home*/": alone ? "" : `if (self === top) location.replace("../?about");` };
let page = readFileSync(at("src/page.html"), "utf8");
for (const [mark, text] of Object.entries(parts)) page = page.replace(mark, () => text);
const out = at(alone ? "preview/index.html" : "../docs/about/index.html");
mkdirSync(fileURLToPath(new URL(".", pathToFileURL(out))), { recursive: true });
writeFileSync(out, page);
console.log(out, Math.round(page.length / 1024) + " KB");
