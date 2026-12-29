'use strict';
/* karar.py'nin karşılığı. İki dinleyicinin duyduğunu birleştirir; burada yapay zekâ yok.
   İkisi aynı sonucu vermeli: testler/karsilastir.py ikisini aynı girdilerle sınar. */
const ESDEGER = {
  tea: ['tea', 'teas'], coffee: ['coffee', 'coffees', 'kofi'], water: ['water', 'waters'],
  'how much': ['how much'], 'thank you': ['thank you', 'thanks'], sorry: ['sorry'], again: ['again']
};
// Kulağa aynı gelen başka yazımlar; yalnız söz tek başına ya da kalıptaki yerindeyse.
const ES_SESLI = { tea: /^(?:sorry )?(?:a )?(?:t|tee)(?: please)?$/ };
const ICECEKLER = ['tea', 'coffee', 'water'];
const TURKCE_ESIGI = 0.5;

function sadelestir(yazi) {
  return (yazi.toLowerCase().replaceAll('’', "'").match(/\d+|\p{L}+(?:'\p{L}+)?/gu) || []).join(' ');
}
function varMi(yazi, bilgi) {
  const sade = sadelestir(yazi);
  return ESDEGER[bilgi].some(b => ` ${sade} `.includes(` ${b} `)) || (bilgi in ES_SESLI && ES_SESLI[bilgi].test(sade));
}
/* Yazının taşıdığı ilk hedef. İki farklı içecek duyulduysa belirsizdir. */
function uyan(yazi, hedefler, yoksay = []) {
  for (const hedef of hedefler) {
    const baska = ICECEKLER.some(i => !hedef.includes(i) && !yoksay.includes(i) && varMi(yazi, i));
    if (hedef.every(h => varMi(yazi, h)) && !(hedef.some(h => ICECEKLER.includes(h)) && baska)) return hedef;
  }
  return null;
}
/* Döner: { sonuc: kabul | sor | tuzak | tekrar_istedi | baska | turkce | duyamadim | sessiz, bilgi: [...] } */
function karar(birinci, ikinci, turkce, konusmaVar, hedefler, yoksay = [], tuzak = []) {
  if (!konusmaVar) return { sonuc: 'sessiz', bilgi: [] };
  if (turkce >= TURKCE_ESIGI) return { sonuc: 'turkce', bilgi: [] };
  const w = uyan(birinci, hedefler, yoksay), v = uyan(ikinci, hedefler, yoksay);
  if (w && v && w.join() === v.join()) return { sonuc: 'kabul', bilgi: w };
  if (w || v) return { sonuc: 'sor', bilgi: w || v };
  for (const t of tuzak) if (varMi(birinci, t) && varMi(ikinci, t)) return { sonuc: 'tuzak', bilgi: [t] };
  if (['sorry', 'again'].some(s => varMi(birinci, s) && varMi(ikinci, s))) return { sonuc: 'tekrar_istedi', bilgi: [] };
  for (const i of ICECEKLER) if (uyan(birinci, [[i]]) && uyan(ikinci, [[i]])) return { sonuc: 'baska', bilgi: [i] };
  return { sonuc: 'duyamadim', bilgi: [] };
}
if (typeof module !== 'undefined') module.exports = { sadelestir, varMi, uyan, karar };
