// ==========================================
// KONFIGURASI ENDPOINT & ELEMEN HALAMAN
// ==========================================
const WEB_APP_URL = "https://script.google.com/macros/s/AKfycbzgYr-Jeow7e62lDSzKeR47YI6Y-rv9dRH51L6ZD05dwiWMHN4gtqAZB2KzsxDRwEDG/exec";
const URL_WEB_JADWAL = "https://ysfgit1.github.io/shift/";

const CACHE_KEY = "jdwl27_cache_v1";
const CACHE_DURATION = 5 * 60 * 1000; // 5 menit

const statusEl = document.getElementById("status");
const listEl = document.getElementById("jadwal-list");
const bulanSelect = document.getElementById("filter-bulan");
const baristaSelect = document.getElementById("filter-barista");
const footerEl = document.getElementById("footer-summary");
const shareBtn = document.getElementById("btn-share-jadwal");

const BARISTA_UTAMA = ["Yusuf", "Diki", "Ahmad"];

let semuaJadwal = [];
let sudahSetDefaultBulan = false;

const NAMA_BULAN = {
  "01": "Januari",
  "02": "Februari",
  "03": "Maret",
  "04": "April",
  "05": "Mei",
  "06": "Juni",
  "07": "Juli",
  "08": "Agustus",
  "09": "September",
  "10": "Oktober",
  "11": "November",
  "12": "Desember",
};


// ==========================================
// HELPER KEAMANAN HTML
// ==========================================
function escapeHTML(teks) {
  const map = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };

  return String(teks ?? "").replace(/[&<>"']/g, karakter => map[karakter]);
}


// ==========================================
// AMBIL DATA JSON DARI WEB APP APPS SCRIPT
// ==========================================
async function muatJadwal2027() {
  if (!WEB_APP_URL || WEB_APP_URL.includes("GANTI_DENGAN_URL")) {
    setStatus("Isi dulu URL Web App", true);
    return;
  }

  if (!listEl) return;

  // ------------------------------------------
  // PERIKSA CACHE SESSION STORAGE
  // ------------------------------------------
  try {
    const cached = sessionStorage.getItem(CACHE_KEY);

    if (cached) {
      const parsed = JSON.parse(cached);

      const masihValid =
        Array.isArray(parsed.data) &&
        parsed.data.length > 0 &&
        Number.isFinite(parsed.timestamp) &&
        Date.now() - parsed.timestamp < CACHE_DURATION;

      if (masihValid) {
        semuaJadwal = parsed.data;

        isiOpsiBulan(semuaJadwal);
        terapkanFilterDanRender();

        return;
      }
    }
  } catch (cacheErr) {
    console.warn("Cache sessionStorage tidak bisa dibaca:", cacheErr);
  }

  // ------------------------------------------
  // AMBIL DATA TERBARU DARI SERVER
  // ------------------------------------------
  setStatus("Mengambil data jadwal 2027...");
  listEl.innerHTML = "";

  try {
    const res = await fetch(WEB_APP_URL);

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = await res.json();

    const rows = Array.isArray(data)
      ? data
      : data?.data;

    if (!Array.isArray(rows) || !rows.length) {
      setStatus("Data JSON kosong atau tidak ditemukan.");
      return;
    }

    semuaJadwal = rows;

    // ----------------------------------------
    // SIMPAN CACHE SELAMA 5 MENIT
    // ----------------------------------------
    try {
      sessionStorage.setItem(
        CACHE_KEY,
        JSON.stringify({
          data: rows,
          timestamp: Date.now(),
        })
      );
    } catch (saveErr) {
      console.warn("Gagal menyimpan cache:", saveErr);
    }

    isiOpsiBulan(semuaJadwal);
    terapkanFilterDanRender();

  } catch (err) {
    console.error("Gagal mengambil JSON:", err);
    setStatus(`Gagal memuat data: ${err.message}`, true);
  }
}


// ==========================================
// FORMAT TANGGAL DAN HARI
// ==========================================
function ambilKodeBulan(tanggalStr) {
  const match = String(tanggalStr || "").match(/^(\d{4}-\d{2})/);

  return match ? match[1] : "";
}


function formatLabelBulan(kodeYYYYMM) {
  const [tahun, bulan] = kodeYYYYMM.split("-");
  const nama = NAMA_BULAN[bulan] || bulan;

  return `${nama} ${tahun}`;
}


function formatTanggalDenganHari(tanggalStr) {
  const str = String(tanggalStr || "").trim();

  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (!match) return str || "-";

  const dateObj = new Date(
    Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      12, 0, 0
    )
  );

  if (Number.isNaN(dateObj.getTime())) return str;

  const namaHari = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    timeZone: "Asia/Jakarta",
  }).format(dateObj);

  return `${namaHari}, ${str}`;
}


