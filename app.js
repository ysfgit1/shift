// ==========================================
// KONFIGURASI ENDPOINT & ELEMEN HALAMAN
// ==========================================
const WEB_APP_URL = "https://script.google.com/macros/s/AKfycbzgYr-Jeow7e62lDSzKeR47YI6Y-rv9dRH51L6ZD05dwiWMHN4gtqAZB2KzsxDRwEDG/exec";
const URL_WEB_JADWAL = "https://ysfgit1.github.io/shift/";

const CACHE_KEY = "jdwl27_cache_v3";
const CACHE_DURATION = 5 * 60 * 1000; // 5 menit

const statusEl = document.getElementById("status");
const listEl = document.getElementById("jadwal-list");
const printBodyEl = document.getElementById("print-table-body");
const bulanSelect = document.getElementById("filter-bulan");
const baristaSelect = document.getElementById("filter-barista");
const footerEl = document.getElementById("footer-summary");
const shareBtn = document.getElementById("btn-share-jadwal");

const BARISTA_UTAMA = ["Yusuf", "Diki", "Ahmad"];
const WARNA_BARISTA = {
  Yusuf: "#b45309", // Caramel
  Diki: "#4a2c18",  // Espresso
  Ahmad: "#166534", // Hijau daun
};

let semuaJadwal = [];
let sudahSetDefaultBulan = false;

// Tanggal hari ini (WIB) dalam format YYYY-MM-DD
const hariIni = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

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
        renderBarChartShift(semuaJadwal);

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
    renderBarChartShift(semuaJadwal);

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


function pisahkanHariDanTanggal(tanggalStr) {
  const str = String(tanggalStr || "").trim();
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (!match) return { hari: "-", tanggal: str || "-" };

  const dateObj = new Date(
    Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      12, 0, 0
    )
  );

  if (Number.isNaN(dateObj.getTime())) return { hari: "-", tanggal: str };

  const namaHari = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    timeZone: "Asia/Jakarta",
  }).format(dateObj);

  return { hari: namaHari, tanggal: str };
}


