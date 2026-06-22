/* ============================================================
   家計PWA用 Service Worker（インストール対応型）

   役割は3つ：
   1) インストール可能にする
      → スマホのChromeは「ホーム画面に追加（インストール）」を出す条件として、
        fetchハンドラを持つ Service Worker が“消えずに残っている”ことを求める。
        以前の「自滅型」(自分を unregister する版) ではこの条件を満たせず、
        インストールボタンが出なかった。そのためここで作り直している。
   2) オフラインでも開ける
      → 主要ファイルをキャッシュしておき、電波がないときはキャッシュから出す。
   3) 古い表示のまま固まらない（自滅型が解決していた問題への対策）
      → オンライン時は必ずネットから最新を取りに行く「ネット優先(network-first)」。
        GitHubを更新すれば、次に開いたとき自動で最新になる。

   ※アプリを更新して確実にキャッシュを入れ替えたいときは、
     下の CACHE のバージョン名（kaikei-v1）の数字を上げる。
============================================================ */
const CACHE  = 'kaikei-v1';
// 事前にキャッシュしておく主要ファイル（相対パス＝GitHubのサブフォルダ公開でも動く）
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon.svg'];

// インストール時：主要ファイルをまとめてキャッシュ
self.addEventListener('install', e => {
  self.skipWaiting(); // 新しいSWをすぐ有効化する
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(ASSETS))
      .catch(() => {}) // 1つ取れなくても止めない
  );
});

// 有効化時：古いバージョンのキャッシュを掃除して、すぐ制御を引き継ぐ
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) {
      if (k !== CACHE) await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

// 取得時：まずネット（最新優先）→ 失敗したらキャッシュ（オフライン対応）
self.addEventListener('fetch', e => {
  // 表示に関わる GET だけ扱う（それ以外は素通り）
  if (e.request.method !== 'GET') return;

  e.respondWith((async () => {
    try {
      // 1) まずネットから最新を取得
      const fresh = await fetch(e.request);
      // 取得できたら、次のオフラインに備えてキャッシュも更新しておく
      const cache = await caches.open(CACHE);
      cache.put(e.request, fresh.clone()).catch(() => {});
      return fresh;
    } catch {
      // 2) ネットが使えない（オフライン）→ キャッシュから返す
      const cached = await caches.match(e.request);
      // それも無ければ、最低限トップページを返す
      return cached || caches.match('./index.html');
    }
  })());
});
