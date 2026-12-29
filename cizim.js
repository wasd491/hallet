'use strict';
/* Kafenin resimleri statik/resim klasöründe. Yerel yapay zekâ modelleriyle üretildi, elle seçilip düzeltildi;
   nasıl üretildikleri: gorsel_uret/BENIOKU.md. Düğme simgeleri burada, elle yazılmış SVG. */
const svg = (kutu, ic, ek = '') => `<svg viewBox="${kutu}" aria-hidden="true" ${ek}>${ic}</svg>`;
const ICECEK = { coffee: 1, tea: 1, water: 1, kapali: 1 }; // kapali: içindeki görünmez, dinlemeden bilinmez
const icecek = ad => `<img src="resim/${ad}.webp" alt="" draggable="false">`;

const SIMGE = {
  mikrofon: '<rect x="8.500" y="2.500" width="7" height="12" rx="3.500" fill="currentColor"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.500M8.500 21.500h7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  tamam: '<path d="M4.500 12.500l5 5 10-11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  degil: '<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  ok: '<path d="M3 12h16M13 5.500l7 6.500-7 6.500" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"/>'
};
const simge = ad => svg('0 0 24 24', SIMGE[ad], 'class="simge"');

/* ---------- Kafe: duvar, lamba, kasiyer, tezgâhın önü, içecek ---------- */
const HALLER = ['dur', 'konusuyor', 'dinliyor', 'mutlu', 'saskin'];
/* Yalnız değişen parça yenilenir; bütün sahne yeniden kurulsaydı her adımda resimler bir an kaybolurdu. */
function sahneCiz(kutu, kisi, tezgah, yesil) {
  const r = yesil ? '-yesil' : '', anahtar = kisi + r;
  if (kutu.dataset.sahne !== anahtar) {
    const resim = (ad, sinif) => `<img class="${sinif}" src="resim/${ad}.webp" alt="" draggable="false">`;
    kutu.dataset.sahne = anahtar;
    kutu.innerHTML = `<div class="kafe">${resim('kafe' + r, 'duvar')}<div class="isik"></div>`
      + HALLER.map(h => resim(`${kisi}-${h}${r}`, 'kisi ' + h)).join('')
      + resim('tezgah' + r, 'on') + resim('lamba' + r, 'lamba') + resim('lamba-yanik' + r, 'lamba yanik') + '<div class="tezgahta"></div></div>';
  }
  const yer = kutu.querySelector('.tezgahta');
  if (yer.dataset.ne !== (tezgah || '')) { yer.dataset.ne = tezgah || ''; yer.innerHTML = tezgah ? icecek(tezgah) : ''; }
}

/* Gün fişlerinin resimleri */
const GUN_RESMI = {
  1: () => icecek('coffee') + icecek('tea') + icecek('water'),
  2: () => icecek('tea') + '<span class="etiket">£4</span>',
  3: () => icecek('tea') + simge('ok') + icecek('coffee')
};