function formatTanggalDenganHari(tanggalStr) {
  const { hari, tanggal } = pisahkanHariDanTanggal(tanggalStr);
  if (hari === "-") return tanggal;

  return `${hari}, ${tanggal}`;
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

    if (kodeUnik.includes(hariIni().slice(0, 7))) {
      bulanSelect.value = hariIni().slice(0, 7);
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
  const catatan = String(item.catatan ?? item.Catatan ?? "").trim();
  const judulHari = formatTanggalDenganHari(tanggal);

  const baris = [
    `*Jadwal Barista Kopi Menara*`,
    `📅 *${judulHari}*`,
    "",
    `☀️ *Pagi:* ${pagi}`,
    `🌤️ *Siang:* ${siang}`,
    `🌿 *Libur:* ${libur}`,
  ];

  if (catatan) {
    baris.push(`📝 *Catatan:* ${catatan}`);
  }

  baris.push("", `🔗 Sumber web: ${URL_WEB_JADWAL}`);
  return baris.join("\n");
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
// FILTER JADWAL, STATUS, PRINT, FOOTER & DONAT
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
  renderTabelCetak(tersaring);
  renderFooterSummary(tersaring, bulanDipilih);
  renderDonutChartShift(tersaring, bulanDipilih);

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
// RENDER TABEL CETAK ALA SPREADSHEET
// ==========================================
function renderTabelCetak(rows) {
  if (!printBodyEl) return;

  if (!rows.length) {
    printBodyEl.innerHTML = `
      <tr>
        <td colspan="6">Tidak ada jadwal untuk periode yang dipilih.</td>
      </tr>
    `;
    return;
  }

  printBodyEl.innerHTML = rows.map(item => {
    const tanggalRaw = item.tanggal ?? item.Tanggal ?? "-";
    const { hari, tanggal } = pisahkanHariDanTanggal(tanggalRaw);
    const hariTampil = String(item.hari ?? item.Hari ?? "").trim() || hari;

    const pagi = item.pagi ?? item.Pagi ?? "-";
    const siang = item.siang ?? item.Siang ?? "-";
    const libur = item.libur ?? item.Libur ?? "-";
    const catatan = String(item.catatan ?? item.Catatan ?? "").trim();

    const akhirPekan =
      hariTampil.toLowerCase() === "sabtu" ||
      hariTampil.toLowerCase() === "minggu" ||
      adalahAkhirPekan(tanggalRaw);

    return `
      <tr class="${akhirPekan ? "is-weekend" : ""}">
        <td>${escapeHTML(tanggal)}</td>
        <td>${escapeHTML(hariTampil)}</td>
        <td>${escapeHTML(pagi)}</td>
        <td>${escapeHTML(siang)}</td>
        <td>${escapeHTML(libur)}</td>
        <td>${escapeHTML(catatan || "-")}</td>
      </tr>
    `;
  }).join("");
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
    const catatan = String(item.catatan ?? item.Catatan ?? "").trim();

    const hlPagi = cocokNamaBarista(pagi, baristaDipilih);
    const hlSiang = cocokNamaBarista(siang, baristaDipilih);
    const hlLibur = cocokNamaBarista(libur, baristaDipilih);

    const adaCocok = hlPagi || hlSiang || hlLibur;
    const akhirPekan = adalahAkhirPekan(tanggal);

    const tanggalAman = escapeHTML(formatTanggalDenganHari(tanggal));
    const pagiAman = escapeHTML(pagi);
    const siangAman = escapeHTML(siang);
    const liburAman = escapeHTML(libur);
    const catatanHtml = catatan
      ? `<div class="shift-catatan">📝 ${escapeHTML(catatan)}</div>`
      : "";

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

        ${catatanHtml}

        <button
          type="button"
          class="btn-share-card"
          data-tanggal="${escapeHTML(tanggal)}"
          data-pagi="${escapeHTML(pagi)}"
          data-siang="${escapeHTML(siang)}"
          data-libur="${escapeHTML(libur)}"
          data-catatan="${escapeHTML(catatan)}"
        >
          Bagikan Tanggal Ini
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
  const tukarJumat = [];
  const selTanggal = Array.from({ length: jumlahHari }, (_, idx) => {
    const tglAngka = idx + 1;
    const tglPadded = String(tglAngka).padStart(2, "0");
    const ymd = `${thnStr}-${blnStr}-${tglPadded}`;
    const item = petaPerTanggal.get(ymd);
    const isTarget = item ? adalahTanggalTargetKombo(item) : false;

    const nama = (kunci, Kunci) => String(item?.[kunci] ?? item?.[Kunci] ?? "").trim();
    const pagi = nama("pagi", "Pagi");
    const siang = nama("siang", "Siang");
    const libur = nama("libur", "Libur");
    // Pola tukar: hanya hari Jumat
    const isTukar =
      new Date(Date.UTC(tahun, bulanIndex, tglAngka)).getUTCDay() === 5 &&
      pagi === "Diki" && siang === "Yusuf" && libur === "Ahmad";
    if (isTukar) tukarJumat.push(ymd);

    if (isTarget) {
      tanggalTargetBulanIni.push(ymd);
    }

    const labelJudul = isTarget
      ? `${ymd} - Target: Yusuf Pagi, Ahmad Siang, Diki Libur`
      : `${ymd} - Pagi ${pagi}, Siang ${siang}, Libur ${libur}`;

    return `
      <div class="cal-day ${isTarget ? "is-target" : ""} ${isTukar ? "is-tukar" : ""}" title="${escapeHTML(labelJudul)}">
        <span class="cal-num">${tglAngka}</span>
        <span class="cal-tag">${item ? `${escapeHTML(pagi)}<br>${escapeHTML(siang)}` : "-"}</span>
      </div>
    `;
  }).join("");

  return `
    <div class="cal-legend">
      <span class="cal-legend-dot"></span>
      <span><strong>Pola utama</strong>: Pagi Yusuf, Siang Ahmad, Libur Diki</span>
    </div>
    <div class="cal-legend">
      <span class="cal-legend-dot tukar"></span>
      <span><strong>Tukar Jumat</strong>: Pagi Diki, Siang Yusuf, Libur Ahmad</span>
    </div>
    <div class="cal-legend">Di tiap tanggal: nama atas Pagi, nama bawah Siang.</div>
    <div class="cal-grid">
      ${namaHariSingkat.map(h => `<div class="cal-dow">${escapeHTML(h)}</div>`).join("")}
      ${selKosong}
      ${selTanggal}
    </div>
    <div class="target-list">
      <strong>Pola utama (${escapeHTML(formatLabelBulan(bulanDipilih))})</strong>
      ${
        tanggalTargetBulanIni.length
          ? "pada tanggal: " + tanggalTargetBulanIni.map(t => t.slice(8)).join(" • ")
          : "Tidak ada pada bulan ini."
      }
      <br><strong>Tukar Jumat</strong>
      ${tukarJumat.length ? "pada tanggal: " + tukarJumat.map(t => t.slice(8)).join(" • ") : "Tidak ada pada bulan ini."}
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

    <div class="footer-block no-print">
      <div class="footer-block-header">
        <h2 class="footer-block-title">Kalender Bulanan</h2>
        <span class="footer-block-meta">${escapeHTML(labelPeriode)}</span>
      </div>
      ${renderKalenderBulanan(rows, bulanDipilih)}
    </div>
  `;
}

// ==========================================
// DIAGRAM BATANG (DUAL-TONE STACKED) - PER BULAN
// ==========================================
function renderBarChartShift(dataJadwal) {
  const svg = document.getElementById("shift-bar-chart");
  const legendEl = document.getElementById("bar-chart-legend");
  if (!svg || !Array.isArray(dataJadwal) || !dataJadwal.length) return;

  const rekapBulan = {};
  dataJadwal.forEach(row => {
    const tgl = String(row.tanggal ?? row.Tanggal ?? "").trim();
    const match = tgl.match(/^(\d{4})-(\d{2})-/);
    if (!match) return;

    const keyBulan = `${match[1]}-${match[2]}`;
    if (!rekapBulan[keyBulan]) {
      rekapBulan[keyBulan] = {};
      BARISTA_UTAMA.forEach(nama => {
        rekapBulan[keyBulan][nama] = { pagi: 0, siang: 0 };
      });
    }

    const pagi = String(row.pagi ?? row.Pagi ?? "").trim().toLowerCase();
    const siang = String(row.siang ?? row.Siang ?? "").trim().toLowerCase();

    BARISTA_UTAMA.forEach(nama => {
      const target = nama.toLowerCase();
      if (pagi.includes(target)) rekapBulan[keyBulan][nama].pagi += 1;
      if (siang.includes(target)) rekapBulan[keyBulan][nama].siang += 1;
    });
  });

  const listBulan = Object.keys(rekapBulan).sort();
  if (!listBulan.length) return;

  const namaBulanPendek = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const width = 720;
  const height = 260;
  const pad = { top: 20, right: 16, bottom: 34, left: 36 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  let maxVal = 0;
  listBulan.forEach(b => {
    BARISTA_UTAMA.forEach(nama => {
      const { pagi, siang } = rekapBulan[b][nama];
      const total = pagi + siang;
      if (total > maxVal) maxVal = total;
    });
  });
  maxVal = Math.max(Math.ceil((maxVal + 2) / 5) * 5, 10);

  const getY = val => pad.top + plotH - (val / maxVal) * plotH;

  // Definisi pattern dual-tone untuk shift Siang (arsir diagonal halus)
  const defs = BARISTA_UTAMA.map((nama, idx) => {
    const warna = WARNA_BARISTA[nama] || "#4a2c18";
    return `
      <pattern id="siang-pattern-${idx}" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
        <rect width="6" height="6" fill="${warna}" fill-opacity="0.45"/>
        <line x1="0" y1="0" x2="0" y2="6" stroke="#ffffff" stroke-opacity="0.65" stroke-width="2"/>
      </pattern>
    `;
  }).join("");

  let html = `<defs>${defs}</defs>`;

  // Grid horizontal & label Y
  const steps = 4;
  for (let i = 0; i <= steps; i++) {
    const val = Math.round((maxVal / steps) * i);
    const y = getY(val);
    html += `<line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="#e6dfd7" stroke-dasharray="3,3" stroke-width="1"/>`;
    html += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#6b5e55">${val}</text>`;
  }

  // Dual-tone stacked bars per barista
  const groupSlot = plotW / listBulan.length;
  const groupWidth = Math.min(groupSlot * 0.76, 52);
  const barGap = 2;
  const barWidth = (groupWidth - barGap * (BARISTA_UTAMA.length - 1)) / BARISTA_UTAMA.length;

  listBulan.forEach((b, bIdx) => {
    const groupStart = pad.left + bIdx * groupSlot + (groupSlot - groupWidth) / 2;
    const mm = parseInt(b.split("-")[1], 10) - 1;
    const labelBulan = namaBulanPendek[mm] || b;

    BARISTA_UTAMA.forEach((nama, nIdx) => {
      const { pagi, siang } = rekapBulan[b][nama];
      const total = pagi + siang;
      const x = groupStart + nIdx * (barWidth + barGap);
      const warna = WARNA_BARISTA[nama] || "#4a2c18";

      const pagiH = (pagi / maxVal) * plotH;
      const siangH = (siang / maxVal) * plotH;
      const yPagi = pad.top + plotH - pagiH;
      const ySiang = yPagi - siangH;

      if (pagi > 0) {
        html += `
          <rect
            x="${x.toFixed(1)}"
            y="${yPagi.toFixed(1)}"
            width="${barWidth.toFixed(1)}"
            height="${Math.max(pagiH, 0).toFixed(1)}"
            rx="${siang > 0 ? 0 : 3}"
            fill="${warna}"
          >
            <title>${escapeHTML(nama)} (${escapeHTML(labelBulan)}) - Pagi: ${pagi} | Siang: ${siang} | Total: ${total}</title>
          </rect>
        `;
      }

      if (siang > 0) {
        html += `
          <rect
            x="${x.toFixed(1)}"
            y="${ySiang.toFixed(1)}"
            width="${barWidth.toFixed(1)}"
            height="${Math.max(siangH, 0).toFixed(1)}"
            rx="${pagi > 0 ? 0 : 3}"
            fill="url(#siang-pattern-${nIdx})"
            stroke="${warna}"
            stroke-width="0.8"
          >
            <title>${escapeHTML(nama)} (${escapeHTML(labelBulan)}) - Pagi: ${pagi} | Siang: ${siang} | Total: ${total}</title>
          </rect>
        `;
      }
    });

    html += `<text x="${(pad.left + bIdx * groupSlot + groupSlot / 2).toFixed(1)}" y="${height - 11}" text-anchor="middle" font-size="11" fill="#6b5e55">${escapeHTML(labelBulan)}</text>`;
  });

  svg.innerHTML = html;

  if (legendEl) {
    const baristaLegend = BARISTA_UTAMA
      .map(nama => {
        const warna = WARNA_BARISTA[nama] || "#4a2c18";
        return `<span class="legend-item"><span class="legend-dot" style="background:${warna}"></span>${escapeHTML(nama)}</span>`;
      })
      .join("");

    const toneLegend = `
      <span class="legend-item"><span class="legend-dot" style="background:#5c4033"></span>Pagi (solid)</span>
      <span class="legend-item"><span class="legend-dot" style="background:repeating-linear-gradient(45deg,rgba(92,64,51,0.45),rgba(92,64,51,0.45) 2px,#fff 2px,#fff 4px);border:1px solid #5c4033"></span>Siang (arsir)</span>
    `;

    legendEl.innerHTML = baristaLegend + toneLegend;
  }
}


// ==========================================
// DIAGRAM DONAT - PROPORSI SHIFT PERIODE AKTIF
// ==========================================
function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function buatArcDonatPath(cx, cy, rOuter, rInner, startDeg, endDeg) {
  const startOuter = polarToCartesian(cx, cy, rOuter, endDeg);
  const endOuter = polarToCartesian(cx, cy, rOuter, startDeg);
  const startInner = polarToCartesian(cx, cy, rInner, startDeg);
  const endInner = polarToCartesian(cx, cy, rInner, endDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;

  return [
    `M ${startOuter.x.toFixed(2)} ${startOuter.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 0 ${endOuter.x.toFixed(2)} ${endOuter.y.toFixed(2)}`,
    `L ${startInner.x.toFixed(2)} ${startInner.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 1 ${endInner.x.toFixed(2)} ${endInner.y.toFixed(2)}`,
    "Z",
  ].join(" ");
}

function renderDonutChartShift(rows, bulanDipilih) {
  const svg = document.getElementById("shift-donut-chart");
  const legendEl = document.getElementById("donut-chart-legend");
  const statsEl = document.getElementById("donut-stats");
  const labelEl = document.getElementById("donut-periode-label");
  if (!svg) return;

  const rekap = hitungRekapBarista(rows);
  const totals = BARISTA_UTAMA.map(nama => {
    const found = rekap.find(r => r.nama === nama);
    const totalShift = found ? found.pagi + found.siang : 0;
    return { nama, total: totalShift, warna: WARNA_BARISTA[nama] || "#4a2c18" };
  });

  const grandTotal = totals.reduce((acc, item) => acc + item.total, 0);

  if (labelEl) {
    labelEl.textContent =
      bulanDipilih === "all"
        ? "Total semua bulan (Pagi + Siang)"
        : `Periode ${formatLabelBulan(bulanDipilih)}`;
  }

  if (!grandTotal) {
    svg.innerHTML = `<circle cx="110" cy="110" r="68" fill="none" stroke="#e6dfd7" stroke-width="26"/>`;
    if (statsEl) statsEl.innerHTML = `<p class="status">Belum ada data shift.</p>`;
    return;
  }

  const cx = 110;
  const cy = 110;
  const rOuter = 90;
  const rInner = 56;
  let sudutMulai = 0;
  let pathsHtml = "";

  totals.forEach(item => {
    const porsi = (item.total / grandTotal) * 360;
    const sudutAkhir = sudutMulai + porsi;
    const gap = porsi > 6 ? 1.5 : 0;

    if (item.total > 0) {
      if (porsi >= 359.9) {
        pathsHtml += `<circle cx="${cx}" cy="${cy}" r="${(rOuter + rInner) / 2}" fill="none" stroke="${item.warna}" stroke-width="${rOuter - rInner}"><title>${escapeHTML(item.nama)}: ${item.total} shift</title></circle>`;
      } else {
        const d = buatArcDonatPath(cx, cy, rOuter, rInner, sudutMulai + gap / 2, sudutAkhir - gap / 2);
        pathsHtml += `<path d="${d}" fill="${item.warna}"><title>${escapeHTML(item.nama)}: ${item.total} shift</title></path>`;
      }
    }

    sudutMulai = sudutAkhir;
  });

  pathsHtml += `
    <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="22" font-weight="800" fill="#2c180c">${grandTotal}</text>
    <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="11" font-weight="700" fill="#6b5e55">Total Shift</text>
  `;

  svg.innerHTML = pathsHtml;

  if (legendEl) {
    legendEl.innerHTML = totals
      .map(
        item =>
          `<span class="legend-item"><span class="legend-dot" style="background:${item.warna}"></span>${escapeHTML(item.nama)}</span>`
      )
      .join("");
  }

  if (statsEl) {
    statsEl.innerHTML = totals
      .map(item => {
        const persen = ((item.total / grandTotal) * 100).toFixed(1);
        return `
          <div class="donut-stat-row">
            <span class="donut-stat-name">
              <span class="legend-dot" style="background:${item.warna}"></span>
              ${escapeHTML(item.nama)}
            </span>
            <span class="donut-stat-val">${item.total} (${persen}%)</span>
          </div>
        `;
      })
      .join("");
  }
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
      catatan: tombolCard.dataset.catatan || "",
    };

    await kirimShareTeks(susunTeksShareHarian(itemHarian));
  });
}

if (shareBtn) {
  shareBtn.addEventListener("click", async () => {
    const item = semuaJadwal.find(i =>
      String(i.tanggal ?? i.Tanggal ?? "").startsWith(hariIni())
    );

    if (!item) {
      setStatus("Jadwal hari ini tidak ditemukan.", true);
      return;
    }

    await kirimShareTeks(susunTeksShareHarian(item));
  });
}


// ==========================================
// JALANKAN APLIKASI
// ==========================================
muatJadwal2027();

// ===== Tema Ramadan (aktif H-2 sampai sehari sebelum Idul Fitri) =====
// Tanggal perkiraan, sesuaikan setelah sidang isbat
const MUSIM = { ramadan: "2027-02-08", fitri: "2027-03-10" };

(function temaRamadan() {
  // Uji coba: tambahkan ?tema=ramadan&jam=19&hari=12 di alamat web
  const uji = new URLSearchParams(location.search);
  const hariKe = (tgl) =>
    Math.round((Date.parse(tgl) - Date.parse(MUSIM.ramadan)) / 86400000) + 1;
  const t = hariIni();
  const paksa = uji.get("tema") === "ramadan";
  const header = document.querySelector(".header");

  // H-2 = hari ke -1
  if (!header || !(paksa || (hariKe(t) >= -1 && t < MUSIM.fitri))) return;

  let hari = Number(uji.get("hari")) || hariKe(t);
  if (paksa && (hari < 1 || hari > 30)) hari = 1;

  const jam = uji.has("jam")
    ? Number(uji.get("jam"))
    : Number(new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Jakarta", hour: "2-digit", hourCycle: "h23"
      }).format(new Date()));

  const langit =
    jam >= 3 && jam < 6 ? "subuh" :
    jam >= 6 && jam < 15 ? "siang" :
    jam >= 15 && jam < 19 ? "senja" : "malam";

  document.documentElement.dataset.tema = "ramadan";
  document.documentElement.dataset.langit = langit;

  // Bentuk bulan sesuai hari: sabit, penuh di pertengahan, lalu sabit lagi
  const fase = (Math.min(Math.max(hari, 2), 30) - 1) / 29.5;
  const k = Math.cos(2 * Math.PI * fase);
  const bentuk = `M20 5A15 15 0 0 1 20 35A${15 * Math.abs(k)} 15 0 0 ${k > 0 ? 0 : 1} 20 5Z`;
  // Miring seperti referensi; sisi terang berbalik setelah pertengahan bulan
  const arah = fase < 0.5 ? "translate(40 0) scale(-1 1)" : "";
  const label = hari < 1 ? "Menyambut Ramadan" : `Ramadan hari ke-${hari}`;

  header.insertAdjacentHTML("beforeend", `
    <p class="label-ramadan">${label}</p>
    <svg class="hilal no-print" viewBox="0 0 40 40" aria-hidden="true">
      <g class="bulan" transform="rotate(-45 20 20)">
        <circle cx="20" cy="20" r="15" fill="#fff" opacity=".12"/>
        <path d="${bentuk}" fill="#ffe29a" transform="${arah}"/>
      </g>
      <circle class="matahari" cx="20" cy="20" r="15" fill="#ffc933"/>
    </svg>
    <svg class="menara no-print" viewBox="0 0 90 150" aria-hidden="true">
      <path fill="#0b1f1a" d="M25 150V48h40v102zM19 48h52v-9H19zM30 39q15-36 30 0z"/>
      <path stroke="#ffe29a" stroke-width="2" d="M45 12V1"/>
      <path class="jendela" d="M38 74V64a7 7 0 0 1 14 0v10zM38 104V94a7 7 0 0 1 14 0v10zM38 134v-10a7 7 0 0 1 14 0v10z"/>
    </svg>`);
})();
