// Answers media/<id> with the clip's bytes from Drive, relabelling H.265 so Apple devices play it.
// Nothing is stored. player.mjs only uses it after the plain video address has failed.
const LABEL = [0x68, 0x76, 0x63, 0x31]; // "hvc1"

addEventListener("install", () => skipWaiting());
addEventListener("activate", (event) => event.waitUntil(clients.claim()));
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

  const drive = `https://www.googleapis.com/drive/v3/files/${id}?alt=media&key=${encodeURIComponent(params.get("key"))}`;
  const response = await fetch(drive, { headers: { Range: `bytes=${start}-${end}` }, signal: request.signal });
  if (response.status !== 206) return new Response(null, { status: response.ok ? 502 : response.status });

  const headers = { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Content-Length": String(end - start + 1) };
  if (range) headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  const touches = label > 0 && label <= end && label + LABEL.length > start;
  return new Response(touches ? response.body.pipeThrough(relabel(label - start)) : response.body, { status: range ? 206 : 200, headers });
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
