'use strict';
/* Bilgisayar sürümünde sunucuya giden istekleri telefonun içinde karşılar. Aynı yollar, aynı yanıtlar:
   uygulama.js iki sürümde de iste('/basla', ...) gibi çağırır. */
let kafe = null; // { gunler, ilerleme, sesler }

/* ---------- Günlük ve ses kayıtları (IndexedDB) ---------- */
const Gunluk = (() => {
  let vt = null;
  const ac = () => vt ||= new Promise((tamam, hata) => {
    const i = indexedDB.open('kafe', 1);
    i.onupgradeneeded = () => { i.result.createObjectStore('olay', { autoIncrement: true }); i.result.createObjectStore('ses', { keyPath: 'ad' }); };
    i.onsuccess = () => { i.result.onclose = () => { vt = null; }; tamam(i.result); };
    i.onerror = () => { vt = null; hata(i.error); };
  });
  const islem = async (depo, kip, f) => {
    const d = await ac();
    return new Promise((tamam, hata) => { const t = d.transaction(depo, kip), r = f(t.objectStore(depo)); t.oncomplete = () => tamam(r.result); t.onerror = t.onabort = () => hata(t.error); });
  };
  // Günlük yazılamazsa (yer yok, gizli sekme) ders durmaz.
  const yaz = (depo, v) => islem(depo, 'readwrite', d => d.put(v)).catch(e => console.warn('günlük yazılamadı', e));
  return { olay: v => yaz('olay', v), ses: (ad, pcm) => yaz('ses', { ad, pcm }), olaylar: () => islem('olay', 'readonly', d => d.getAll()), sesler: () => islem('ses', 'readonly', d => d.getAll()),
    sesSayisi: on => islem('ses', 'readonly', d => d.count(IDBKeyRange.bound(on, on + '\uffff'))).catch(() => Date.now() % 1000) };
})();
const yerelZaman = () => { const t = new Date(); return new Date(t - t.getTimezoneOffset() * 60000).toISOString().slice(0, 19); };

async function kafeyiAc() {
  if (kafe) return kafe;
  const al = async y => { const c = await fetch(y); if (!c.ok) throw new Error('Kafenin dosyaları okunamadı. İnternete bağlanıp yeniden aç.'); return c.json(); };
  const [gunler, sesler] = await Promise.all([al('icerik.json'), al('ses/liste.json')]);
  kafe = { gunler, sesler, ilerleme: new Ilerleme(gunler, localStorage), ADIM: Object.fromEntries(gunler.flatMap(g => g.adimlar).map(a => [a.id, a])) };
  return kafe;
}
async function iste(yol, veri) {
  const k = await kafeyiAc(), i = k.ilerleme, [ad, sorgu] = yol.split('?');
  if (ad === '/durum') return { gunler: i.ozet() };
  if (ad === '/sesler/liste.json') return k.sesler;
  if (ad === '/dinle') return dinle(sorgu.replace('adim=', ''), veri);
  const n = +veri.gun;
  if (!i.acikMi(n)) throw new Error('Bu gün henüz açılmadı.');
  if (ad === '/basla') {
    const g = i.basla(n);
    Gunluk.olay({ zaman: yerelZaman(), gun: n, olay: 'basla', adim: g.adim, tekrar: g.tekrar });
    return { ...i.GUN[n], adim: g.adim, sonuclar: g.sonuclar };
  }
  if (ad === '/olay') { Gunluk.olay({ zaman: yerelZaman(), gun: n, olay: veri.olay, adim: veri.adim, veri: veri.veri }); return { tamam: true }; }
  if (ad === '/adim-bitti') {
    Gunluk.olay({ zaman: yerelZaman(), gun: n, olay: 'adim_bitti', adim: veri.adim, veri: veri.sonuc });
    return { adim: i.adimBitti(veri.adim, veri.sonuc || {}) };
  }
  if (ad === '/gun-bitti') { if (!i.gunBitti(n, { zor: veri.zor, devam: veri.devam })) throw new Error('Gün daha bitmedi.'); return { tamam: true }; }
  throw new Error('Bilinmeyen istek: ' + ad);
}
/* veri: 16.000 örnek/saniye ses (Float32Array) */
async function dinle(kimlik, veri) {
  const a = kafe.ADIM[kimlik];
  if (!veri || !veri.length) throw new Error('Kayıt boş. Yeniden dene.');
  const kacinci = await Promise.race([Gunluk.sesSayisi(kimlik + '_'), new Promise(r => setTimeout(() => r(Date.now() % 1000), 1000))]); // günlük yanıt vermezse dinleme beklemesin
  const ad = `${kimlik}_${String(kacinci + 1).padStart(2, '0')}`;
  Gunluk.ses(ad, Int16Array.from(veri, x => Math.max(-1, Math.min(1, x)) * 32767));
  const d = await Dinleyici.dinle(veri);
  const k = d.duzey < 0.0005 ? { sonuc: 'mikrofon', bilgi: [] } : karar(d.birinci, d.ikinci, d.turkce, d.konusmaVar, a.anahtar, a.yoksay || [], Object.keys(a.tuzak || {}));
  Gunluk.olay({ zaman: yerelZaman(), gun: +kimlik.split('-')[0], olay: 'dinle', adim: kimlik, dosya: ad, ...d, ...k });
  return { ...k, dosya: ad };
}

