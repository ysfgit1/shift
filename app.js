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
  renderKartuSaya();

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
    const perBulan = new Map();
    rows.forEach((item) => {
      const tgl = String(item.tanggal ?? item.Tanggal ?? "").slice(0, 10);
      if (!tgl) return;
      const kode = tgl.slice(0, 7);
      if (!perBulan.has(kode)) perBulan.set(kode, { utama: [], jumat: [] });

      const nama = (k, K) => String(item[k] ?? item[K] ?? "").trim();
      if (adalahTanggalTargetKombo(item)) perBulan.get(kode).utama.push(tgl.slice(8));
      if (
        new Date(tgl + "T00:00:00Z").getUTCDay() === 5 &&
        nama("pagi", "Pagi") === "Diki" &&
        nama("siang", "Siang") === "Yusuf" &&
        nama("libur", "Libur") === "Ahmad"
      ) perBulan.get(kode).jumat.push(tgl.slice(8));
    });

    const daftar = (arr) => (arr.length ? escapeHTML(arr.join(" • ")) : "tidak ada");
    const blok = [...perBulan.keys()].sort().map((kode) => `
      <div class="rekap-pola">
        <h4>${escapeHTML(formatLabelBulan(kode))}</h4>
        <p><span class="cal-legend-dot"></span><span><strong>Pola utama</strong> pada tanggal: ${daftar(perBulan.get(kode).utama)}</span></p>
        <p><span class="cal-legend-dot tukar"></span><span><strong>Tukar Jumat</strong> pada tanggal: ${daftar(perBulan.get(kode).jumat)}</span></p>
      </div>`).join("");

    return `
      <div class="target-list">
        <strong>Pola utama</strong>: Pagi Yusuf, Siang Ahmad, Libur Diki<br>
        <strong>Tukar Jumat</strong>: Pagi Diki, Siang Yusuf, Libur Ahmad
      </div>
      <div class="rekap-grid">${blok}</div>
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

// ===== Dropdown kustom (select asli tetap dipakai di belakang layar) =====
(function dropdownKeren() {
  const tutupSemua = (kecuali) => {
    document.querySelectorAll(".dd.buka").forEach((dd) => {
      if (dd === kecuali) return;
      dd.classList.remove("buka");
      dd.parentElement.classList.remove("terbuka");
      dd.querySelector(".dd-tombol").setAttribute("aria-expanded", "false");
    });
  };

  ["filter-bulan", "filter-barista"].forEach((id) => {
    const select = document.getElementById(id);
    if (!select) return;
    const bulan = id === "filter-bulan";

    const dd = document.createElement("div");
    dd.className = "dd " + (bulan ? "dd-bulan" : "dd-barista");
    dd.innerHTML = `<button type="button" class="dd-tombol" aria-expanded="false">
        <span class="dd-ikon" aria-hidden="true"></span>
        <span class="dd-teks"></span><span class="dd-panah"></span>
      </button><div class="dd-menu"></div>`;
    select.classList.add("dd-asli");
    select.tabIndex = -1;
    select.after(dd);

    const tombol = dd.querySelector(".dd-tombol");
    const menu = dd.querySelector(".dd-menu");
    const teks = dd.querySelector(".dd-teks");
    const segarkan = () => {
      teks.textContent = select.selectedOptions[0]?.textContent || "";
    };

    const isiMenu = () => {
      menu.textContent = "";
      [...select.options].forEach((opsi) => {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "dd-item";
        if (opsi.value === "all") item.classList.add("semua");
        if (opsi.value === select.value) item.classList.add("aktif");
        item.textContent = opsi.textContent;
        item.addEventListener("click", () => {
          select.value = opsi.value;
          select.dispatchEvent(new Event("change", { bubbles: true }));
          segarkan();
          tutupSemua();
          tombol.focus();
        });
        menu.appendChild(item);
      });
    };

    tombol.addEventListener("click", () => {
      tutupSemua(dd);
      isiMenu();
      const buka = dd.classList.toggle("buka");
      dd.parentElement.classList.toggle("terbuka", buka);
      tombol.setAttribute("aria-expanded", String(buka));
    });

    document.querySelector(`label[for="${id}"]`)?.addEventListener("click", (e) => {
      e.preventDefault();
      tombol.focus();
    });
    select.addEventListener("change", segarkan);
    new MutationObserver(segarkan).observe(select, { childList: true });
    segarkan();
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".dd")) tutupSemua();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") tutupSemua();
  });
})();

// ===== Hero Hari Ini & Besok =====
function renderKartuSaya() {
  const wadah = document.getElementById("kartu-hari");
  if (!wadah || !semuaJadwal.length) return;

  const baca = (item, k, K) => String(item?.[k] ?? item?.[K] ?? "").trim() || "-";
  const cari = (tgl) => semuaJadwal.find((i) => baca(i, "tanggal", "Tanggal").startsWith(tgl));
  const hari = hariIni();
  const besok = new Date(Date.parse(hari) + 86400000).toISOString().slice(0, 10);
  const label = (tgl) => new Intl.DateTimeFormat("id-ID", {
    weekday: "long", day: "numeric", month: "long", timeZone: "UTC"
  }).format(new Date(tgl));
  const [j, m] = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).format(new Date()).split(":").map(Number);
  const jam = j + m / 60;

  const ikon = {
    Pagi: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    Siang: '<path d="M7 18a5 5 0 0 1 10 0M2 18h20M12 7v3M5 11l2 2M19 11l-2 2M6 22h12"/>'
  };

  const hariItem = cari(hari);
  const shift = (nama, mulai, selesai) => {
    const orang = baca(hariItem, nama.toLowerCase(), nama);
    const aktif = jam >= mulai && jam < selesai;
    const status = aktif ? "Sedang bertugas" : jam < mulai ? "Segera" : "Selesai";
    const persen = Math.min(100, Math.max(0, ((jam - mulai) / (selesai - mulai)) * 100));
    return `
      <div class="hr-shift hr-${nama.toLowerCase()} ${aktif ? "aktif" : ""}">
        <div class="hr-atas">
          <svg viewBox="0 0 24 24" aria-hidden="true">${ikon[nama]}</svg>
          <span>${nama}</span><em>${status}</em>
        </div>
        <strong>${escapeHTML(orang)}</strong>
        <small>${String(mulai).padStart(2, "0")}.00 – ${selesai}.00</small>
        <div class="hr-bar"><i style="width:${persen}%"></i></div>
      </div>`;
  };

  const b = cari(besok);
  wadah.innerHTML = `
    <div class="hr">
      <div class="hr-judul">
        <div><span>Hari Ini</span><h3>${label(hari)}</h3></div>
        <svg class="hr-cangkir" viewBox="0 0 48 48" aria-hidden="true">
          <path class="uap" d="M16 16c-4-5 4-6 0-12M24 16c-4-5 4-6 0-12M32 16c-4-5 4-6 0-12"/>
          <path d="M8 22h30v8a12 12 0 0 1-12 12h-6A12 12 0 0 1 8 30zM38 25h2a5 5 0 0 1 0 10h-4"/>
        </svg>
      </div>
      ${hariItem
        ? `<div class="hr-duo">${shift("Pagi", 6, 14)}${shift("Siang", 14, 22)}</div>
           <div class="hr-libur">
             <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500zM15 3h5l-5 6h5"/></svg>
             <span>Libur hari ini<b>${escapeHTML(baca(hariItem, "libur", "Libur"))}</b></span>
             <em>Selamat istirahat</em>
           </div>`
        : "<p>Belum ada jadwal hari ini.</p>"}
      <div class="hr-besok">
        <span>Besok<small>${label(besok)}</small></span>
        ${b ? `<span>Pagi<b>${escapeHTML(baca(b, "pagi", "Pagi"))}</b></span>
        <span>Siang<b>${escapeHTML(baca(b, "siang", "Siang"))}</b></span>
        <span>Libur<b>${escapeHTML(baca(b, "libur", "Libur"))}</b></span>` : "<span>Belum ada jadwal</span>"}
      </div>
    </div>`;
}
setInterval(renderKartuSaya, 60000);
