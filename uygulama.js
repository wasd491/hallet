'use strict';
/* Kafenin ekran akışı. kafe-denemesi/statik/uygulama.js'ten uyarlandı: sunucu yerine baglanti.js, ses için ses.js. */
const $ = id => document.getElementById(id);
const AD = { tea: 'çay', coffee: 'kahve', water: 'su' };
const YAZI = { dogru: 'Doğru', yanlis: 'Yanlış' };
const hataYazi = e => e.constructor === Error ? e.message : 'Bir sorun oldu. Yeniden dene.'; // tarayıcının İngilizce hataları ekrana çıkmasın
const bekle = ms => new Promise(r => setTimeout(r, ms));

let gun = null, adim = null, sesler = {}, sonuclar = {};
let durum = 'bos', baslama = 0, adimBaslama = 0;
let deneme = 0, yardim = 0, basamak = 0, duyulmayan = 0, oncekiYazi = ['', ''], sonBilgi = [], sonDosya = '';
let konusan = 'isabella'; // sahnede duran kasiyer

/* Kasiyerin hâli: dur, konusuyor, dinliyor, dusunuyor, mutlu, saskin */
const hal = ad => { $('sahne').dataset.hal = ad; };
/* Çift tıklamanın ikinci tıkı, yeni açılan ekrandaki düğmeye işlemesin. Klavye ve kendiliğinden biten kayıt etkilenmez. */
let ekranZamani = 0;
$('tezgah').addEventListener('click', e => {
  if (e.isTrusted && e.detail && durum !== 'dinliyor' && performance.now() - ekranZamani < 500) { e.stopPropagation(); e.preventDefault(); }
}, true);
function mesajYaz(metin, simgeAdi) {
  $('mesaj').textContent = metin;
  if (simgeAdi) $('mesaj').insertAdjacentHTML('afterbegin', simge(simgeAdi));
}
// Odaktaki düğme kapanınca klavye odağı kaybolmasın.
function odakla(d) { if (d && (document.activeElement === document.body || !document.activeElement || document.activeElement.disabled || document.activeElement.closest('[hidden]'))) d.focus({ preventScroll: true }); }
/* Dinleyici ilk açılışta iner; inene kadar dokunma adımları yapılabilir. */
const dinleyiciHazir = () => Dinleyici.durum === 'hazir';
function dinleyiciYaz() {
  const d = Dinleyici, bekliyor = d.durum === 'iniyor' || d.durum === 'aciliyor';
  $('dinleyiciDurum').textContent = d.durum === 'iniyor' ? `Seni dinleyecek bölüm iniyor: %${d.yuzde}. Bir kez iner. Beklemeden başlayabilirsin.`
    : d.durum === 'aciliyor' ? 'Seni dinleyecek bölüm açılıyor…' : d.durum === 'hata' ? d.hata + ' Konuşmadan devam edebilirsin.' : d.durum === 'hazir' ? (d.saklandi && navigator.serviceWorker?.controller ? 'Hazır. İnternetsiz de çalışır.' : 'Hazır.') : '';
  $('indirme').hidden = d.durum !== 'iniyor'; $('indirme').value = d.yuzde;
  $('dinleyiciYeniden').hidden = d.durum !== 'hata';
  if (!adim || durum !== 'bos') return;
  $('mik').disabled = bekliyor || d.durum === 'bekliyor';
  mikYaz(dinleyiciHazir() ? 'Dokun ve söyle' : d.durum === 'hata' ? 'Dinleyiciyi yeniden dene' : d.durum === 'aciliyor' ? 'Dinleyici açılıyor…' : `Dinleyici iniyor, %${d.yuzde}`);
}
Dinleyici.degisti = dinleyiciYaz;
$('dinleyiciYeniden').onclick = () => Dinleyici.hazirla(true);
function mikYaz(metin) { $('mikYazi').textContent = metin; }
$('mikSimge').innerHTML = simge('mikrofon');

function goster(ad) { for (const b of ['giris', 'tezgah', 'son']) $(b).hidden = b !== ad; window.scrollTo(0, 0); }

const olay = (ad, veri) => iste('/olay', { gun: gun.gun, adim: adim.id, olay: ad, veri }).catch(() => {});

