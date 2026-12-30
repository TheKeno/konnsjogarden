// Fetches the page's files. If data/las.json is there the files are locked: they are opened here in the browser with the family's password, which is never sent anywhere.
const enc = new TextEncoder(), bas = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)); let nyckel = null, ver = Date.now(); const D_ = new URLSearchParams(location.search).get('data') || '', D = /^data[.a-z]*$/.test(D_) ? D_ : 'data';      // ?data=data.ljus: a test version beside the real one
const db = f => new Promise((ok, no) => { const r = indexedDB.open('promenad', 1); r.onupgradeneeded = () => r.result.createObjectStore('n'); r.onerror = () => no(r.error); r.onsuccess = () => { const q = f(r.result.transaction('n', 'readwrite').objectStore('n')); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }; });
export async function harled(losen, L) { const k = await crypto.subtle.importKey('raw', enc.encode(losen.normalize('NFC')), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bas(L.salt), iterations: L.varv }, k, { name: 'AES-GCM', length: 256 }, false, ['decrypt']); }
const oppna = (k, namn, b) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(b, 0, 12), additionalData: enc.encode(namn) }, k, new Uint8Array(b, 12));
// asks for the password until it is right. fraga(fel) gives a promise of what was typed. An open page has no las.json
export async function lasUpp(fraga) {
  const r = await fetch('data/las.json', { cache: 'no-cache' }); if (r.status === 404) return false; if (!r.ok) throw Error('las.json: ' + r.status); if (!globalThis.crypto?.subtle) throw Error('Sidan måste öppnas med https'); const L = await r.json(), prov = bas(L.prov).buffer; ver = L.ver;
  const duger = async k => { try { await oppna(k, 'prov', prov); return true; } catch { return false; } }; const sparad = await db(s => s.get('nyckel')).catch(() => null); if (sparad && await duger(sparad)) { nyckel = sparad; return true; }
  for (let fel = false; ; fel = true) { const k = await harled(await fraga(fel), L); if (await duger(k)) { nyckel = k; await db(s => s.put(k, 'nyckel')).catch(() => { }); return true; } }
}
// one file as bytes, opened if locked. pa(bytes so far)
export async function fil(namn, pa) {
  const r = await fetch(`${D}/${namn}${nyckel ? '.las' : ''}?v=${ver}`); if (!r.ok) throw Error(namn + ' saknas'); const L = [], rd = r.body.getReader(); let n = 0; for (; ;) { const { done, value } = await rd.read(); if (done) break; L.push(value); n += value.length; if (pa) pa(n); }
  const b = await new Blob(L).arrayBuffer(); return nyckel ? oppna(nyckel, namn, b) : b;
}
