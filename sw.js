/*
 * Opens the planner without a network. The list of files and the version are filled in by the build.
 * - The page itself: from the network, and from the stored copy when there is no answer.
 * - The files of the build (their names change with their content): from the stored copy.
 * - Everything else (address search, maps, aerial photos): never touched and never stored here.
 * A new version waits until every window of the old one is closed, so an open window keeps its own files.
 * Until then both versions are stored, and the newest whole one is what opens without a network.
 */
const VERSION = 'c780177c8c2c';
const FILES = ["./","./apple-touch-icon.png","./assets/heebo-hebrew-400-normal-CVTJgQVK.woff2","./assets/heebo-hebrew-500-normal-TEhwuRN-.woff2","./assets/heebo-hebrew-700-normal-BmueYKsA.woff2","./assets/heebo-latin-400-normal-BGyEuwIV.woff2","./assets/heebo-latin-500-normal-CRntKADR.woff2","./assets/heebo-latin-700-normal-PoyjiH5f.woff2","./assets/heebo-latin-ext-400-normal-DRmJUxQB.woff2","./assets/heebo-latin-ext-500-normal-i0ou_jpq.woff2","./assets/heebo-latin-ext-700-normal-qhovM35d.woff2","./assets/heebo-math-400-normal-B7IFZoQI.woff2","./assets/heebo-math-500-normal-DRhwLwt2.woff2","./assets/heebo-math-700-normal-CPsTiLVd.woff2","./assets/heebo-symbols-400-normal-DYSXrd5A.woff2","./assets/heebo-symbols-500-normal-DH-fW6iB.woff2","./assets/heebo-symbols-700-normal-DjMVWKhZ.woff2","./assets/index-BYmic_aC.js","./assets/index-CYb0UfGz.css","./assets/pdf-DA0C9A2x.js","./assets/pdf.worker.min-EipBoiTd.js","./assets/pdf.worker.min-yatZIOMy.mjs","./icon-192.png","./icon-512.png","./manifest.webmanifest"];
/** the script the page of this version loads: a page that does not name it is an older or newer one */
const MAIN = 'assets/index-BYmic_aC.js';
const PREFIX = 'planner-';
const CACHE = PREFIX + VERSION;
const PAGE = './';
const PAGE_TIMEOUT = 4000;

/** Store the files that are missing. The page goes last: a store that has it is whole. */
async function fill() {
  const cache = await caches.open(CACHE);
  const have = await Promise.all(FILES.map((f) => cache.match(f, { ignoreVary: true })));
  const missing = FILES.filter((_, i) => !have[i]);
  if (!missing.length) return;
  if (!missing.includes(PAGE)) missing.push(PAGE);
  const got = await Promise.all(missing.map(async (f) => {
    const r = await fetch(new Request(f, { cache: 'reload' }));
    if (!r.ok) throw new Error(f);
    if (f === PAGE && !(await r.clone().text()).includes(MAIN)) throw new Error('page of another version');
    return [f, r];
  }));
  got.sort(([a], [b]) => Number(a === PAGE) - Number(b === PAGE));
  for (const [f, r] of got) await cache.put(f, r);
}

self.addEventListener('install', (e) => e.waitUntil(fill()));

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => {
  if (e.data === 'check') e.waitUntil(fill().then(() => true, () => false).then((ok) => e.ports[0].postMessage(ok)));
});

/** From the newest whole version that has it. */
async function stored(f) {
  for (const k of (await caches.keys()).filter((x) => x.startsWith(PREFIX)).reverse()) {
    const c = await caches.open(k);
    if (!(await c.match(PAGE, { ignoreVary: true }))) continue;
    const r = await c.match(f, { ignoreSearch: true, ignoreVary: true });
    if (r) return r;
  }
}

async function page(request) {
  let timer;
  const late = new Promise((r) => { timer = setTimeout(() => r(null), PAGE_TIMEOUT); });
  const net = fetch(request).then((r) => (r.ok || r.type === 'opaqueredirect' ? r : null), () => null);
  const res = await Promise.race([net, late]);
  clearTimeout(timer);
  return res ?? (await stored(PAGE)) ?? (await net) ?? Response.error();
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  if (request.mode === 'navigate') e.respondWith(page(request));
  else e.respondWith(stored(request).then((r) => r ?? fetch(request)));
});
