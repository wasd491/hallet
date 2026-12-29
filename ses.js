'use strict';
/* Ses çalma ve mikrofon. iPhone'da bilinen hatalara göre yazıldı:
   - Kasiyer sesi hep aynı <audio> öğesinden çalar: sessiz tuşunda da duyulur, ilk dokunuştan sonra kendiliğinden başlayabilir.
   - Mikrofon yalnız sen konuşurken açıktır; açık kalırsa telefon kasiyerin sesini kısar.
   - Kayıt ham sesle alınır (MediaRecorder değil); her kayıtta yeni AudioContext kurulur, arka plandan dönüşte ölü kalmaz. */
const Ses = (() => {
  const calar = new Audio(); calar.preload = 'auto'; calar.setAttribute('playsinline', '');
  const adresler = new Map(), baytlar = new Map();
  let sira = 0, acildi = false, birak = null;
  const oturum = tur => { try { if (navigator.audioSession) navigator.audioSession.type = tur; } catch { /* eski iOS */ } };

  /* Dokunma olayının içinde çağrılmalı: öğeyi sessiz bir sesle açar. */
  function uyandir() {
    if (acildi) return;
    oturum('playback');
    const b = new Uint8Array(44 + 1600), v = new DataView(b.buffer), y = (k, s) => [...s].forEach((c, i) => { b[k + i] = c.charCodeAt(0); });
    y(0, 'RIFF'); v.setUint32(4, 1636, true); y(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); y(36, 'data'); v.setUint32(40, 1600, true);
    calar.src = URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
    calar.play().then(() => { acildi = true; }).catch(() => {});
  }
  async function adres(dosya) {
    if (!adresler.has(dosya)) {
      const y = await fetch('ses/' + dosya);
      if (!y.ok) throw new Error('Ses dosyası bulunamadı.');
      const b = new Uint8Array(await y.arrayBuffer()); baytlar.set(dosya, b);
      adresler.set(dosya, URL.createObjectURL(new Blob([b], { type: 'audio/mpeg' }))); // blob: Safari parça parça istemez
    }
    return adresler.get(dosya);
  }
  /* true: sonuna kadar çaldı; false: araya başka ses ya da durdurma girdi. */
  /* Blob adresi ara sıra yüklenmezse ses bir kez de adresin içine yazılarak denenir. Dosya adresi olmaz: Safari parça parça ister, çevrimdışı kasa bütün verir. */
  async function cal(dosya, basladi) {
    try { return await calDene(dosya, basladi); } catch (e) { if (e.name === 'NotAllowedError') throw e; const b = baytlar.get(dosya); if (!b) throw e; adresler.set(dosya, 'data:audio/mpeg;base64,' + btoa(Array.from(b, c => String.fromCharCode(c)).join(''))); return calDene(dosya, basladi); }
  }
  async function calDene(dosya, basladi) {
    dur();
    const buSira = sira, a = await adres(dosya);
    if (buSira !== sira) return false;
    calar.src = a;
    const bitti = new Promise((tamam, hata) => {
      birak = () => tamam(false);
      calar.onended = () => tamam(true);
      calar.onerror = () => hata(new Error('ses çalınamadı'));
      calar.onpause = () => { if (!calar.ended) tamam(false); }; // arama geldi ya da ekran kilitlendi
    });
    bitti.catch(() => {});
    try { await Promise.race([calar.play(), new Promise((_, r) => setTimeout(() => r(new Error('ses başlamadı')), 4000))]); acildi = true; } catch (e) { if (buSira !== sira) return false; throw e; }
    if (buSira !== sira) return false;
    if (basladi) basladi();
    return bitti;
  }
  function dur() { sira++; calar.onpause = calar.onended = calar.onerror = null; calar.pause(); if (birak) { birak(); birak = null; } }

  /* ---------- Mikrofon ---------- */
  let akis = null, baglam = null, parcalar = null, tepe = 0, ilkParca = null, ilkSaat = 0;
  const mikAcikMi = () => !!(akis && akis.active);
  /* Dokunma olayının içinde, önünde await olmadan çağrılmalı; yoksa iPhone izni sormaz ya da sesi vermez. */
  function mikAc() {
    oturum('play-and-record');
    baglamKapat();
    baglam = new (window.AudioContext || window.webkitAudioContext)(); baglam.resume().catch(() => {});
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true } });
  }
  async function mikBagla(yeni) {
    akis = yeni;
    const b = baglam;
    if (!b) throw new Error('bağlam kapandı');
    if (b.state !== 'running') await Promise.race([b.resume().catch(() => {}), new Promise(r => setTimeout(r, 800))]);
    const giris = b.createMediaStreamSource(akis), sessiz = b.createGain(); sessiz.gain.value = 0;
    const al = x => {
      if (!parcalar) return;
      parcalar.push(x);
      for (const v of x) if (Math.abs(v) > tepe) tepe = Math.abs(v);
      if (ilkParca) { ilkParca(); ilkParca = null; }
    };
    let dugum = null;
    if (b.audioWorklet) try {
      await b.audioWorklet.addModule('kayit-isleyici.js');
      dugum = new AudioWorkletNode(b, 'kayitci', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' });
      dugum.port.onmessage = e => al(e.data);
    } catch (e) { console.warn('worklet', e); dugum = null; }
    if (b !== baglam) throw new Error('bağlam kapandı');
    if (!dugum) { dugum = b.createScriptProcessor(4096, 1, 1); dugum.onaudioprocess = e => al(e.inputBuffer.getChannelData(0).slice(0)); } // eski sürümler
    giris.connect(dugum); dugum.connect(sessiz); sessiz.connect(b.destination); // çıkışa bağlanmazsa işlenmez
    baglam.dugumler = [giris, dugum, sessiz]; // çöp toplayıcı kaldırmasın
  }
  /* Kayıt ancak mikrofondan ilk parça gelince başlamış sayılır; gelmezse ekran takılı kalmaz. */
  function kayitBasla(sure = 3000) {
    clearTimeout(ilkSaat); parcalar = []; tepe = 0;
    return new Promise((tamam, hata) => {
      ilkSaat = setTimeout(() => { ilkParca = null; parcalar = null; hata(new Error('veri_yok')); }, sure);
      ilkParca = () => { clearTimeout(ilkSaat); tamam(); };
    });
  }
  function duzey() { const t = tepe; tepe = 0; return t; }
  /* Kaydı 16.000 örnek/saniyeye indirip verir, mikrofonu kapatır. */
  async function kayitBitir() {
    const p = parcalar || [], hiz = baglam ? baglam.sampleRate : 48000;
    mikBirak();
    const tum = new Float32Array(p.reduce((a, x) => a + x.length, 0));
    let k = 0; for (const x of p) { tum.set(x, k); k += x.length; }
    return onAltiBin(tum, hiz);
  }
  function baglamKapat() { const b = baglam; baglam = null; if (b) { b.dugumler?.forEach(d => { try { d.disconnect(); } catch { /* bağlı değil */ } }); b.close().catch(() => {}); } }
  function mikBirak() {
    clearTimeout(ilkSaat); parcalar = null; ilkParca = null; // eski kaydın saati yeni kaydı kesmesin
    if (akis) akis.getTracks().forEach(t => t.stop()); // sıra önemli: önce mikrofon, sonra bağlam, sonra oturum türü
    akis = null; baglamKapat(); oturum('playback');
  }
  return { uyandir, cal, dur, mikAc, mikBagla, mikAcikMi, mikBirak, kayitBasla, kayitBitir, duzey };
})();

