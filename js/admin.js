import { auth, db } from "./firebase-config.js";
import { signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection, addDoc, getDocs, setDoc, updateDoc, doc, deleteDoc,
  query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const loginCard = document.getElementById("loginCard");
const panelArea = document.getElementById("panelArea");
const btnLogout = document.getElementById("btnLogout");

let sinifVerileri = {}; // { "9A": { ad: "9-A", ogrenciler: ["101", ...] } }

// Bugünün tarihini devamsızlık kutusuna otomatik koy
document.getElementById("devTarih").value = new Date().toISOString().split("T")[0];

onAuthStateChanged(auth, (user) => {
  if (user) {
    loginCard.classList.add("hidden");
    panelArea.classList.remove("hidden");
    btnLogout.classList.remove("hidden");
    siniflariYukle();
    ogretmenleriYukle();
    duyurulariYukle();
    devamsizliklariYukle();
  } else {
    loginCard.classList.remove("hidden");
    panelArea.classList.add("hidden");
    btnLogout.classList.add("hidden");
  }
});

document.getElementById("btnLogin").addEventListener("click", async () => {
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;
  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch {
    document.getElementById("loginStatus").textContent = "E-posta veya şifre hatalı.";
  }
});

btnLogout.addEventListener("click", () => signOut(auth));

// Duyuru sınıf seçilince öğrencileri doldur ve "Tüm Okul" işaretini kaldır
document.getElementById("duyuruSinifSec").addEventListener("change", (e) => {
  const sinifId = e.target.value;
  const ogrSec = document.getElementById("duyuruOgrSec");
  if (!sinifId) {
    ogrSec.innerHTML = `<option value="">Tüm sınıf (veya öğrenci seçin)</option>`;
    ogrSec.disabled = true;
    return;
  }
  document.getElementById("tumOkulCheck").checked = false;
  const liste = (sinifVerileri[sinifId]?.ogrenciler || []).slice().sort((a, b) => Number(a) - Number(b));
  ogrSec.innerHTML = `<option value="">Tüm ${sinifVerileri[sinifId].ad} Sınıfı</option>` +
    liste.map(no => `<option value="${no}">Sadece No: ${no}</option>`).join("");
  ogrSec.disabled = false;
});

document.getElementById("ogretmenCheck").addEventListener("change", (e) => {
  if (e.target.checked) {
    document.getElementById("tumOkulCheck").checked = false;
    document.getElementById("duyuruSinifSec").value = "";
    document.getElementById("duyuruOgrSec").disabled = true;
  }
});

// Devamsızlık sınıf seçilince öğrencileri doldur
document.getElementById("devSinifSec").addEventListener("change", (e) => {
  const sinifId = e.target.value;
  const ogrSec = document.getElementById("devOgrSec");
  if (!sinifId) {
    ogrSec.innerHTML = `<option value="">Önce sınıf seçin...</option>`;
    ogrSec.disabled = true;
    return;
  }
  const liste = (sinifVerileri[sinifId]?.ogrenciler || []).slice().sort((a, b) => Number(a) - Number(b));
  ogrSec.innerHTML = `<option value="">Öğrenci numarası seçin...</option>` +
    liste.map(no => `<option value="${no}">${sinifVerileri[sinifId].ad} — No: ${no}</option>`).join("");
  ogrSec.disabled = false;
});

// Tam gün seçilince tek tek dersleri temizle
document.getElementById("tamGunCheck").addEventListener("change", (e) => {
  if (e.target.checked) {
    document.querySelectorAll(".ders-cb").forEach(cb => cb.checked = false);
  }
});

// e-Okul Excel Okuma
document.getElementById("btnExcelYukle").addEventListener("click", async () => {
  const fileInput = document.getElementById("excelFile");
  const status = document.getElementById("excelStatus");
  if (!fileInput.files.length) return (status.textContent = "Önce Excel dosyası seçin.");

  status.textContent = "İşleniyor...";
  const data = await fileInput.files[0].arrayBuffer();
  const workbook = XLSX.read(data, { type: "array" });
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1, defval: "" });

  let noIdx = -1, subeIdx = -1, startRow = 0;
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const rowLower = rows[i].map(c => String(c).toLocaleLowerCase("tr-TR").trim());
    noIdx = rowLower.findIndex(c => c.includes("okul no") || c.includes("öğrenci no") || c === "no");
    subeIdx = rowLower.findIndex(c => c.includes("şube") || c.includes("sınıf"));
    if (noIdx !== -1 && subeIdx !== -1) { startRow = i + 1; break; }
  }

  if (noIdx === -1 || subeIdx === -1) {
    return (status.textContent = "Hata: 'Okul No' ve 'Şube/Sınıf' sütunları bulunamadı.");
  }

  const sinifMap = {};
  for (let i = startRow; i < rows.length; i++) {
    const ogrNo = String(rows[i][noIdx] || "").trim();
    const rawSube = String(rows[i][subeIdx] || "").trim().toUpperCase();
    if (!ogrNo || !rawSube || isNaN(Number(ogrNo))) continue;

    const cleanId = rawSube.replace(/[^0-9A-ZÇĞİÖŞÜ]/g, "");
    if (!sinifMap[cleanId]) sinifMap[cleanId] = { ad: rawSube, ogrenciler: new Set() };
    sinifMap[cleanId].ogrenciler.add(ogrNo);
  }

  let sayac = 0;
  for (const [sinifId, bilgi] of Object.entries(sinifMap)) {
    await setDoc(doc(db, "siniflar", sinifId), {
      ad: bilgi.ad,
      ogrenciler: Array.from(bilgi.ogrenciler)
    }, { merge: true });
    sayac++;
  }

  status.textContent = `${sayac} şube başarıyla güncellendi.`;
  siniflariYukle();
});