/* ---------- Giriş ---------- */
let sonDurum = '';
async function giris() {
  if ($('giris').hidden) { goster('giris'); delete $('ana').dataset.gun; sonDurum = ''; }
  try {
    const d = await iste('/durum');
    sahneCiz($('girisSahne'), 'isabella', 'coffee');
    $('girisMesaj').textContent = '';
    // Değişiklik yoksa düğmeler yerinde kalır; yoksa tam o anda basılan tık kaybolur.
    const yeni = JSON.stringify(d);
    if (yeni === sonDurum) return;
    sonDurum = yeni;
    $('gunler').replaceChildren(...d.gunler.map(gunFisi));
    paketHazirla();
  } catch (e) { $('girisMesaj').textContent = hataYazi(e); }
}

function gunFisi(g) {
  const kutu = document.createElement('div'), baslik = document.createElement('h3'), yazi = document.createElement('p');
  kutu.className = g.acik ? 'fis' : 'fis kapali';
  baslik.textContent = `${g.gun}. gün: ${g.ad}`;
  const yarim = g.adim > 0 && g.adim < g.adim_sayisi, soru = g.adim >= g.adim_sayisi && !g.cevaplandi;
  yazi.className = 'soluk';
  yazi.textContent = yarim ? `${g.adim_sayisi} adımın ${g.adim} tanesi bitti. Kaldığın yerden sürer.` : soru ? 'İşin bitti. İki soru kaldı.' : g.bitti ? 'İstersen yeniden yap.'
    : g.acik ? 'Hazır.' : g.onceki_bitti ? 'Yarın açılacak.' : `${g.gun - 1}. günden sonra açılacak.`;
  const resim = document.createElement('div');
  resim.className = 'gunResim'; resim.innerHTML = GUN_RESMI[g.gun]();
  kutu.append(resim, baslik, yazi);
  if (g.bitti && !yarim) { kutu.classList.add('bitmis'); const m = document.createElement('span'); m.className = 'damga'; m.textContent = 'Bitti'; kutu.append(m); }
  if (g.acik) {
    const d = document.createElement('button');
    d.textContent = yarim ? 'Devam et' : soru ? 'Soruları yanıtla' : g.bitti ? 'Bir kez daha' : 'Başla';
    if (!g.bitti || yarim || soru) d.className = 'ana';
    d.onclick = () => gunuAc(g.gun);
    kutu.append(d);
  }
  return kutu;
}

/* Günün resimleri baştan yüklenir; yoksa yeni kasiyer gelirken yeri bir an boş görünür. */
let hazirResimler = [];
async function resimleriYukle() {
  const r = gun.gun === 3 ? '-yesil' : '', kisiler = [...new Set(gun.adimlar.map(a => a.kisi).filter(Boolean))];
  const adlar = [...['kafe', 'tezgah', 'lamba', 'lamba-yanik'].map(a => a + r), ...kisiler.flatMap(k => HALLER.map(h => `${k}-${h}${r}`)), ...Object.keys(ICECEK)];
  hazirResimler = adlar.map(a => { const i = new Image(); i.src = `resim/${a}.webp`; return i; });
  await Promise.race([Promise.all(hazirResimler.map(i => i.decode().catch(() => {}))), bekle(3000)]);
}
let gunAciliyor = false;
async function gunuAc(n) {
  Ses.uyandir(); // dokunma olayının içinde olmalı, yoksa iPhone sesi açmaz
  if (gunAciliyor) return; // resimler yüklenirken ikinci tık günü iki kez açmasın
  gunAciliyor = true;
  try {
    sesler = await iste('/sesler/liste.json');
    gun = await iste('/basla', { gun: n });
    sonuclar = gun.sonuclar;
    await resimleriYukle();
    if (gun.adim >= gun.adimlar.length) return sonGoster();
    $('ana').dataset.gun = n;
    goster('tezgah');
    adimAc(gun.adim);
  } catch (e) { $('girisMesaj').textContent = hataYazi(e); } finally { gunAciliyor = false; }
}
// Sekme açık kalıp gün değişirse yeni gün kendiliğinden görünsün.
const yenile = () => { if (!$('giris').hidden && !document.hidden) giris(); };
document.addEventListener('visibilitychange', yenile);
window.addEventListener('focus', yenile);
setInterval(yenile, 60000);
$('cik').onclick = () => { olay('ara_verdi'); sustur(); mikrofonuBirak(); giris(); };
$('fisAc').onclick = () => $('fisKutu').showModal();
$('fisKapat').onclick = () => $('fisKutu').close();
$('fisKutu').onclick = e => { if (e.target === $('fisKutu')) $('fisKutu').close(); };
// Uygulama arka plana geçince mikrofon açık kalmasın; dönünce adım yerinde durur.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden || $('tezgah').hidden) return;
  sustur();
  const yarida = durum === 'dinliyor' || durum === 'aciliyor';
  Ses.mikBirak();
  if (yarida) { hal('dur'); konusmaAc('Kayıt yarıda kaldı. Yeniden dokun ve söyle.'); }
});

