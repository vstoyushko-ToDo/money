// «Гроші»: зберігає файли самого застосунку на телефоні, щоб він відкривався без інтернету.
// Тут немає жодних даних користувача — лише сторінка, значок і опис застосунку.
const BUILD = "0.5.1-0a755d3d2c38";
const SCOPE = new URL("./", self.location.href).pathname;
const PREFIX = "groshi|" + SCOPE + "|";          // своя «полиця» для кожної адреси застосунку
const CACHE = PREFIX + BUILD;
const EXTRA = ["./manifest.json", "./icon.png"];

// відповідь після переадресації не можна віддавати як сторінку — перепаковуємо її
function clean(r) {
  return r.redirected ? r.blob().then((b) => new Response(b, { status: 200, headers: r.headers })) : Promise.resolve(r);
}
function load(u) { return fetch(new Request(u, { cache: "reload" })); }

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) =>
    load("./").then((r) => {
      if (!r.ok) throw new Error("page not loaded");
      // сторінка на сервері має бути з тієї самої збірки, що й цей файл; якщо файли завантажено наполовину —
      // нічого не встановлюємо: стара версія працює далі, а під час наступного запуску спробуємо знову
      return r.clone().text().then((t) => {
        if (t.indexOf(BUILD) < 0) throw new Error("page is from another build");
        return clean(r).then((x) => c.put("./", x));
      });
    }).then(() => Promise.all(EXTRA.map((u) =>            // значок і опис — бажані, але не обов'язкові
      load(u).then((r) => (r.ok ? clean(r).then((x) => c.put(u, x)) : null)).catch(() => null))))
  ).then(() => self.skipWaiting(), (err) => caches.delete(CACHE).then(() => { throw err; })));   // невдала спроба не лишає по собі порожньої полиці
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.indexOf(PREFIX) === 0 && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const rq = e.request;
  if (rq.method !== "GET") return;
  const url = new URL(rq.url);
  if (url.origin !== self.location.origin) return;
  let key = null;
  if (rq.mode === "navigate" || url.pathname === SCOPE || url.pathname === SCOPE + "index.html") key = "./";
  else if (url.pathname === SCOPE + "manifest.json") key = "./manifest.json";
  else if (url.pathname === SCOPE + "icon.png") key = "./icon.png";
  if (!key) return;                         // усе інше (наприклад, сам sw.js) іде звичайним шляхом
  e.respondWith(caches.open(CACHE).then((c) => c.match(key).then((hit) => hit || fetch(rq).then((r) => {
    // файла чомусь немає на телефоні — беремо з сервера і кладемо назад (значок і опис; сторінку — лише своєї збірки)
    if (r.ok && !r.redirected && key !== "./") c.put(key, r.clone()).catch(() => {});
    return r;
  }))));
});