function adalahAkhirPekan(tanggalStr) {
  const match = String(tanggalStr || "")
    .trim()
    .match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (!match) return false;

  const dateObj = new Date(
    Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      12, 0, 0
    )
  );

  if (Number.isNaN(dateObj.getTime())) return false;

  const hari = dateObj.getUTCDay();

  return hari === 0 || hari === 6;
}


// ==========================================
// DROPDOWN FILTER BULAN
// ==========================================
function isiOpsiBulan(rows) {
  if (!bulanSelect) return;

  const kodeUnik = [
    ...new Set(
      rows
        .map(item => ambilKodeBulan(item.tanggal ?? item.Tanggal ?? ""))
        .filter(Boolean)
    ),
  ].sort();

  const nilaiSekarang = bulanSelect.value;

  bulanSelect.innerHTML = `
    <option value="all">Semua Bulan</option>
  `;

  kodeUnik.forEach(kode => {
    const opt = document.createElement("option");

    opt.value = kode;
    opt.textContent = formatLabelBulan(kode);

    bulanSelect.appendChild(opt);
  });

  // Tentukan bulan default saat pertama kali dimuat
  if (!sudahSetDefaultBulan) {
    sudahSetDefaultBulan = true;

    if (kodeUnik.includes("2027-01")) {
      bulanSelect.value = "2027-01";
    } else if (kodeUnik.length) {
      bulanSelect.value = kodeUnik[0];
    } else {
      bulanSelect.value = "all";
    }

  } else if (
    kodeUnik.includes(nilaiSekarang) ||
    nilaiSekarang === "all"
  ) {
    bulanSelect.value = nilaiSekarang;

  } else {
    bulanSelect.value = "all";
  }
}


// ==========================================
// PENCOCOKAN NAMA BARISTA & TARGET KOMBO
// ==========================================
function cocokNamaBarista(teksShift, baristaDipilih) {
  if (!baristaDipilih || baristaDipilih === "all") {
    return false;
  }

  return String(teksShift || "")
    .toLowerCase()
    .includes(baristaDipilih.trim().toLowerCase());
}


function adalahTanggalTargetKombo(item) {
  const pagi = String(item.pagi ?? item.Pagi ?? "").trim().toLowerCase();
  const siang = String(item.siang ?? item.Siang ?? "").trim().toLowerCase();
  const libur = String(item.libur ?? item.Libur ?? "").trim().toLowerCase();

  return (
    pagi.includes("yusuf") &&
    siang.includes("ahmad") &&
    libur.includes("diki")
  );
}


// ==========================================
// SHARE JADWAL HARIAN (WEB SHARE + CLIPBOARD)
// ==========================================
function susunTeksShareHarian(item) {
  const tanggal = item.tanggal ?? item.Tanggal ?? "-";
  const pagi = item.pagi ?? item.Pagi ?? "-";
  const siang = item.siang ?? item.Siang ?? "-";
  const libur = item.libur ?? item.Libur ?? "-";
  const judulHari = formatTanggalDenganHari(tanggal);

  return [
    `*Jadwal Barista Kopi Menara*`,
    `📅 *${judulHari}*`,
    "",
    `☀️ *Pagi:* ${pagi}`,
    `🌤️ *Siang:* ${siang}`,
    `🌿 *Libur:* ${libur}`,
    "",
    `🔗 Sumber web: ${URL_WEB_JADWAL}`,
  ].join("\n");
}


