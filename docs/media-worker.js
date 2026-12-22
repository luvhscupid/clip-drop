// Answers media/<id> with the clip's bytes: from the page that is fetching them (page=1, see player.mjs),
// or from Drive, relabelling H.265 so Apple devices play it. Nothing is stored.
const LABEL = [0x68, 0x76, 0x63, 0x31]; // "hvc1"

addEventListener("install", () => skipWaiting());
addEventListener("activate", (event) => event.waitUntil(clients.claim()));

// Open lines to pages, by clip id. A worker that was put to sleep has lost them: the page then tries another way.
const pages = new Map();
addEventListener("message", ({ data, ports: [port] }) => {
  const waiting = new Map();
  let n = 0;
  port.onmessage = ({ data: { n, bytes } }) => {
    waiting.get(n)(bytes);
    waiting.delete(n);
  };
  pages.set(data.id, (start, end) => new Promise((resolve) => {
    waiting.set(++n, resolve);
    port.postMessage({ n, start, end });
  }));
  port.postMessage("open");
});

addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  const id = url.origin === location.origin && /\/media\/([A-Za-z0-9_-]+)$/.exec(url.pathname)?.[1];
  if (id) event.respondWith(serve(event.request, id, url.searchParams));
});

async function serve(request, id, params) {
  const size = Number(params.get("size"));
  const label = Number(params.get("label"));
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  let start = 0;
  let end = size - 1;
  if (range && range[1]) {
    start = Number(range[1]);
    if (range[2]) end = Math.min(end, Number(range[2]));
  } else if (range && range[2]) {
    start = Math.max(0, size - Number(range[2]));
  }
  if (!(start <= end)) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });

  const headers = { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Content-Length": String(end - start + 1) };
  if (range) headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  const status = range ? 206 : 200;

  if (params.has("page")) {
    const ask = pages.get(id);
    if (!ask) return new Response(null, { status: 503 });
    let at = start;
    const body = new ReadableStream({
      async pull(controller) {
        const bytes = await ask(at, end + 1);
        if (!bytes) return controller.error(new Error("the page could not get the clip"));
        controller.enqueue(bytes);
        at += bytes.length;
        if (at > end) controller.close();
      },
    });
    return new Response(body, { status, headers });
  }

  const drive = `https://www.googleapis.com/drive/v3/files/${id}?alt=media&key=${encodeURIComponent(params.get("key"))}`;
  const response = await fetch(drive, { headers: { Range: `bytes=${start}-${end}` }, signal: request.signal });
  if (response.status !== 206) return new Response(null, { status: response.ok ? 502 : response.status });

  const touches = label > 0 && label <= end && label + LABEL.length > start;
  return new Response(touches ? response.body.pipeThrough(relabel(label - start)) : response.body, { status, headers });
}

// at is where the label starts in this response; it can be negative or cut across two chunks.
function relabel(at) {
  let seen = 0;
  return new TransformStream({
    transform(chunk, controller) {
      LABEL.forEach((byte, i) => {
        const place = at + i - seen;
        if (place >= 0 && place < chunk.length) chunk[place] = byte;
      });
      seen += chunk.length;
      controller.enqueue(chunk);
    },
  });
}
