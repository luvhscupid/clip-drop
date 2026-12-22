// Loaded into the uploader process by the tests: fakes fetch and child_process.spawn, records to $FAKE_LOG.
import child_process from "node:child_process";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import { PassThrough } from "node:stream";

const record = (entry) => fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify(entry) + "\n");

// One answer per PUT: "308:<last byte>", "308", "200", a 4xx/5xx status or "network". Then 200.
const puts = (process.env.FAKE_PUTS ?? "").split(",").filter(Boolean);

globalThis.fetch = async (url, init) => {
  const { host, pathname } = new URL(url);
  const step =
    host === "oauth2.googleapis.com" ? "token"
    : init.method === "PUT" ? "put"
    : pathname.endsWith("/permissions") ? "perm"
    : pathname.startsWith("/upload/") ? "init"
    : "folder";
  const sent = step === "put"
    ? { range: init.headers["content-range"], bytes: init.body?.length ?? 0, body: String(init.body).slice(0, 100) }
    : { body: String(init.body) };
  record({ step, url: String(url), ...sent });

  const fail = step === process.env.FAKE_STEP && process.env.FAKE_FAIL;
  if (fail === "network") throw new TypeError("fetch failed");
  if (fail === "invalid_grant") return Response.json({ error: fail }, { status: 400 });
  if (fail) return Response.json({}, { status: Number(fail) });

  const answer = step === "put" ? puts.shift() : undefined;
  if (answer === "network") throw new TypeError("fetch failed");
  if (answer?.startsWith("308")) {
    const last = answer.split(":")[1];
    return new Response(null, { status: 308, headers: last ? { range: `bytes=0-${last}` } : {} });
  }
  if (answer && answer !== "200") return Response.json({}, { status: Number(answer) });

  if (step === "init") return new Response(null, { headers: { location: "https://www.googleapis.com/upload/session" } });
  const replies = { token: { access_token: "at", refresh_token: "rt-new" }, put: { id: "clip1" }, folder: { id: "folder-new" } };
  return Response.json(replies[step] ?? {});
};

child_process.spawn = (cmd, args, options) => {
  const child = new EventEmitter();
  const input = [];
  child.stdin = new PassThrough();
  child.stdin.on("data", (chunk) => input.push(chunk)).on("end", () => {
    record({ cmd, args, hidden: options.windowsHide, input: String(Buffer.concat(input)) });
    child.emit("close", cmd === process.env.FAKE_STEP ? 1 : 0);
  });
  return child;
};
