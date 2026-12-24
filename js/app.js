import { db } from "./firebase-config.js";
import { collection, getDocs, doc, getDoc, setDoc, query, orderBy } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const girisAlani = document.getElementById("girisAlani");
const duyuruAlani = document.getElementById("duyuruAlani");
const ustBilgi = document.getElementById("ustBilgi");
const btnCikis = document.getElementById("btnCikis");
const btnVeliEkleAc = document.getElementById("btnVeliEkleAc");
const veliEkleKutusu = document.getElementById("veliEkleKutusu");
const veliChipBar = document.getElementById("veliChipBar");

let tumSiniflar = [];
let kayitModu = false;
let oturum = JSON.parse(localStorage.getItem("nkal_oturum") || "null");

siniflariYukle().then(() => {
  if (oturum) ekraniAc();
});

async function siniflariYukle() {
  const snap = await getDocs(collection(db, "siniflar"));
  tumSiniflar = [];
  snap.forEach(d => tumSiniflar.push({ id: d.id, ad: d.data().ad }));
  tumSiniflar.sort((a, b) => a.id.localeCompare(b.id, "tr", { numeric: true }));

  const html = `<option value="">Sınıfınızı seçin...</option>` +
    tumSiniflar.map(s => `<option value="${s.id}">${s.ad}</option>`).join("");
  document.getElementById("sinifSec").innerHTML = html;
  document.getElementById("ekleSinifSec").innerHTML = html;
}

document.getElementById("tabVeli").addEventListener("click", () => {
  document.getElementById("tabVeli").classList.add("active");
  document.getElementById("tabOgretmen").classList.remove("active");
  document.getElementById("veliForm").classList.remove("hidden");
  document.getElementById("ogretmenForm").classList.add("hidden");
});

document.getElementById("tabOgretmen").addEventListener("click", () => {
  document.getElementById("tabOgretmen").classList.add("active");
  document.getElementById("tabVeli").classList.remove("active");
  document.getElementById("ogretmenForm").classList.remove("hidden");
  document.getElementById("veliForm").classList.add("hidden");
});

document.getElementById("btnVeliGiris").addEventListener("click", async () => {
  const sinifId = document.getElementById("sinifSec").value;
  const ogrNo = document.getElementById("ogrNo").value.trim();
  const hata = document.getElementById("veliHata");
  if (!sinifId || !ogrNo) return (hata.textContent = "Lütfen sınıf ve okul numarasını girin.");

  const dogrulama = await ogrenciDogrula(sinifId, ogrNo);
  if (!dogrulama.ok) return (hata.textContent = dogrulama.mesaj);

  oturum = {
    tip: "veli",
    ogrenciler: [{ sinifId, sinifAd: dogrulama.sinifAd, ogrNo }]
  };
  localStorage.setItem("nkal_oturum", JSON.stringify(oturum));
  hata.textContent = "";
  ekraniAc();
});

document.getElementById("btnOgrModDegistir").addEventListener("click", () => {
  kayitModu = !kayitModu;
  document.getElementById("ogrKayitAlanlari").classList.toggle("hidden", !kayitModu);
  document.getElementById("ogrBaslik").textContent = kayitModu ? "Öğretmen Kayıt Talebi" : "Öğretmen Girişi";
  document.getElementById("btnOgrIslem").textContent = kayitModu ? "Onay Talebi Gönder" : "Giriş Yap";
  document.getElementById("btnOgrModDegistir").textContent = kayitModu ? "Zaten kaydım var, Giriş Yap" : "İlk defa giriyorum (Onaylı Kayıt Talebi Oluştur)";
  document.getElementById("ogrMesaj").textContent = "";
});

