'use strict';
/* Telefonun içinde çalışan dinleyici: Vosk, küçük İngilizce model (41 MB, bir kez iner, telefonda kalır).
   Aynı söz iki kez dinlenir. Kapalı liste hoşgörülüdür, serbest dinleme titizdir; karar.js ikisini birleştirir. */
const LISTE = ['yes', 'no', 'tea', 'coffee', 'water', 'milk', 'one', 'two', 'three', 'four', 'five', 'ten', 'small', 'large',
  'sorry', 'again please', 'sorry again please', 'coffee please', 'tea please', 'water please', 'yes please', 'no thank you', 'thank you', 'thank you very much',
  'a coffee please', 'a tea please', 'a water please', 'a small coffee please', 'a large coffee please', 'a small tea please', 'a large tea please',
  'two coffees please', 'two teas please', 'coffee with milk please', 'how much', 'how much is it', 'three pounds', 'four pounds', 'five pounds', 'ten pounds',
  'sorry i ordered coffee', 'sorry i ordered tea', 'sorry i ordered water', 'i ordered coffee', 'i ordered tea', 'i ordered water', 'sorry i ordered a coffee', 'sorry i ordered a tea',
  'sorry coffee please', 'sorry tea please', 'sorry water please', 'no coffee please', 'no tea please'];