/* ---------- Kayıtları paylaşma: sıkıştırmasız zip ---------- */
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc32 = b => { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function zipYap(dosyalar) {
  const parca = [], dizin = []; let yer = 0;
  for (const [ad, icerik] of dosyalar) {
    const a = new TextEncoder().encode(ad), c = crc32(icerik), ortak = v => { v.setUint16(0, 20, true); v.setUint16(2, 0x800, true); v.setUint32(6, 0x21 << 16, true); v.setUint32(10, c, true); v.setUint32(14, icerik.length, true); v.setUint32(18, icerik.length, true); v.setUint16(22, a.length, true); };
    const b = new Uint8Array(30 + a.length), bv = new DataView(b.buffer); bv.setUint32(0, 0x04034b50, true); ortak(new DataView(b.buffer, 4)); b.set(a, 30);
    const d = new Uint8Array(46 + a.length), dv = new DataView(d.buffer); dv.setUint32(0, 0x02014b50, true); dv.setUint16(4, 20, true); ortak(new DataView(d.buffer, 6)); dv.setUint32(42, yer, true); d.set(a, 46);
    parca.push(b, icerik); dizin.push(d); yer += b.length + icerik.length;
  }
  const boy = dizin.reduce((t, d) => t + d.length, 0), s = new Uint8Array(22), sv = new DataView(s.buffer);
  sv.setUint32(0, 0x06054b50, true); sv.setUint16(8, dizin.length, true); sv.setUint16(10, dizin.length, true); sv.setUint32(12, boy, true); sv.setUint32(16, yer, true);
  return new Blob([...parca, ...dizin, s], { type: 'application/zip' });
}
function wavYap(pcm, hiz = 16000) {
  const b = new Uint8Array(44 + pcm.length * 2), v = new DataView(b.buffer), y = (k, s) => [...s].forEach((c, i) => { b[k + i] = c.charCodeAt(0); });
  y(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); y(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, hiz, true); v.setUint32(28, hiz * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); y(36, 'data'); v.setUint32(40, pcm.length * 2, true);
  b.set(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength), 44); return b;
}
async function kayitPaketi() {
  const [olaylar, sesler] = await Promise.all([Gunluk.olaylar(), Gunluk.sesler()]), m = s => new TextEncoder().encode(s);
  return new File([zipYap([['ilerleme.json', m(localStorage.getItem(ANAHTAR) || '{}')], ['olaylar.jsonl', m(olaylar.map(o => JSON.stringify(o)).join('\n'))],
    ['cihaz.json', m(JSON.stringify({ tarayici: navigator.userAgent, ekran: [innerWidth, innerHeight, devicePixelRatio], surum: SURUM }))], ...sesler.map(s => ['ses/' + s.ad + '.wav', wavYap(s.pcm)])])],
    `kafe-kayitlari-${bugun()}.zip`, { type: 'application/zip' });
}
if (typeof module !== 'undefined') module.exports = { zipYap, wavYap };
