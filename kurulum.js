'use strict';
/* Ana ekrana ekleme yönergesi, çevrimdışı kurulum, yeni sürüm ve kayıt paylaşma. */
const kuruluMu = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const iphoneMu = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const PAYLAS = '<svg viewBox="0 0 24 24" aria-label="Paylaş simgesi" role="img"><path d="M12 15V3M8 6.500 12 2.500l4 4M7 10H5.500v11h13V10H17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const onceKur = iphoneMu && !kuruluMu;
if (onceKur) {
  $('kur').hidden = false; $('icerik').hidden = $('alt-bilgi').hidden = true; // Safari ile uygulamanın deposu ayrıdır; burada indirmek boşa gider
  $('kur').innerHTML = `<h2>Önce telefonuna ekle</h2><ol><li>Safari'de ${PAYLAS} <b>Paylaş</b>'a dokun. Görmüyorsan önce ··· düğmesine dokun.</li><li>Listeyi aşağı kaydır, <b>Ana Ekrana Ekle</b>'yi seç, sonra <b>Ekle</b>'ye dokun.</li><li>Ana ekrandaki <b>Hallet</b> simgesinden aç.</li></ol><button id="buradaDene" class="sade">Kurmadan burada dene</button>`;
  $('buradaDene').onclick = () => { $('buradaDene').remove(); $('icerik').hidden = $('alt-bilgi').hidden = false; Dinleyici.hazirla(); };
} else Dinleyici.hazirla();
if ('serviceWorker' in navigator && isSecureContext) {
  navigator.serviceWorker.register('sw.js').then(k => {
    const hazir = s => { // yeni sürüm ders ortasında değil, giriş ekranında dokununca geçer
      if (!s || !navigator.serviceWorker.controller || document.getElementById('yeniSurum')) return;
      const d = document.createElement('button'); d.id = 'yeniSurum'; d.textContent = 'Yeni sürüm hazır. Yenilemek için dokun.';
      d.onclick = () => { navigator.serviceWorker.addEventListener('controllerchange', () => location.reload()); (k.waiting || s).postMessage('gec'); }; // arada daha yeni sürüm geldiyse ona geç
      $('gunler').before(d);
    };
    hazir(k.waiting);
    k.addEventListener('updatefound', () => { const s = k.installing; s.addEventListener('statechange', () => { if (s.state === 'installed') hazir(s); }); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && navigator.onLine) k.update().catch(() => {}); });
  }).catch(e => console.warn('çevrimdışı kurulum', e));
}
navigator.serviceWorker?.addEventListener('controllerchange', () => dinleyiciYaz());
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});

/* Paylaşım dokunma anında başlamalı; paket önceden hazırlanır. */
let paket = null;
async function paketHazirla() {
  try { const o = await Gunluk.olaylar(); if (!o.length) return; paket = await kayitPaketi(); $('kayitPaylas').hidden = false; } catch (e) { console.warn('paket', e); }
}
$('kayitPaylas').onclick = async () => {
  if (!paket) return;
  if (navigator.canShare?.({ files: [paket] })) { try { await navigator.share({ files: [paket] }); } catch (e) { if (e.name !== 'AbortError') $('girisMesaj').textContent = 'Paylaşılamadı. Yeniden dene.'; } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(paket); a.download = paket.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};

/* Sorun olunca bana yazılabilecek bilgiler. */
$('teshisAc').onclick = async () => {
  const s = Dinleyici.son, depo = await navigator.storage?.estimate?.().catch(() => null), kalici = await navigator.storage?.persisted?.().catch(() => null);
  $('teshisYazi').textContent = [`Sürüm: ${SURUM}`, `Safari: ${(navigator.userAgent.match(/Version\/[\d.]+/) || ['?'])[0]}`, `Ana ekrandan açıldı: ${kuruluMu ? 'evet' : 'hayır'}`,
    `İnternetsiz hazır: ${navigator.serviceWorker?.controller ? (Dinleyici.saklandi ? 'evet' : 'dinleyici saklanmadı') : 'hayır'}`, `Dinleyici: ${{ bekliyor: 'bekliyor', iniyor: 'iniyor, %' + Dinleyici.yuzde, aciliyor: 'açılıyor', hazir: 'hazır', hata: 'hata' }[Dinleyici.durum]}${Dinleyici.hata ? ' (' + Dinleyici.hata + ')' : ''}`,
    `Kullanılan yer: ${depo ? Math.round(depo.usage / 1e6) + ' MB' : '?'}${kalici ? ', kalıcı' : ''}`, `Ekran: ${innerWidth}x${innerHeight}`,
    s ? `Son söz: "${s.birinci}" / "${s.ham}" (${s.sure} sn ses, ${s.ms} ms, düzey ${s.duzey})` : 'Son söz: yok', '', 'Resimler ve kasiyer sesleri yapay zekâyla üretildi.'].join('\n');
  hepsiYaz(); $('teshis').showModal();
};
const hepsiYaz = () => { $('hepsiniAc').textContent = localStorage.getItem(HEPSI_ACIK) ? 'Günleri yeniden sıraya koy' : 'Denemek için bütün günleri aç'; };
$('hepsiniAc').onclick = () => { localStorage.getItem(HEPSI_ACIK) ? localStorage.removeItem(HEPSI_ACIK) : localStorage.setItem(HEPSI_ACIK, '1'); hepsiYaz(); giris(); };
$('teshisKapat').onclick = () => $('teshis').close();