/* ---------- Adım ---------- */
function adimAc(i) {
  ekranZamani = performance.now();
  adim = gun.adimlar[i];
  durum = 'bos'; adimSonucu = {};
  deneme = yardim = duyulmayan = 0; basamak = adim.hiz === 'yavas' ? 1 : 0; // zaten yavaşsa ilk yardım atlanır
  adimBaslama = Date.now();
  $('ilerleme').max = gun.adimlar.length; $('ilerleme').value = i;
  $('kacinci').textContent = `${i + 1} / ${gun.adimlar.length}`;
  konusan = adim.kisi || [...gun.adimlar.slice(0, i).reverse(), ...gun.adimlar.slice(i)].find(a => a.kisi).kisi;
  sahneKur(!adim.kapali);
  $('kasiyer').classList.toggle('senin', adim.tur === 'soyle');
  $('istek').hidden = !adim.istek;
  $('istek').innerHTML = adim.istek ? icecek(adim.istek) : '';
  $('gorev').textContent = adim.tur === 'durum' ? adim.metin : adim.gorev;
  $('yazi').textContent = $('turkce').textContent = $('mesaj').textContent = '';
  $('kasiyer').hidden = adim.tur === 'durum';
  $('secenekler').replaceChildren();
  fisCiz($('fis')); if ($('fisKutu').open) $('fisKutu').close();
  dugmeler();
  $('konusma').hidden = true;
  if (adim.tur === 'durum') { dugmeler('devam'); if (adim.kart) kartKoy(adim.kart); }
  if (adim.tur === 'dokun') { secenekKoy(adim.secenek, dokun); }
  if (adim.tur === 'soyle') {
    $('turkce').textContent = adim.tr + (adim.not ? ' ' + adim.not : '');
    if (adim.ornekli) $('yazi').textContent = adim.ornek;
    konusmaAc();
  }
  if (adim.tur === 'konus') konusmaAc();
  $('dinletYazi').textContent = adim.tur === 'soyle' ? 'Örneği dinle' : 'Yeniden dinle';
  $('gorev').focus();
  if (adim.tur === 'konus' || adim.tur === 'dokun' || adim.ornekli) cal();
}

/* Tezgâhtaki içecek. Kapalıysa içindeki ancak doğru anlayınca görünür. */
function sahneKur(acik) {
  const t = adim.tezgah && (adim.tezgah.startsWith('*') ? (sonuclar[adim.tezgah.slice(1)]?.bilgi || ['tea'])[0] : adim.tezgah);
  sahneCiz($('sahneResim'), konusan, t && (acik ? t : 'kapali'), gun.gun === 3);
  hal('dur');
}
/* Sayı kartları: dokununca söylenir. */
function kartKoy(liste) {
  $('secenekler').replaceChildren(...liste.map(([sayi, ad, ses]) => {
    const d = document.createElement('button'), k = document.createElement('small');
    d.className = 'sayi'; d.textContent = sayi; k.textContent = ad; k.lang = 'en'; d.append(k);
    d.onclick = () => { konusan = ses.split('|')[0]; sahneKur(true); cal(false, sesler[ses]); };
    return d;
  }));
}

function dugmeler(...acik) {
  for (const b of $('dugmeler').children) b.hidden = !acik.includes(b.id);
}

