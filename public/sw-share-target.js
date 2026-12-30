/*
 * PDFSmart India — Privacy-first local Web Share Target handler.
 * Imported by the Workbox service worker (sw.js).
 * Intercepts Android share sheet POST requests to /share-target, stores shared
 * PDF/image files strictly inside the browser's local IndexedDB inbox (never
 * uploaded to any server), and redirects to /?shared=1.
 */
const SHARE_DB_NAME = 'pdfsmart_shared_inbox';
const SHARE_STORE_NAME = 'incoming';

function openShareInbox() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SHARE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SHARE_STORE_NAME)) {
        db.createObjectStore(SHARE_STORE_NAME, {keyPath: 'id', autoIncrement: true});
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function storeSharedFiles(files) {
  const db = await openShareInbox();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(SHARE_STORE_NAME, 'readwrite');
      const store = tx.objectStore(SHARE_STORE_NAME);
      for (const file of files) {
        if (file && typeof file.arrayBuffer === 'function' && file.size > 0) {
          store.add({
            name: file.name || 'shared-document.pdf',
            type: file.type || 'application/pdf',
            size: file.size,
            blob: file,
            receivedAt: Date.now(),
          });
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  if (event.request.method === 'POST' && url.pathname === '/share-target') {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const candidates = formData.getAll('files');
          const validFiles = candidates.filter(
            (item) => item && typeof item === 'object' && typeof item.arrayBuffer === 'function' && item.size > 0,
          );
          if (validFiles.length > 0) {
            await storeSharedFiles(validFiles);
            return Response.redirect('/?shared=1', 303);
          }
          return Response.redirect('/?shared=empty', 303);
        } catch {
          return Response.redirect('/?shared=error', 303);
        }
      })(),
    );
  }
});
