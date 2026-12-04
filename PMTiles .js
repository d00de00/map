// PMTiles.js
(function () {
  const DB_NAME = 'zan-offline-maps';
  const STORE   = 'pmtiles';

  // ── 1. طبقة تخزين IndexedDB ──────────────────────────
  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror   = () => reject(req.error);
    });
  }

  async function saveBlob(key, blob) {
    const db = await openDb();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({ blob, mtime: Date.now() }, key);
      tx.oncomplete = () => res();
      tx.onerror    = () => rej(tx.error);
    });
  }

  async function loadBlob(key) {
    const db = await openDb();
    return new Promise((res, rej) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      req.onsuccess = () => res(req.result?.blob || null);
      req.onerror   = () => rej(req.error);
    });
  }

  // ── 2. Source مخصص يعمل فوق Blob ─────────────────────
  class BlobSource {
    constructor(blob, key) { this.blob = blob; this.key = key; }
    getKey() { return this.key; }
    async getBytes(offset, length) {
      const buf = await this.blob.slice(offset, offset + length).arrayBuffer();
      return { data: buf };
    }
  }

  // ── 3. تحميل الملف مع تقدّم فعلي (streaming) ──────────
  async function fetchWithProgress(url, onProgress) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('فشل تحميل PMTiles: ' + res.status);
    const total = +res.headers.get('content-length') || 0;

    if (!res.body || !total) {
      return new Blob([await res.arrayBuffer()], { type: 'application/octet-stream' });
    }

    const reader = res.body.getReader();
    const chunks = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      onProgress?.(received, total);
    }
    return new Blob(chunks, { type: 'application/octet-stream' });
  }

  // ── 4. الواجهة العامة ────────────────────────────────
  window.downloadSeascapeOffline = async function (pmtilesUrl, onProgress, cacheKey = null) {
    // استخدمنا نفس مفتاح الـ URL كـ key ليعمل مع نفس رابط pmtiles:// في الستايل
    const key = cacheKey || pmtilesUrl;

    // جرّب من الكاش أولاً
    let blob = await loadBlob(key);
    if (blob) {
      console.log('📦 PMTiles من الكاش:', key, (blob.size / 1e6).toFixed(1) + ' MB');
    } else {
      console.log('⬇️ تنزيل PMTiles:', pmtilesUrl);
      blob = await fetchWithProgress(pmtilesUrl, onProgress);
      await saveBlob(key, blob);
    }

    // سجّل في البروتوكول
    const instance = new pmtiles.PMTiles(new BlobSource(blob, key));
    window.pmtilesProtocol.add(instance);

    return key;   // استخدم 'pmtiles://' + key في الستايل
  };

  window.clearOfflinePmtiles = async function (key) {
    const db = await openDb();
    return new Promise((res) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(key);
      tx.oncomplete = () => res();
    });
  };
})();