/* Kapalı listenin çıktısı listedeki TEK söz mü? "Kahve lütfen" sözünü "coffee ten" diye yapıştırması burada elenir. */
function tekSozMu(yazi) {
  return [yazi, yazi.replace(/^(a|it) |( (a|it))+$/g, '')].some(y => LISTE.some(s => [1, 2, 3].some(n => y === Array(n).fill(s).join(' '))));
}
/* Arka planda geçen süre sayılmaz: telefon sayfayı dondurur, dönüşte saat hemen çalar ve sağlam dinleyiciyi bozuk sanırdık. */
let gizlenme = 0;
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) { gizlenme++; localStorage.removeItem('dinleyici-aciliyor'); } }); // kullanıcı kapattıysa çökme sayılmaz
function sureli(ms, f) {
  let z; const kur = () => { const g = gizlenme; z = setTimeout(() => document.hidden || g !== gizlenme ? kur() : f(), ms); };
  kur(); return () => clearTimeout(z);
}
const Dinleyici = {
  durum: 'bekliyor', // bekliyor, iniyor, aciliyor, hazir, hata
  yuzde: 0, hata: '', son: null, saklandi: false, degisti: () => {}, _model: null, _is: null,

  /* Model açılırken telefon belleği yetmezse sayfa kendiliğinden kapanır. İşaret bunu sonraki açılışta anlatır. */
  coktuMu() { return +(localStorage.getItem('dinleyici-aciliyor') || 0) >= 2; },
  _yaz(durum, ek = {}) { Object.assign(this, { durum }, ek); this.degisti(); },
  hazirla(yenidenDene) {
    if (this._is && this.durum !== 'hata') return this._is;
    if (yenidenDene) localStorage.removeItem('dinleyici-aciliyor');
    else if (this.coktuMu()) { this._yaz('hata', { hata: 'Dinleyici bu telefonda iki kez açılamadı.' }); return Promise.resolve(false); }
    return this._is = this._ac().then(() => true, e => { console.warn('dinleyici', e); this._kapat(); this._yaz('hata', { hata: e.message }); return false; });
  },
  _kapat() { try { this._model?.worker.terminate(); } catch { /* zaten kapalı */ } this._model = null; },
  /* Model bir kez iner ve Cache Storage'da kalır. Yer yoksa yine çalışır, ama sonraki açılışta yeniden iner. */
  async _modelAl() {
    for (let k = 1; ; k++) try { return await this._indir(); } catch (e) { console.warn('model', k, e); if (k === 3 || !navigator.onLine) throw new Error('Dinleyici inmedi. İnternetini kontrol et.'); await new Promise(r => setTimeout(r, 1500 * k)); }
  },
  async _indir() {
    const adres = new URL('model/kucuk-en-us-0.15.tar.gz', document.baseURI).href, BOY = 41251524;
    const enCok = (s, ms) => Promise.race([s, new Promise(r => setTimeout(r, ms, null))]).catch(() => null);
    const kasa = await enCok(caches.open(MODEL_KASASI), 5000), eski = kasa && await enCok(kasa.match(adres).then(y => y?.arrayBuffer()), 8000);
    if (eski?.byteLength === BOY) { this.saklandi = true; return new Uint8Array(eski); }
    this._yaz('iniyor', { yuzde: 0 });
    let kilit = null; try { kilit = await navigator.wakeLock?.request('screen'); } catch { /* desteklenmiyor */ } // inerken ekran kapanmasın
    const kes = new AbortController(); let dur = () => {}; const saat = () => { dur(); dur = sureli(20000, () => kes.abort()); };
    try {
      saat();
      const y = await fetch(adres, { signal: kes.signal, cache: 'no-store' });
      if (!y.ok) throw new Error('HTTP ' + y.status);
      const o = y.body.getReader(), b = new Uint8Array(BOY); let n = 0;
      while (n < BOY) { const { done, value } = await o.read(); if (done) break; // bütün baytlar gelince "bitti" haberi beklenmez, bazen gelmiyor
        saat(); if (n + value.length > BOY) throw new Error('fazla indi'); b.set(value, n); n += value.length; const yuzde = Math.min(99, Math.floor(n / BOY * 100)); if (yuzde !== this.yuzde) this._yaz('iniyor', { yuzde }); }
      if (n !== BOY) throw new Error('eksik indi: ' + n);
      // Beklenmez: WebKit'te saklama ara sıra yanıt vermiyor. Saklanamazsa ders yine başlar, model sonraki açılışta yeniden iner.
      kasa?.put(adres, new Response(b)).then(() => { this.saklandi = true; this.degisti(); }, e => console.warn('model saklanamadı', e));
      return b;
    } finally { dur(); kilit?.release().catch(() => {}); }
  },
  async _ac() {
    this._yaz('aciliyor', { yuzde: 0, hata: '' });
    const model = await this._modelAl();
    localStorage.setItem('dinleyici-aciliyor', +(localStorage.getItem('dinleyici-aciliyor') || 0) + 1); this._yaz('aciliyor', { yuzde: 100 });
    try {
      const kok = new URL('./', document.baseURI), { VoskClient } = await import(new URL('vosk/vosk.wasm.js', kok));
      const m = this._model = new VoskClient({ modelUrl: 'model', modelData: model, workerUrl: new URL('vosk/vosk.worker.js', kok).href, wasmUrl: new URL('vosk/vosk.wasm', kok).href, logLevel: -1 });
      await new Promise((tamam, hata) => {
        const dur = sureli(60000, () => hata(new Error('Dinleyici açılamadı: süre doldu.'))), bitir = f => x => { dur(); f(x); };
        m.addEventListener('load', bitir(e => e.detail.result ? tamam() : hata(new Error('Dinleyici açılamadı.'))));
        m.addEventListener('error', bitir(e => hata(new Error('Dinleyici açılamadı: ' + (e.detail?.error || '?')))));
        m.worker.addEventListener('error', bitir(e => hata(new Error('Dinleyici açılamadı: ' + (e.message || 'işçi')))));
      });
      await this._gecis(new Float32Array(8000), true); // ilk dinleme yavaştır, önden yapılır
      this._yaz('hazir');
    } finally { localStorage.removeItem('dinleyici-aciliyor'); }
  },
  _gecis(ses, kapali) {
    return new Promise((tamam, hata) => {
      const t = new this._model.KaldiRecognizer(16000, kapali ? JSON.stringify([...LISTE, '[unk]']) : undefined), sozler = []; let bitti = false;
      const dur = sureli(20000, () => hata(new Error('Dinleyici yanıt vermedi. Yeniden dene.')));
      const al = m => { sozler.push(...(m.result.result || [])); if (!bitti) { bitti = true; return t.retrieveFinalResult(); } dur(); t.remove(); tamam(sozler.map(s => s.word).join(' ')); };
      t.on('error', m => { dur(); hata(new Error('Dinleyici takıldı: ' + m.error)); });
      t.on('result', al); t.on('partialresult', al); t.setWords(true); t.acceptWaveformFloat(ses, 16000);
    });
  },
  /* ses: 16.000 örnek/saniye. birinci: serbest (titiz), ikinci: kapalı liste (hoşgörülü). */
  async dinle(ses) {
    const b = performance.now(), duzey = Math.sqrt(ses.reduce((t, x) => t + x * x, 0) / ses.length);
    let ham, birinci;
    // Takılan işçi kendiliğinden düzelmez: kapatılır, düğme "yeniden dene"ye döner.
    try { ham = await this._gecis(ses, true); birinci = await this._gecis(ses, false); } catch (e) { this._kapat(); this._yaz('hata', { hata: 'Dinleyici durdu.' }); throw new Error('Dinleyici durdu. Düğmeye dokun, yeniden açılsın.'); }
    const ikinci = tekSozMu(ham) ? ham : '';
    return this.son = { birinci, ikinci, ham, turkce: 0, konusmaVar: !!(ham || birinci), duzey: +duzey.toFixed(4), sure: +(ses.length / 16000).toFixed(2), ms: Math.round(performance.now() - b) };
  }
};
if (typeof module !== 'undefined') module.exports = { tekSozMu, LISTE };