document.getElementById("btnOgrIslem").addEventListener("click", async () => {
  const kullanici = document.getElementById("ogrKullanici").value.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
  const sifre = document.getElementById("ogrSifre").value.trim();
  const mesaj = document.getElementById("ogrMesaj");
  mesaj.className = "hata";

  if (!kullanici || !sifre) return (mesaj.textContent = "Kullanıcı adı ve şifre zorunludur.");

  const ref = doc(db, "ogretmenler", kullanici);
  const snap = await getDoc(ref);

  if (kayitModu) {
    const adSoyad = document.getElementById("ogrAdSoyad").value.trim();
    const brans = document.getElementById("ogrBrans").value.trim();
    if (!adSoyad) return (mesaj.textContent = "Lütfen adınızı ve soyadınızı yazın.");
    if (snap.exists()) return (mesaj.textContent = "Bu kullanıcı adı zaten kayıtlı.");

    await setDoc(ref, { adSoyad, brans, kullanici, sifre, onayli: false });
    mesaj.className = "bilgi";
    mesaj.textContent = "Talebiniz alındı! İdare onayladıktan sonra giriş yapabilirsiniz.";
    return;
  }

  if (!snap.exists()) return (mesaj.textContent = "Kullanıcı bulunamadı. Önce kayıt talebi oluşturun.");
  const veri = snap.data();
  if (veri.sifre !== sifre) return (mesaj.textContent = "Şifre hatalı.");
  if (!veri.onayli) return (mesaj.textContent = "Hesabınız henüz idare tarafından onaylanmadı.");

  oturum = { tip: "ogretmen", adSoyad: veri.adSoyad, ogrenciler: [] };
  localStorage.setItem("nkal_oturum", JSON.stringify(oturum));
  mesaj.textContent = "";
  ekraniAc();
});

btnVeliEkleAc.addEventListener("click", () => {
  veliEkleKutusu.classList.remove("hidden");
  document.getElementById("ekleHata").textContent = "";
});

document.getElementById("btnVeliEkleKapat").addEventListener("click", () => {
  veliEkleKutusu.classList.add("hidden");
});

document.getElementById("btnOgrenciKaydet").addEventListener("click", async () => {
  const sinifId = document.getElementById("ekleSinifSec").value;
  const ogrNo = document.getElementById("ekleOgrNo").value.trim();
  const hata = document.getElementById("ekleHata");
  if (!sinifId || !ogrNo) return (hata.textContent = "Sınıf ve okul numarasını girin.");

  const dogrulama = await ogrenciDogrula(sinifId, ogrNo);
  if (!dogrulama.ok) return (hata.textContent = dogrulama.mesaj);

  oturum.ogrenciler = oturum.ogrenciler || [];
  const zatenVar = oturum.ogrenciler.some(o => o.sinifId === sinifId && o.ogrNo === ogrNo);
  if (!zatenVar) {
    oturum.ogrenciler.push({ sinifId, sinifAd: dogrulama.sinifAd, ogrNo });
    localStorage.setItem("nkal_oturum", JSON.stringify(oturum));
  }

  document.getElementById("ekleOgrNo").value = "";
  veliEkleKutusu.classList.add("hidden");
  ekraniAc();
});

btnCikis.addEventListener("click", () => {
  localStorage.removeItem("nkal_oturum");
  location.reload();
});

async function ogrenciDogrula(sinifId, ogrNo) {
  const snap = await getDoc(doc(db, "siniflar", sinifId));
  if (!snap.exists()) return { ok: false, mesaj: "Sınıf bulunamadı." };
  const ogrenciler = snap.data().ogrenciler || [];
  if (!ogrenciler.includes(ogrNo)) return { ok: false, mesaj: "Bu okul numarası seçilen sınıfta bulunamadı." };
  return { ok: true, sinifAd: snap.data().ad };
}