/* Dinleyici 16.000 örnek/saniye ister; telefon genelde 48.000 verir. Pencereli sinc süzgeciyle indirilir:
   telefonun kendi dönüştürücüsüne güvenmek yerine burada hesaplanır, böylece her cihazda aynı sonucu verir. */
function onAltiBin(x, hiz) {
  if (!x.length || hiz === 16000) return x;
  const oran = hiz / 16000, kes = Math.min(1, 1 / oran) * 0.94, yari = Math.ceil(16 / kes), cekirdek = new Map();
  const yap = kalan => { // kalan: çıkış örneğinin iki giriş örneği arasındaki yeri (0-15999)
    const c = new Float32Array(2 * yari); let top = 0;
    for (let k = 0; k < c.length; k++) {
      const t = k - yari + 1 - kalan / 16000, s = Math.PI * kes * t;
      top += c[k] = Math.abs(t) >= yari ? 0 : (s ? Math.sin(s) / s : 1) * (0.5 + 0.5 * Math.cos(Math.PI * t / yari));
    }
    return c.map(v => v / top);
  };
  const cikis = new Float32Array(Math.max(1, Math.floor(x.length / oran)));
  for (let i = 0; i < cikis.length; i++) {
    const tam = Math.floor(i * hiz / 16000), kalan = i * hiz - tam * 16000;
    let c = cekirdek.get(kalan); if (!c) cekirdek.set(kalan, c = yap(kalan));
    let t = 0; for (let k = 0, j = tam - yari + 1; k < c.length; k++, j++) if (j >= 0 && j < x.length) t += c[k] * x[j];
    cikis[i] = t;
  }
  return cikis;
}
if (typeof module !== 'undefined') module.exports = { onAltiBin };
