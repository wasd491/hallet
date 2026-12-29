'use strict';
/* Bilgisayardaki sunucunun işini telefonda yapar: gün kilidi, ilerleme, günlük ve ses kayıtları.
   İlerleme localStorage'da (küçük, anında yazılır), günlük ve sesler IndexedDB'de. Hiçbiri internete gitmez. */
const ANAHTAR = 'kafe-ilerleme', HEPSI_ACIK = 'kafe-hepsi-acik';

/* Yerel takvim günü. toISOString kullanılmaz: gece yarısından sonra dünü gösterir. */
function bugun(simdi = new Date()) {
  const i = n => String(n).padStart(2, '0');
  return `${simdi.getFullYear()}-${i(simdi.getMonth() + 1)}-${i(simdi.getDate())}`;
}

class Ilerleme {
  constructor(gunler, kutu, gunFn = bugun) {
    this.GUN = Object.fromEntries(gunler.map(g => [g.gun, g])); this.liste = gunler;
    this.kutu = kutu; this.bugun = gunFn; this.gunler = this.oku();
  }
  static bos(v = {}) { return { adim: 0, sonuclar: {}, bitti: null, tekrar: 0, cevaplar: [], cevaplandi: !!v.bitti, ...v }; }
  oku() {
    const yazi = this.kutu.getItem(ANAHTAR);
    if (!yazi) return {};
    try {
      const v = JSON.parse(yazi);
      if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('biçim');
      return Object.fromEntries(Object.entries(v).filter(([n]) => this.GUN[n]).map(([n, g]) => [n, Ilerleme.bos(g)]));
    } catch { // Bozuk kayıt silinmez, kenara konur; kafe baştan açılır.
      try { this.kutu.setItem(ANAHTAR + '-bozuk-' + Date.now(), yazi); } catch { /* yer yoksa yapacak bir şey yok */ }
      return {};
    }
  }
  yaz() { this.kutu.setItem(ANAHTAR, JSON.stringify(this.gunler)); }
  /* İlk gün hep açık. Sonraki gün, önceki gün bitirildikten bir gün sonra açılır. */
  acikMi(n) {
    if (!this.GUN[n]) return false;
    if (this.kutu.getItem(HEPSI_ACIK)) return true; // yalnız deneme için; "Sorun mu var?" ekranından açılır
    const o = this.gunler[n - 1]?.bitti;
    return n === 1 || !!(o && o < this.bugun());
  }
  ozet() {
    return this.liste.map(g => {
      const k = this.gunler[g.gun];
      return { gun: g.gun, ad: g.ad, adim_sayisi: g.adimlar.length, acik: this.acikMi(g.gun),
        onceki_bitti: g.gun === 1 || !!this.gunler[g.gun - 1]?.bitti, adim: k?.adim ?? null, bitti: k?.bitti ?? null, cevaplandi: k?.cevaplandi ?? null };
    });
  }
  /* Yarım kalan günü sürdürür; bitmiş günü baştan açar. */
  basla(n) {
    const g = this.gunler[n] ||= Ilerleme.bos();
    if (g.adim >= this.GUN[n].adimlar.length && g.cevaplandi) Object.assign(g, { adim: 0, sonuclar: {}, tekrar: g.tekrar + 1, cevaplandi: false });
    this.yaz();
    return g;
  }
  /* Yalnız sıradaki adım ilerletir; çift tıklama sırayı bozmaz. */
  adimBitti(kimlik, sonuc) {
    const [n, sira] = kimlik.split('-'), g = this.gunler[n];
    if (g && +sira === g.adim + 1) {
      g.adim++; g.sonuclar[kimlik] = sonuc;
      if (g.adim >= this.GUN[n].adimlar.length) g.bitti ||= this.bugun();
      this.yaz();
    }
    return g ? g.adim : 0;
  }
  gunBitti(n, cevap) {
    const g = this.gunler[n];
    if (!g || g.adim < this.GUN[n].adimlar.length) return false;
    if (!g.cevaplandi) { g.cevaplandi = true; g.cevaplar.push({ tarih: this.bugun(), ...cevap }); this.yaz(); }
    return true;
  }
}
if (typeof module !== 'undefined') module.exports = { Ilerleme, bugun, ANAHTAR, HEPSI_ACIK };