/* Ses: "yavas" istenmediyse adımın kendi hızı çalınır. */
function sesAdi(yavas) {
  const [kisi, metin, hiz] = adim.tur === 'soyle' ? ['isabella', adim.ornek, 'normal'] : [adim.kisi, adim.en, adim.hiz || 'normal'];
  return sesler[`${kisi}|${metin}|${yavas ? 'yavas' : hiz}`];
}
let calNo = 0;
async function cal(yavas, dosya, ornek) {
  const no = ++calNo;
  if (adim.tur !== 'soyle') hal('dur');
  $('dinlet').classList.add('caliyor');
  try { await Ses.cal(dosya || sesAdi(yavas), () => { if (no === calNo && adim.tur !== 'soyle' && !ornek) hal('konusuyor'); }); } catch (e) { // örneği kasiyer değil, sen söyleyeceksin
    console.warn('ses', e);
    if (no === calNo) $('mesaj').textContent = adim.tur === 'durum' ? 'Ses başlamadı. Karta yeniden dokun.' : 'Ses başlamadı. "' + $('dinletYazi').textContent + '" düğmesine dokun.';
  }
  if (no === calNo) sesBitti();
}
function sesBitti() {
  $('dinlet').classList.remove('caliyor');
  if ($('sahne').dataset.hal === 'konusuyor') hal('dur');
}
function sustur() { calNo++; Ses.dur(); sesBitti(); }
$('dinlet').onclick = () => {
  if (['aciliyor', 'dinliyor', 'yaziyor'].includes(durum)) return;
  if (adim.tur === 'soyle' && !adim.ornekli && !yardim && durum === 'bos') { yardim = 1; $('yazi').textContent = adim.ornek; }
  olay('dinlet'); cal();
};

/* ---------- Dokunma ---------- */
function secenekKoy(liste, islev) {
  $('secenekler').replaceChildren(...liste.map(s => {
    const d = document.createElement('button');
    if (ICECEK[s]) { d.innerHTML = icecek(s); d.className = 'resim'; d.setAttribute('aria-label', AD[s]); }
    else { d.textContent = YAZI[s] || s; if (YAZI[s]) d.insertAdjacentHTML('afterbegin', simge(s === 'dogru' ? 'tamam' : 'degil')); if (!s.startsWith('£')) d.className = 'metin'; if (/please|How|Thank|Sorry/.test(s)) d.lang = 'en'; }
    d.onclick = () => islev(s, d);
    return d;
  }));
}

function dokun(s, d) {
  deneme++;
  if (s !== adim.dogru) {
    d.classList.add('yanlis'); d.disabled = true; odakla($('secenekler').querySelector('button:enabled'));
    // Burada duyma değil seçme yanlış; yeniden dinletmek işe yaramaz.
    if (adim.istek && AD[s]) return mesajYaz(`Bu ${AD[s]}. Sen ${AD[adim.istek]} istiyorsun.`);
    $('mesaj').textContent = AD[s] ? `Bu ${AD[s]}. Bir daha dinle.` : s.startsWith('£') ? `${s} değil. Bir daha dinle.` : 'Bir daha dinle. Ne geldi?';
    return cal(true);
  }
  for (const b of $('secenekler').children) b.disabled = true;
  d.classList.add('dogru');
  $('yazi').textContent = adim.en; $('turkce').textContent = adim.tr;
  sustur(); if (adim.kapali) sahneKur(true);
  hal('mutlu'); mesajYaz(adim.dogru === 'yanlis' ? 'Bildin, yanlış içecek geldi.' : adim.dogru === 'dogru' ? 'Bildin, istediğin geldi.' : 'Doğru.', 'tamam');
  dugmeler('devam'); $('devam').focus();
  adimSonucu = { yontem: 'dokundu', deneme };
}

/* ---------- Konuşma ---------- */
let adimSonucu = {};
function konusmaAc(mesaj) {
  durum = 'bos';
  $('konusma').hidden = false;
  $('mik').classList.remove('dinliyor'); dinleyiciYaz();
  if (mesaj !== undefined) $('mesaj').textContent = mesaj; else izinIpucu();
  const kalan = adim.tur === 'konus' ? basamak < BASAMAK.length : false;
  dugmeler(...(kalan ? ['yardim'] : []), 'dokunarak');
  odakla($('mik'));
}