async function siniflariYukle() {
  const snap = await getDocs(collection(db, "siniflar"));
  const tablo = document.getElementById("sinifTablo");
  const tbody = document.getElementById("sinifTabloBody");
  const duyuruSinifSec = document.getElementById("duyuruSinifSec");
  const devSinifSec = document.getElementById("devSinifSec");

  sinifVerileri = {};
  const siniflar = [];
  snap.forEach(d => {
    const data = { id: d.id, ...d.data() };
    siniflar.push(data);
    sinifVerileri[d.id] = data;
  });
  siniflar.sort((a, b) => a.id.localeCompare(b.id, "tr", { numeric: true }));

  tbody.innerHTML = "";
  const optHtml = `<option value="">Sınıf seçin...</option>` +
    siniflar.map(s => `<option value="${s.id}">${s.ad}</option>`).join("");
  duyuruSinifSec.innerHTML = optHtml;
  devSinifSec.innerHTML = optHtml;

  if (siniflar.length > 0) tablo.classList.remove("hidden");
  siniflar.forEach(s => {
    tbody.innerHTML += `<tr><td><strong>${s.ad}</strong></td><td>${(s.ogrenciler || []).length}</td></tr>`;
  });
}

// Devamsızlık Kaydet
document.getElementById("btnDevKaydet").addEventListener("click", async () => {
  const tarih = document.getElementById("devTarih").value;
  const sinifId = document.getElementById("devSinifSec").value;
  const ogrNo = document.getElementById("devOgrSec").value;
  const status = document.getElementById("devStatus");

  const seciliDersler = Array.from(document.querySelectorAll("#dersSaatleri input:checked")).map(i => i.value);
  if (!tarih || !sinifId || !ogrNo) return (status.textContent = "Tarih, sınıf ve öğrenci seçiniz.");
  if (seciliDersler.length === 0) return (status.textContent = "En az bir ders saati (veya Tam Gün) seçiniz.");

  await addDoc(collection(db, "devamsizliklar"), {
    tarih,
    sinifId,
    sinifAd: sinifVerileri[sinifId]?.ad || sinifId,
    ogrNo,
    hedefAnahtar: `${sinifId}_${ogrNo}`,
    dersler: seciliDersler.join(", "),
    olusturma: serverTimestamp()
  });

  document.querySelectorAll("#dersSaatleri input").forEach(cb => cb.checked = false);
  status.textContent = `${sinifVerileri[sinifId]?.ad} No: ${ogrNo} devamsızlığı kaydedildi.`;
  devamsizliklariYukle();
});

async function devamsizliklariYukle() {
  const liste = document.getElementById("devListesi");
  const snap = await getDocs(query(collection(db, "devamsizliklar"), orderBy("olusturma", "desc")));
  if (snap.empty) return (liste.innerHTML = "<p style='font-size:0.85rem;color:#6B7280;'>Henüz devamsızlık kaydı yok.</p>");

  liste.innerHTML = "";
  let sayac = 0;
  snap.forEach(d => {
    if (sayac >= 15) return;
    sayac++;
    const item = d.data();
    const div = document.createElement("div");
    div.className = "item-row";
    div.innerHTML = `
      <div style="font-size:0.88rem;">
        <strong>${item.tarih}</strong> — ${item.sinifAd} | No: <strong>${item.ogrNo}</strong>
        <div style="color:#B45309;">${item.dersler}</div>
      </div>
      <button class="btn-danger">Sil</button>
    `;
    div.querySelector("button").addEventListener("click", async () => {
      if (confirm("Bu devamsızlık kaydı silinsin mi?")) {
        await deleteDoc(doc(db, "devamsizliklar", d.id));
        devamsizliklariYukle();
      }
    });
    liste.appendChild(div);
  });
}