async function ekraniAc() {
  girisAlani.classList.add("hidden");
  duyuruAlani.classList.remove("hidden");
  ustBilgi.classList.remove("hidden");
  btnCikis.classList.remove("hidden");
  btnVeliEkleAc.classList.remove("hidden");

  if (oturum.tip === "ogretmen") {
    ustBilgi.textContent = `Öğretmen: ${oturum.adSoyad}`;
  } else {
    const ilk = oturum.ogrenciler[0];
    ustBilgi.textContent = `${ilk.sinifAd} | No: ${ilk.ogrNo}`;
  }

  const ogrList = oturum.ogrenciler || [];
  if ((oturum.tip === "ogretmen" && ogrList.length > 0) || ogrList.length > 1) {
    veliChipBar.classList.remove("hidden");
    veliChipBar.innerHTML = `<span style="font-size:0.8rem;color:#4B5563;font-weight:600;">Takip Edilen Öğrenciler:</span>`;
    ogrList.forEach((o, idx) => {
      const chip = document.createElement("span");
      chip.className = "ogrenci-chip";
      chip.innerHTML = `${o.sinifAd} | No: ${o.ogrNo} <button title="Kaldır">×</button>`;
      chip.querySelector("button").addEventListener("click", () => {
        if (oturum.tip === "veli" && oturum.ogrenciler.length === 1) return;
        oturum.ogrenciler.splice(idx, 1);
        localStorage.setItem("nkal_oturum", JSON.stringify(oturum));
        ekraniAc();
      });
      veliChipBar.appendChild(chip);
    });
  } else {
    veliChipBar.classList.add("hidden");
  }

  const akis = document.getElementById("duyuruAkisi");
  const takipSiniflar = ogrList.map(o => o.sinifId);
  const takipAnahtarlar = ogrList.map(o => `${o.sinifId}_${o.ogrNo}`);

  let html = "";

  // 1. Veliye Özel Devamsızlık Bildirimleri
  if (takipAnahtarlar.length > 0) {
    const devSnap = await getDocs(query(collection(db, "devamsizliklar"), orderBy("olusturma", "desc")));
    devSnap.forEach(d => {
      const item = d.data();
      if (!takipAnahtarlar.includes(item.hedefAnahtar)) return;
      html += `
        <div class="card card-Acil">
          <span class="badge badge-Acil">Devamsızlık Bilgilendirmesi</span>
          <h3 style="margin:4px 0 6px; font-size:0.98rem;">${item.sinifAd} | No: ${item.ogrNo} (${item.tarih})</h3>
          <div style="font-size:0.93rem;">Yok yazıldığı dersler: <strong>${item.dersler}</strong></div>
        </div>`;
    });
  }

  // 2. Duyurular (Tüm Okul + Öğretmen + Sınıf + Öğrenciye Özel)
  const snap = await getDocs(query(collection(db, "duyurular"), orderBy("tarih", "desc")));
  let bulunan = 0;
  snap.forEach(d => {
    const item = d.data();
    const hedefler = item.hedef || ["ALL"];

    let goster = false;
    if (hedefler.includes("ALL")) goster = true;
    if (oturum.tip === "ogretmen" && hedefler.includes("OGRETMEN")) goster = true;
    if (takipSiniflar.some(s => hedefler.includes(s))) goster = true;
    if (takipAnahtarlar.some(k => hedefler.includes(k))) goster = true;

    if (!goster) return;
    bulunan++;

    const tarihStr = item.tarih ? item.tarih.toDate().toLocaleDateString("tr-TR") : "";
    const etiketAd = item.kategori === "Ogretmen" ? "Öğretmen Duyurusu" : (item.kategori === "Ozel" ? "Öğrenciye Özel" : item.kategori);
    html += `
      <div class="card card-${item.kategori}">
        <span class="badge badge-${item.kategori}">${etiketAd}</span>
        <h3 style="margin:4px 0 8px; font-size:1rem;">${item.baslik}</h3>
        <div style="font-size:0.93rem; white-space:pre-line;">${item.icerik}</div>
        <div class="tarih">${tarihStr}</div>
      </div>`;
  });

  akis.innerHTML = html || `<div class="card">Şu an aktif duyuru bulunmuyor.</div>`;
}