/* Mikrofon ilk kez açılacaksa telefonun soracağı soruyu önceden söyler. */
async function izinIpucu() {
  const buAdim = adim, izin = await izinDurumu();
  if (adim !== buAdim || durum !== 'bos' || $('mesaj').textContent) return;
  // iPhone ana ekran uygulamasında izni her açılışta yeniden sorar.
  if (izin === 'prompt' && !izinAlindi) mesajYaz('Telefon mikrofon izni sorarsa "İzin Ver"e dokun, sonra konuş.');
}

const BASAMAK = [
  () => { $('mesaj').textContent = 'Daha yavaş dinle.'; cal(true); },
  () => { $('yazi').textContent = adim.en; $('mesaj').textContent = 'Kasiyerin söylediği yukarıda yazıyor.'; },
  () => { $('turkce').textContent = adim.tr; $('mesaj').textContent = 'Türkçesi yukarıda yazıyor.'; },
  () => { $('mesaj').textContent = `Şöyle başla: ${adim.basi}`; },
  () => { $('mesaj').textContent = `Şunu söyleyebilirsin: ${adim.ornek} (${adim.ornek_tr})`; cal(false, sesler[`isabella|${adim.ornek}|normal`], true); }
];
$('yardim').onclick = () => {
  if (durum !== 'bos') return;
  yardim++; BASAMAK[basamak++]();
  olay('yardim', yardim);
  $('yardim').hidden = basamak >= BASAMAK.length; odakla($('mik'));
};

const izinDurumu = async () => (await navigator.permissions?.query({ name: 'microphone' }).catch(() => null))?.state;
const IZIN_KAPALI = 'Mikrofon izni verilmedi. Hallet\'i yukarı kaydırıp kapat, yeniden aç, sorunca "İzin Ver"e dokun.';
let izinNo = 0, izinAlindi = false;
async function mikrofonAc() {
  const buIstek = ++izinNo, buAdim = adim;
  // İzin beklenirken kullanıcı konuşmadan devam edebilir ya da çıkabilir; geç gelen izin yeni ekrana karışmaz.
  const bayat = () => buIstek !== izinNo || adim !== buAdim || durum !== 'aciliyor';
  let yeni;
  // İzin kutusu açılırsa ne yapılacağı yazsın; açılmazsa bu yazı hiç görünmez.
  const z = setTimeout(() => { if (!bayat()) { mikYaz('Önce izin ver'); $('mesaj').textContent = 'Telefon mikrofon izni soruyor. "İzin Ver"e dokun.'; } }, 600);
  try { yeni = await Ses.mikAc(); } catch (e) {
    clearTimeout(z);
    olay('mikrofon', { hata: e.name, izin: await izinDurumu() || 'bilinmiyor' });
    if (!bayat()) { Ses.mikBirak(); hal('dur'); konusmaAc(e.name === 'NotFoundError' ? 'Mikrofon bulunamadı.' : e.name === 'NotAllowedError' ? IZIN_KAPALI : 'Mikrofon açılamadı. Başka bir uygulama kullanıyor olabilir.'); }
    return false;
  }
  clearTimeout(z); izinAlindi = true;
  if (bayat()) { yeni.getTracks().forEach(t => t.stop()); return false; }
  try { await Ses.mikBagla(yeni); } catch (e) {
    if (bayat()) return false; // başka ekrana geçildi; mikrofonu oradan bıraktık
    olay('mikrofon', { hata: 'bagla: ' + e.message }); mikrofonuBirak(); hal('dur');
    konusmaAc('Mikrofon açılamadı. Yeniden dene.');
    return false;
  }
  olay('mikrofon', { acildi: true });
  return !bayat();
}
let kayitNo = 0; // eski kaydın geç gelen sonucu yeni kayda yazılmasın
function mikrofonuBirak() { durum = 'bos'; izinNo++; kayitNo++; Ses.mikBirak(); }
(function ciz() { // ses düzeyi çubuğu
  if (durum === 'dinliyor') $('duzey').firstElementChild.style.width = Math.min(100, Ses.duzey() * 160) + '%';
  requestAnimationFrame(ciz);
})();