// Öğretmen Onay Listesi
async function ogretmenleriYukle() {
  const liste = document.getElementById("ogretmenListesi");
  const snap = await getDocs(collection(db, "ogretmenler"));
  if (snap.empty) return (liste.innerHTML = "<p style='font-size:0.88rem;color:#6B7280;'>Kayıtlı veya onay bekleyen öğretmen yok.</p>");

  const kayitlar = [];
  snap.forEach(d => kayitlar.push({ id: d.id, ...d.data() }));
  kayitlar.sort((a, b) => Number(a.onayli) - Number(b.onayli));

  liste.innerHTML = "";
  kayitlar.forEach(o => {
    const div = document.createElement("div");
    div.className = "item-row";
    div.innerHTML = `
      <div>
        <span class="badge ${o.onayli ? 'badge-Onayli' : 'badge-Bekliyor'}">${o.onayli ? 'Onaylı' : 'Onay Bekliyor'}</span>
        <strong style="margin-left:6px;">${o.adSoyad}</strong>
        <span style="font-size:0.85rem;color:#4B5563;">(${o.brans || "Öğretmen"} — Kod: ${o.kullanici})</span>
      </div>
      <div style="display:flex; gap:6px;">
        ${!o.onayli ? `<button class="btn-success btn-onayla">Onayla</button>` : ""}
        <button class="btn-danger btn-sil">Sil</button>
      </div>
    `;
    const btnOnayla = div.querySelector(".btn-onayla");
    if (btnOnayla) {
      btnOnayla.addEventListener("click", async () => {
        await updateDoc(doc(db, "ogretmenler", o.id), { onayli: true });
        ogretmenleriYukle();
      });
    }
    div.querySelector(".btn-sil").addEventListener("click", async () => {
      if (confirm(`${o.adSoyad} silinsin mi?`)) {
        await deleteDoc(doc(db, "ogretmenler", o.id));
        ogretmenleriYukle();
      }
    });
    liste.appendChild(div);
  });
}

// Hızlı Duyuru Yayınla
document.getElementById("btnYayinla").addEventListener("click", async () => {
  const baslik = document.getElementById("duyuruBaslik").value.trim() || "Duyuru";
  const icerik = document.getElementById("duyuruIcerik").value.trim();
  const acil = document.getElementById("acilCheck").checked;
  const ogrSecili = document.getElementById("ogretmenCheck").checked;
  const tumOkul = document.getElementById("tumOkulCheck").checked;
  const sinifId = document.getElementById("duyuruSinifSec").value;
  const ogrNo = document.getElementById("duyuruOgrSec").value;
  const status = document.getElementById("duyuruStatus");

  if (!icerik) return (status.textContent = "Lütfen duyuru metnini yazın.");

  let hedef = [];
  let kategori = acil ? "Acil" : "Genel";

  if (ogrSecili) {
    hedef.push("OGRETMEN");
    if (!acil && !tumOkul && !sinifId) kategori = "Ogretmen";
  }
  if (sinifId) {
    if (ogrNo) {
      hedef.push(`${sinifId}_${ogrNo}`);
      if (!acil) kategori = "Ozel";
    } else {
      hedef.push(sinifId);
    }
  }
  if (tumOkul || hedef.length === 0) hedef.push("ALL");

  await addDoc(collection(db, "duyurular"), {
    baslik,
    icerik,
    kategori,
    hedef,
    tarih: serverTimestamp()
  });

  document.getElementById("duyuruBaslik").value = "";
  document.getElementById("duyuruIcerik").value = "";
  document.getElementById("acilCheck").checked = false;
  document.getElementById("ogretmenCheck").checked = false;
  document.getElementById("duyuruSinifSec").value = "";
  document.getElementById("duyuruOgrSec").innerHTML = `<option value="">Tüm sınıf (veya öğrenci seçin)</option>`;
  document.getElementById("duyuruOgrSec").disabled = true;
  document.getElementById("tumOkulCheck").checked = true;

  status.textContent = "Duyuru yayınlandı!";
  duyurulariYukle();
});

async function duyurulariYukle() {
  const liste = document.getElementById("duyuruListesi");
  const snap = await getDocs(query(collection(db, "duyurular"), orderBy("tarih", "desc")));
  if (snap.empty) return (liste.innerHTML = "<p>Henüz duyuru yok.</p>");

  liste.innerHTML = "";
  snap.forEach(d => {
    const item = d.data();
    const hedefler = item.hedef.map(h => {
      if (h === "ALL") return "Tüm Okul";
      if (h === "OGRETMEN") return "Öğretmenler";
      if (h.includes("_")) return h.replace("_", " No: ");
      return h;
    }).join(", ");
    const div = document.createElement("div");
    div.className = "item-row";
    div.innerHTML = `
      <div>
        <span class="badge badge-${item.kategori}">${item.kategori === 'Ogretmen' ? 'Öğretmen' : (item.kategori === 'Ozel' ? 'Öğrenciye Özel' : item.kategori)}</span>
        <strong style="margin-left:6px;">${item.baslik}</strong>
        <div style="font-size:0.88rem; margin-top:4px;">${item.icerik}</div>
        <small style="color:#6B7280;">Hedef: ${hedefler}</small>
      </div>
      <button class="btn-danger">Sil</button>
    `;
    div.querySelector("button").addEventListener("click", async () => {
      if (confirm("Silinsin mi?")) {
        await deleteDoc(doc(db, "duyurular", d.id));
        duyurulariYukle();
      }
    });
    liste.appendChild(div);
  });
}