async function kirimShareTeks(teksShare) {
  const isiPesanLengkap = teksShare.includes(URL_WEB_JADWAL)
    ? teksShare
    : `${teksShare}\n\n🔗 Sumber web: ${URL_WEB_JADWAL}`;

  if (navigator.share) {
    try {
      await navigator.share({
        title: "Jadwal Barista 2027 — Kopi Menara",
        text: isiPesanLengkap,
      });
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
  }

  try {
    await navigator.clipboard.writeText(isiPesanLengkap);
    setStatus("Jadwal harian & link web disalin ke clipboard. Siap ditempel.");
  } catch {
    setStatus("Gagal membuka menu share; salin manual dari halaman.", true);
  }
}



function dapatkanJadwalTersaringAktif() {
  const bulanDipilih = bulanSelect ? bulanSelect.value : "all";
  const baristaDipilih = baristaSelect ? baristaSelect.value : "all";

  return semuaJadwal.filter(item => {
    const tanggal = item.tanggal ?? item.Tanggal ?? "";
    const cocokBulan =
      bulanDipilih === "all" || ambilKodeBulan(tanggal) === bulanDipilih;

    if (!cocokBulan) return false;
    if (!baristaDipilih || baristaDipilih === "all") return true;

    const pagi = item.pagi ?? item.Pagi ?? "";
    const siang = item.siang ?? item.Siang ?? "";
    const libur = item.libur ?? item.Libur ?? "";

    return (
      cocokNamaBarista(pagi, baristaDipilih) ||
      cocokNamaBarista(siang, baristaDipilih) ||
      cocokNamaBarista(libur, baristaDipilih)
    );
  });
}


// ==========================================
// FILTER JADWAL, STATUS & FOOTER
// ==========================================
function terapkanFilterDanRender() {
  const bulanDipilih = bulanSelect
    ? bulanSelect.value
    : "all";

  const baristaDipilih = baristaSelect
    ? baristaSelect.value
    : "all";

  const tersaring = semuaJadwal.filter(item => {
    const tanggal = item.tanggal ?? item.Tanggal ?? "";

    return (
      bulanDipilih === "all" ||
      ambilKodeBulan(tanggal) === bulanDipilih
    );
  });

  renderJadwal(tersaring, baristaDipilih);
  renderFooterSummary(tersaring, bulanDipilih);

  const labelBulan =
    bulanDipilih === "all"
      ? "semua bulan/setahun penuh"
      : formatLabelBulan(bulanDipilih);

  const infoBarista =
    baristaDipilih === "all"
      ? ""
      : ` • Highlight: ${baristaDipilih}`;

  setStatus(
    `Menampilkan ${tersaring.length} hari (${labelBulan})${infoBarista}.`
  );
}


// ==========================================
// RENDER KARTU JADWAL
// ==========================================
function renderJadwal(rows, baristaDipilih = "all") {
  if (!listEl) return;

  if (!rows.length) {
    listEl.innerHTML = `
      <p class="status">
        Tidak ada jadwal untuk filter yang dipilih.
      </p>
    `;

    return;
  }

  listEl.innerHTML = rows.map(item => {
    const tanggal = item.tanggal ?? item.Tanggal ?? "-";
    const pagi = item.pagi ?? item.Pagi ?? "-";
    const siang = item.siang ?? item.Siang ?? "-";
    const libur = item.libur ?? item.Libur ?? "-";

    // Pencocokan menggunakan data asli
    const hlPagi = cocokNamaBarista(pagi, baristaDipilih);
    const hlSiang = cocokNamaBarista(siang, baristaDipilih);
    const hlLibur = cocokNamaBarista(libur, baristaDipilih);

    const adaCocok = hlPagi || hlSiang || hlLibur;
    const akhirPekan = adalahAkhirPekan(tanggal);

    // Amankan teks sebelum dimasukkan ke HTML
    const tanggalAman = escapeHTML(
      formatTanggalDenganHari(tanggal)
    );

    const pagiAman = escapeHTML(pagi);
    const siangAman = escapeHTML(siang);
    const liburAman = escapeHTML(libur);

    return `
      <article class="card ${akhirPekan ? "is-weekend" : ""} ${adaCocok ? "is-matched" : ""}">

        <div class="tgl">${tanggalAman}</div>

        <div class="shift-row ${hlPagi ? "highlight" : ""}">
          <span class="shift-badge badge-pagi">Pagi</span>
          <span class="shift-nama">${pagiAman}</span>
        </div>

        <div class="shift-row ${hlSiang ? "highlight" : ""}">
          <span class="shift-badge badge-siang">Siang</span>
          <span class="shift-nama">${siangAman}</span>
        </div>

        <div class="shift-row ${hlLibur ? "highlight" : ""}">
          <span class="shift-badge badge-libur">Libur</span>
          <span class="shift-nama">${liburAman}</span>
        </div>

        <button
          type="button"
          class="btn-share-card"
          data-tanggal="${escapeHTML(tanggal)}"
          data-pagi="${escapeHTML(pagi)}"
          data-siang="${escapeHTML(siang)}"
          data-libur="${escapeHTML(libur)}"
        >
          Bagikan Hari Ini
        </button>

      </article>
    `;
  }).join("");
}


// ==========================================
// FOOTER CARD 2 BLOK (REKAP & KALENDER)
// ==========================================
function hitungRekapBarista(rows) {
  const peta = new Map();

  BARISTA_UTAMA.forEach(nama => {
    peta.set(nama, { nama, pagi: 0, siang: 0, libur: 0 });
  });

  const tambahHitungan = (namaRaw, jenis) => {
    const bersih = String(namaRaw || "").trim();
    if (!bersih || bersih === "-") return;

    const namaBaku =
      BARISTA_UTAMA.find(b => b.toLowerCase() === bersih.toLowerCase()) || bersih;

    if (!peta.has(namaBaku)) {
      peta.set(namaBaku, { nama: namaBaku, pagi: 0, siang: 0, libur: 0 });
    }

    peta.get(namaBaku)[jenis] += 1;
  };

  rows.forEach(item => {
    tambahHitungan(item.pagi ?? item.Pagi ?? "", "pagi");
    tambahHitungan(item.siang ?? item.Siang ?? "", "siang");
    tambahHitungan(item.libur ?? item.Libur ?? "", "libur");
  });

  return [...peta.values()];
}


function renderKalenderBulanan(rows, bulanDipilih) {
  if (bulanDipilih === "all") {
    const tanggalTargetSemua = rows
      .filter(adalahTanggalTargetKombo)
      .map(item => String(item.tanggal ?? item.Tanggal ?? "").trim())
      .filter(Boolean);

    return `
      <div class="target-list">
        Pilih salah satu bulan pada dropdown <strong>Pilih Bulan</strong> untuk melihat grid kalender bulanan.
        ${
          tanggalTargetSemua.length
            ? `<br/><strong>Tanggal target (Yusuf Pagi • Ahmad Siang • Diki Libur):</strong> ${escapeHTML(tanggalTargetSemua.join(", "))}`
            : `<br/>Belum ada tanggal dengan kombinasi target tersebut pada data yang dimuat.`
        }
      </div>
    `;
  }

  const [thnStr, blnStr] = bulanDipilih.split("-");
  const tahun = Number(thnStr);
  const bulanIndex = Number(blnStr) - 1;

  if (!tahun || Number.isNaN(bulanIndex)) {
    return `<p class="status">Format bulan tidak valid.</p>`;
  }

  const petaPerTanggal = new Map();
  rows.forEach(item => {
    const tglStr = String(item.tanggal ?? item.Tanggal ?? "").trim();
    if (tglStr) {
      petaPerTanggal.set(tglStr, item);
    }
  });

  const jumlahHari = new Date(Date.UTC(tahun, bulanIndex + 1, 0)).getUTCDate();
  const hariPertamaMinggu = new Date(Date.UTC(tahun, bulanIndex, 1)).getUTCDay();
  const offsetSenin = (hariPertamaMinggu + 6) % 7;

  const namaHariSingkat = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
  const selKosong = Array.from({ length: offsetSenin }, () => `<div class="cal-empty"></div>`).join("");

  const tanggalTargetBulanIni = [];
  const selTanggal = Array.from({ length: jumlahHari }, (_, idx) => {
    const tglAngka = idx + 1;
    const tglPadded = String(tglAngka).padStart(2, "0");
    const ymd = `${thnStr}-${blnStr}-${tglPadded}`;
    const item = petaPerTanggal.get(ymd);
    const isTarget = item ? adalahTanggalTargetKombo(item) : false;

    if (isTarget) {
      tanggalTargetBulanIni.push(ymd);
    }

    const labelJudul = isTarget
      ? `${ymd} - Target: Yusuf Pagi, Ahmad Siang, Diki Libur`
      : ymd;

    return `
      <div class="cal-day ${isTarget ? "is-target" : ""}" title="${escapeHTML(labelJudul)}">
        <span class="cal-num">${tglAngka}</span>
        <span class="cal-tag">${isTarget ? "Target" : (item ? "Shift" : "-")}</span>
      </div>
    `;
  }).join("");

  return `
    <div class="cal-legend">
      <span class="cal-legend-dot"></span>
      <span>Highlight: <strong>Pagi = Yusuf</strong>, <strong>Siang = Ahmad</strong>, <strong>Libur = Diki</strong></span>
    </div>
    <div class="cal-grid">
      ${namaHariSingkat.map(h => `<div class="cal-dow">${escapeHTML(h)}</div>`).join("")}
      ${selKosong}
      ${selTanggal}
    </div>
    <div class="target-list">
      <strong>Tanggal Target (${escapeHTML(formatLabelBulan(bulanDipilih))}):</strong>
      ${
        tanggalTargetBulanIni.length
          ? escapeHTML(tanggalTargetBulanIni.join(", "))
          : "Tidak ada pada bulan ini."
      }
    </div>
  `;
}


function renderFooterSummary(rows, bulanDipilih) {
  if (!footerEl) return;

  const rekap = hitungRekapBarista(rows);
  const labelPeriode =
    bulanDipilih === "all"
      ? "Semua Bulan"
      : formatLabelBulan(bulanDipilih);

  const htmlRekap = rekap.map(r => `
    <div class="rekap-item">
      <span class="rekap-nama">${escapeHTML(r.nama)}</span>
      <div class="rekap-badges">
        <span class="rekap-pill pagi">Pagi: ${r.pagi}</span>
        <span class="rekap-pill siang">Siang: ${r.siang}</span>
        <span class="rekap-pill libur">Libur: ${r.libur}</span>
      </div>
    </div>
  `).join("");

  footerEl.innerHTML = `
    <div class="footer-block">
      <div class="footer-block-header">
        <h2 class="footer-block-title">Rekap Shift & Libur</h2>
        <span class="footer-block-meta">${escapeHTML(labelPeriode)}</span>
      </div>
      <div class="rekap-list">
        ${htmlRekap}
      </div>
    </div>

    <div class="footer-block">
      <div class="footer-block-header">
        <h2 class="footer-block-title">Kalender Bulanan</h2>
        <span class="footer-block-meta">${escapeHTML(labelPeriode)}</span>
      </div>
      ${renderKalenderBulanan(rows, bulanDipilih)}
    </div>
  `;
}


// ==========================================
// HELPER STATUS
// ==========================================
function setStatus(pesan, isError = false) {
  if (!statusEl) return;

  statusEl.textContent = pesan;
  statusEl.classList.toggle("is-error", isError);
  statusEl.style.color = isError ? "#fecaca" : "";
}


// ==========================================
// EVENT LISTENER FILTER & SHARE
// ==========================================
if (bulanSelect) {
  bulanSelect.addEventListener(
    "change",
    terapkanFilterDanRender
  );
}

if (baristaSelect) {
  baristaSelect.addEventListener(
    "change",
    terapkanFilterDanRender
  );
}

if (listEl) {
  listEl.addEventListener("click", async event => {
    const tombolCard = event.target.closest(".btn-share-card");
    if (!tombolCard) return;

    const itemHarian = {
      tanggal: tombolCard.dataset.tanggal || "-",
      pagi: tombolCard.dataset.pagi || "-",
      siang: tombolCard.dataset.siang || "-",
      libur: tombolCard.dataset.libur || "-",
    };

    await kirimShareTeks(susunTeksShareHarian(itemHarian));
  });
}

if (shareBtn) {
  shareBtn.addEventListener("click", async () => {
    const tersaring = dapatkanJadwalTersaringAktif();
    if (!tersaring.length) {
      setStatus("Tidak ada jadwal harian untuk dibagikan.", true);
      return;
    }

    await kirimShareTeks(susunTeksShareHarian(tersaring[0]));
  });
}


// ==========================================
// JALANKAN APLIKASI
// ==========================================
muatJadwal2027();