let bitisZamani = 0;
$('mik').onclick = async () => {
  if (durum === 'dinliyor') {
    if (performance.now() - baslama < 500) return; // yanlışlıkla çift dokunma
    return kaydiBitir();
  }
  if (durum !== 'bos') return;
  if (!dinleyiciHazir()) { if (Dinleyici.durum === 'hata') Dinleyici.hazirla(true); return; }
  durum = 'aciliyor'; sustur();
  const buAdim = adim;
  if (!await mikrofonAc()) return;
  try { await Ses.kayitBasla(); } catch {
    if (durum !== 'aciliyor' || adim !== buAdim) return;
    mikrofonuBirak(); olay('mikrofon', { hata: 'veri_yok' });
    return konusmaAc('Mikrofondan ses gelmiyor. Yeniden dene.');
  }
  if (durum !== 'aciliyor' || adim !== buAdim) return; // bu arada konuşmadan devam edildi
  durum = 'dinliyor'; baslama = performance.now(); dugmeler(); hal('dinliyor');
  $('mik').classList.add('dinliyor'); mikYaz('Dinliyorum, bitince dokun'); $('mesaj').textContent = '';
  clearTimeout(bitisZamani); bitisZamani = setTimeout(() => { if (durum === 'dinliyor' && adim === buAdim) kaydiBitir(); }, 20000); // unutulursa kendiliğinden biter
};
async function kaydiBitir() {
  const buAdim = adim, buKayit = ++kayitNo;
  clearTimeout(bitisZamani);
  durum = 'yaziyor'; $('mik').disabled = true; $('mik').classList.remove('dinliyor'); hal('dusunuyor'); mikYaz('Kasiyer anlamaya çalışıyor…');
  try {
    const ses = await Ses.kayitBitir();
    const c = await iste('/dinle?adim=' + buAdim.id, ses);
    if (buKayit === kayitNo && adim === buAdim && !$('tezgah').hidden && durum === 'yaziyor') cevapla(c);
  } catch (e) { console.warn('dinle', e); if (buKayit === kayitNo && adim === buAdim && durum === 'yaziyor') { hal('saskin'); konusmaAc(hataYazi(e)); } }
}

function cevapla(c) {
  sonBilgi = c.bilgi; sonDosya = c.dosya;
  const duyulan = c.bilgi.join(' ');
  hal('saskin');
  if (c.sonuc === 'kabul') { deneme++; return anlasildi(duyulan); }
  if (c.sonuc === 'sor') {
    deneme++; durum = 'soru'; $('konusma').hidden = true;
    $('mesaj').textContent = `Tam duyamadım. Şunu mu dedin: "${duyulan}"?`;
    dugmeler('evet', 'hayir'); return $('evet').focus();
  }
  if (c.sonuc === 'tekrar_istedi' && adim.tur === 'konus') { konusmaAc('Kasiyer yeniden söylüyor.'); return cal(true); }
  deneme++;
  if (c.sonuc === 'tuzak') { konusmaAc(adim.tuzak[duyulan]); return cal(true); }
  duyulmayan++;
  const mesaj = {
    turkce: 'Bunu Türkçe söyledin. İngilizcesini dene.',
    baska: `Kasiyer "${duyulan}" duydu, yani ${AD[duyulan]}. ${adim.gorev}`,
    sessiz: 'Sesini duyamadım. Biraz daha yüksek sesle söyle.',
    mikrofon: 'Mikrofondan ses gelmiyor. Mikrofonunu kontrol et.'
  }[c.sonuc] || 'Kasiyer seni anlayamadı. İngilizcesini biraz daha yavaş söyle.';
  konusmaAc(mesaj + (duyulmayan >= 2 ? ' İstersen konuşmadan devam et; bu senin hatan sayılmaz.' : ''));
}

function anlasildi(duyulan) {
  ekranZamani = performance.now();
  durum = 'bitti'; $('konusma').hidden = true;
  oncekiYazi = [$('yazi').textContent, $('turkce').textContent];
  if (adim.kapali) sahneKur(true);
  hal('mutlu'); mesajYaz(`Kasiyer seni anladı: "${duyulan}".`, 'tamam');
  $('yazi').textContent = adim.tur === 'konus' ? adim.en : adim.ornek;
  $('turkce').textContent = adim.tr;
  adimSonucu = { yontem: 'konustu', deneme, yardim, bilgi: sonBilgi };
  dugmeler('devam', 'itiraz'); $('devam').focus();
}
$('evet').onclick = () => { olay('onay', { dosya: sonDosya, evet: true, bilgi: sonBilgi }); anlasildi(sonBilgi.join(' ')); };
$('hayir').onclick = () => { olay('onay', { dosya: sonDosya, evet: false, bilgi: sonBilgi }); duyulmayan++; konusmaAc('Yeniden söyle.'); };
$('itiraz').onclick = () => { olay('itiraz', { dosya: sonDosya, bilgi: sonBilgi }); duyulmayan++; [$('yazi').textContent, $('turkce').textContent] = oncekiYazi; sahneKur(!adim.kapali); konusmaAc('Tamam, sayılmadı. Yeniden söyle.'); };

/* Konuşmadan devam: yalnız anlamaya sayılır. */
$('dokunarak').onclick = () => {
  if (durum !== 'bos' && durum !== 'aciliyor') return;
  if (durum === 'aciliyor') mikrofonuBirak(); // izin sonradan gelirse mikrofon açık kalmasın
  sustur(); $('konusma').hidden = true; durum = 'bitti';
  if (adim.tur === 'soyle') { adimSonucu = { yontem: 'gecti', deneme }; return bitir(); }
  dugmeler(); $('mesaj').textContent = 'Ne söylemek istersin? Dokun.';
  const KALIP = { tea: 'Tea, please.', coffee: 'Coffee, please.', water: 'Water, please.' };
  const uygun = adim.anahtar.length > 1 && KALIP[adim.anahtar[0][0]]
    ? Object.fromEntries(adim.anahtar.map(([a]) => [KALIP[a], a])) : { [adim.ornek]: adim.anahtar[0].join(' ') };
  const baska = ['Thank you.', 'How much is it?', 'Sorry?', 'Water, please.'].filter(x => !(x in uygun));
  const liste = [...Object.keys(uygun), ...baska].slice(0, 3);
  secenekKoy(liste.sort(), (s, d) => {
    if (!(s in uygun)) { d.classList.add('yanlis'); d.disabled = true; odakla($('secenekler').querySelector('button:enabled')); $('mesaj').textContent = (adim.tuzak && s === 'Thank you.' && adim.tuzak['thank you']) || `Bu değil. ${adim.gorev}`; return; }
    sonBilgi = [uygun[s]]; adimSonucu = { yontem: 'dokundu', deneme, yardim, bilgi: sonBilgi };
    for (const b of $('secenekler').children) b.disabled = true;
    if (adim.kapali) sahneKur(true);
    hal('mutlu'); d.classList.add('dogru'); mesajYaz('Tamam.', 'tamam'); dugmeler('devam'); $('devam').focus();
  });
};

$('devam').onclick = () => bitir();
async function bitir() {
  dugmeler();
  if (adim.tur === 'durum') adimSonucu = { yontem: 'okudu' };
  const sonuc = { ...adimSonucu, sure: Math.round((Date.now() - adimBaslama) / 1000) };
  try {
    const v = await iste('/adim-bitti', { gun: gun.gun, adim: adim.id, sonuc });
    sonuclar[adim.id] = sonuc; gun.adim = v.adim;
    v.adim >= gun.adimlar.length ? sonGoster() : adimAc(v.adim);
  } catch (e) { console.warn('kaydet', e); $('mesaj').textContent = hataYazi(e); dugmeler('devam'); }
}

/* ---------- Fiş ---------- */
const ADI = { tea: 'Çay', coffee: 'Kahve', water: 'Su' };
function fisCiz(kutu) {
  const satirlar = [];
  for (const a of gun.adimlar) {
    const s = sonuclar[a.id];
    if (!s || !a.fis) continue;
    const nasil = a.tur === 'dokun' ? '' : s.yontem !== 'konustu' ? 'dokunarak istedin' : s.yardim ? 'yardımla söyledin' : 'kendin söyledin';
    if (a.fis.ad) satirlar.push({ ad: a.fis.ad === '*' ? ADI[s.bilgi[0]] : a.fis.ad, notlar: nasil ? [nasil] : [] });
    const son = satirlar[satirlar.length - 1];
    if (a.fis.fiyat && son) son.fiyat = a.fis.fiyat;
    if (a.fis.not && son) son.notlar.push('yanlış geldi, ' + (s.yontem !== 'konustu' ? 'dokunarak' : s.yardim ? 'yardımla' : 'kendin') + ' düzelttin');
  }
  const onceki = kutu.querySelectorAll('li').length, baslik = document.createElement('h3'), liste = document.createElement('ul');
  baslik.textContent = 'Fişin';
  satirlar.forEach((s, i) => {
    const li = document.createElement('li'), satir = document.createElement('div');
    satir.className = 'satir';
    for (const m of [s.ad, s.fiyat || '']) { const e = document.createElement('span'); e.textContent = m; satir.append(e); }
    satir.insertAdjacentHTML('afterbegin', icecek(Object.keys(ADI).find(k => ADI[k] === s.ad)));
    li.append(satir);
    if (s.notlar.length) { const n = document.createElement('small'); n.textContent = s.notlar.join(', '); li.append(n); }
    if (i >= onceki) li.className = 'yeni';
    liste.append(li);
  });
  const bos = document.createElement('p');
  bos.className = 'soluk'; bos.textContent = 'Siparişlerin burada yazılacak.';
  kutu.replaceChildren(baslik, satirlar.length ? liste : bos);
}

/* ---------- Gün sonu ---------- */
function secimKoy(kutu, ad, liste) {
  kutu.querySelectorAll('label').forEach(l => l.remove());
  for (const m of liste) {
    const l = document.createElement('label'), i = document.createElement('input');
    i.type = 'radio'; i.name = ad; i.value = m; l.append(i, m); kutu.append(l);
  }
}
function sonGoster() {
  sustur(); mikrofonuBirak(); goster('son');
  const icilen = { 1: 'tea', 2: 'water', 3: 'tea' }[gun.gun];
  konusan = gun.adimlar.filter(a => a.kisi).pop().kisi;
  $('ana').dataset.gun = gun.gun;
  sahneCiz($('sonSahne'), konusan, icilen, gun.gun === 3); $('son').dataset.hal = 'mutlu';
  fisCiz($('sonFis'));
  const say = (tur, iyi) => { const l = gun.adimlar.filter(a => a.tur === tur && a.olcme !== false && sonuclar[a.id]); return [l.filter(a => iyi(sonuclar[a.id])).length, l.length]; };
  const [anla, anlaT] = say('dokun', s => s.deneme === 1), [kon, konT] = say('konus', s => s.yontem === 'konustu' && !s.yardim);
  $('sonOzet').textContent = `Dinleyince ilk seferde anladığın: ${anla}/${anlaT}. Kasiyere yardımsız söylediğin: ${kon}/${konT}.`;
  $('sonBaslik').textContent = gun.gun === 3 ? 'Üç günü bitirdin' : 'Bugünün işi bitti';
  $('devamSoru').textContent = gun.gun === 3 ? 'Buna her gün devam etmek ister misin?' : `${gun.yarin} Yapar mısın?`;
  secimKoy($('zor'), 'zor', ['Duymak', 'Söylemek', 'Ne yapacağımı anlamak', 'Zorlanmadım']);
  secimKoy($('devamMi'), 'devam', ['Evet', 'Belki', 'Hayır']);
  $('sonMesaj').textContent = ''; $('bitirDugme').disabled = false;
  $('sonBaslik').focus();
}
$('sorular').onchange = () => { $('sonMesaj').textContent = ''; };
$('sorular').onsubmit = async e => {
  e.preventDefault();
  const v = new FormData(e.target);
  if (!v.get('zor') || !v.get('devam')) { $('sonMesaj').textContent = 'İki soruyu da seç, sonra bitir.'; return; }
  $('bitirDugme').disabled = true;
  try { await iste('/gun-bitti', { gun: gun.gun, zor: v.get('zor'), devam: v.get('devam') }); giris(); }
  catch (h) { $('sonMesaj').textContent = h.message; $('bitirDugme').disabled = false; }
};

giris();
