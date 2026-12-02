/* ================================================================
   SIRANA — app.js
   GPS + Open-Meteo + dynamic themes + flood impact + hourly sync
   ================================================================ */

document.addEventListener('DOMContentLoaded', () => {

  /* ----------------------------------------------------------------
     UTILITIES
     ---------------------------------------------------------------- */
  const $  = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function debounce(fn, ms) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
    );
  }

  function toast(msg, tone) {
    try {
      const colors = { accent: '#8AB4F8', safe: '#34A853', warn: '#FBBC04', danger: '#EA4335' };
      const el = document.createElement('div');
      el.style.cssText =
        'position:fixed;left:50%;bottom:6.5rem;transform:translateX(-50%);z-index:200;' +
        'padding:10px 16px;border-radius:999px;font-size:12px;font-weight:500;' +
        'background:#28292E;color:#E3E3E3;border:1px solid rgba(255,255,255,.1);' +
        'box-shadow:0 10px 30px rgba(0,0,0,.5);display:flex;align-items:center;gap:8px;' +
        'max-width:90vw;';
      el.innerHTML =
        `<span style="width:7px;height:7px;border-radius:50%;flex-shrink:0;background:${colors[tone] || colors.accent}"></span>${escapeHtml(msg)}`;
      document.body.appendChild(el);
      setTimeout(() => {
        el.style.transition = 'opacity .35s ease, transform .35s ease';
        el.style.opacity = '0';
        el.style.transform = 'translate(-50%, 8px)';
        setTimeout(() => el.remove(), 400);
      }, 2600);
    } catch (e) { console.error('[Toast]', e); }
  }

  /* ----------------------------------------------------------------
     SPLASH SCREEN
     ---------------------------------------------------------------- */
  try {
    const splash = document.getElementById('splash-screen');
    if (splash) {
      setTimeout(() => {
        splash.classList.add('hidden');
        setTimeout(() => { try { splash.remove(); } catch {} }, 650);
      }, 1100);
    }
  } catch (e) { console.error('[Splash]', e); }

  /* ----------------------------------------------------------------
     STATE
     ---------------------------------------------------------------- */
  const state = {
    lat: -6.2088,
    lon: 106.8456,
    locationName: 'Jakarta',
    locationProvince: '',
    locationSource: 'fallback',
    weather: null,
    floodRisk: 'aman',
    userReports: [],
    loadToken: 0,
    chart: null,
    map: null,
    mapLayers: null,
    mapFilter: 'all',
    gpsInFlight: false,
    selectedDayIdx: 0,
    theme: 'cloudy',
    lightningTimer: null
  };

  const DEFAULT_LOCATION = { lat: -6.2088, lon: 106.8456, name: 'Jakarta' };
  const DAY_NAMES_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

  const RISK_CONFIG = {
    aman:   { badgeText: 'AMAN',   badgeClass: 'safe',   title: 'Kondisi Aman',             river: 'Tidak ada potensi banjir signifikan', tma: 470, eta: '—',       trend: 'Stabil',      trendColor: 'safe',   etaColor: 'safe' },
    siaga3: { badgeText: 'SIAGA 3', badgeClass: 'warn',   title: 'Waspada Potensi Genangan', river: 'Curah hujan meningkat di wilayah Anda', tma: 580, eta: '4j 30m',   trend: 'Naik pelan',  trendColor: 'warn',   etaColor: 'warn' },
    siaga2: { badgeText: 'SIAGA 2', badgeClass: 'danger', title: 'Waspada Banjir',           river: 'Debit air meningkat di DAS sekitar',    tma: 680, eta: '2j 15m',   trend: 'Naik',        trendColor: 'danger', etaColor: 'danger' },
    siaga1: { badgeText: 'SIAGA 1', badgeClass: 'danger', title: 'Bahaya Banjir',            river: 'Status darurat banjir di wilayah Anda', tma: 760, eta: '45m',      trend: 'Naik cepat',  trendColor: 'danger', etaColor: 'danger' }
  };

  const WIND_DIRS = ['Utara','Timur Laut','Timur','Tenggara','Selatan','Barat Daya','Barat','Barat Laut'];

  /* ----------------------------------------------------------------
     1. NAVIGATION ROUTER
     ---------------------------------------------------------------- */
  try {
    const navButtons = $$('.nav-btn');
    const pageSections = $$('.page-section');

    function navigateTo(targetId) {
      pageSections.forEach(p => p.classList.remove('active'));
      navButtons.forEach(b => b.classList.remove('active'));

      const target = document.getElementById(targetId);
      if (target) {
        void target.offsetWidth;
        target.classList.add('active');
      }
      navButtons.forEach(b => { if (b.dataset.target === targetId) b.classList.add('active'); });

      window.scrollTo({ top: 0, behavior: 'auto' });

      if (targetId === 'page-peta') {
        setTimeout(() => {
          try {
            if (!state.map) initMap(state.lat, state.lon);
            if (state.map) {
              state.map.invalidateSize();
              if (state.mapLayers) {
                const bounds = L.latLngBounds([[state.lat, state.lon]]);
                Object.values(state.mapLayers).forEach(g => {
                  g.eachLayer(layer => {
                    if (layer.getLatLng) bounds.extend(layer.getLatLng());
                    else if (layer.getBounds) bounds.extend(layer.getBounds());
                  });
                });
                state.map.fitBounds(bounds, { padding: [30, 30], maxZoom: 14 });
              }
            }
          } catch (err) { console.error('[Nav-Map]', err); }
        }, 220);
      }
    }
    window.navigateTo = navigateTo;

    navButtons.forEach(btn => {
      btn.addEventListener('click', () => navigateTo(btn.dataset.target));
    });
    const goMapBtn = $('#go-map-btn');
    if (goMapBtn) goMapBtn.addEventListener('click', () => navigateTo('page-peta'));
  } catch (e) { console.error('[Nav]', e); }

  /* ----------------------------------------------------------------
     2. LIVE WIB CLOCK
     ---------------------------------------------------------------- */
  try {
    const clockEl = $('#live-clock');
    function tick() {
      try {
        const wib = new Intl.DateTimeFormat('id-ID', {
          hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta'
        }).format(new Date());
        if (clockEl) clockEl.textContent = wib;
      } catch {
        const d = new Date();
        if (clockEl) clockEl.textContent =
          String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      }
    }
    tick();
    setInterval(tick, 1000);
  } catch (e) { console.error('[Clock]', e); }

  /* ----------------------------------------------------------------
     3. CHECKLIST + PROTOCOL
     ---------------------------------------------------------------- */
  try {
    const STORAGE_KEY = 'sirana_checklist_v1';
    const CHECKLIST_ITEMS = [
      { id: 'docs',     label: 'Dokumen penting (KTP, KK, ijazah)' },
      { id: 'money',    label: 'Uang tunai & kartu identitas' },
      { id: 'flash',    label: 'Senter & baterai cadangan' },
      { id: 'firstaid', label: 'Kotak P3K & obat pribadi' },
      { id: 'power',    label: 'Power bank & kabel charger' },
      { id: 'clothes',  label: 'Pakaian & selimut kering' },
      { id: 'water',    label: 'Air minum & makanan tahan lama' },
      { id: 'radio',    label: 'Radio baterai / handphone' }
    ];

    const container = $('#checklist-container');
    const countEl = $('#check-count');
    const totalEl = $('#check-total');
    const percentEl = $('#check-percent');
    const barEl = $('#check-bar');

    let checkState = {};
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) checkState = JSON.parse(raw) || {};
    } catch {}

    if (container) {
      if (totalEl) totalEl.textContent = CHECKLIST_ITEMS.length;

      function render() {
        container.innerHTML = CHECKLIST_ITEMS.map(item => {
          const done = !!checkState[item.id];
          return `
            <div class="check-item ${done ? 'done' : ''}" data-id="${item.id}">
              <span class="check-box">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
                  <path d="m5 12 5 5L20 7"/>
                </svg>
              </span>
              <span class="check-text">${item.label}</span>
            </div>`;
        }).join('');

        $$('.check-item', container).forEach(el => {
          el.addEventListener('click', () => {
            const id = el.dataset.id;
            checkState[id] = !checkState[id];
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(checkState)); } catch {}
            render();
            updateProgress();
          });
        });
      }
      function updateProgress() {
        const total = CHECKLIST_ITEMS.length;
        const done = CHECKLIST_ITEMS.filter(i => checkState[i.id]).length;
        const pct = Math.round((done / total) * 100);
        if (countEl) countEl.textContent = done;
        if (percentEl) percentEl.textContent = pct + '%';
        if (barEl) barEl.style.width = pct + '%';
      }
      render();
      updateProgress();
    }

    const PROTOCOLS = {
      before: {
        title: 'Sebelum Banjir',
        items: [
          '<strong>Pantau informasi resmi</strong> dari BMKG, BPBD, dan aplikasi SIRANA secara berkala.',
          '<strong>Siapkan Tas Siaga Bencana</strong> dan simpan di tempat yang mudah dijangkau.',
          '<strong>Amankan dokumen penting</strong> dalam plastik kedap air atau simpan salinan digital.',
          '<strong>Ketahui jalur evakuasi</strong> dan lokasi posko terdekat dari rumah Anda.',
          '<strong>Periksa saluran air</strong> di sekitar rumah agar tidak tersumbat sampah.'
        ]
      },
      during: {
        title: 'Saat Banjir',
        items: [
          '<strong>Segera evakuasi</strong> ke tempat lebih tinggi atau posko terdekat.',
          '<strong>Matikan aliran listrik</strong> dan gas sebelum meninggalkan rumah.',
          '<strong>Jangan melintasi arus deras</strong> — air setinggi lutut dapat menyeret orang dewasa.',
          '<strong>Hindari menyentuh instalasi listrik</strong> yang terendam air.',
          '<strong>Ikuti arahan petugas</strong> dan tetap tenang bersama keluarga.'
        ]
      },
      after: {
        title: 'Setelah Banjir',
        items: [
          '<strong>Periksa kondisi rumah</strong> dan pastikan aman sebelum masuk kembali.',
          '<strong>Bersihkan lumpur dan sisa genangan</strong> untuk mencegah penyakit.',
          '<strong>Waspadai binatang berbahaya</strong> yang terbawa arus (ular, serangga).',
          '<strong>Cuci tangan dan peralatan</strong> dengan air bersih dan sabun.',
          '<strong>Laporkan kerusakan</strong> ke RT/RW atau BPBD untuk bantuan lebih lanjut.'
        ]
      }
    };

    const protocolContent = $('#protocol-content');
    const protocolTitle = $('#protocol-title');
    const phaseTabs = $$('.phase-tab');

    function renderProtocol(phase) {
      const data = PROTOCOLS[phase] || PROTOCOLS.before;
      if (protocolTitle) protocolTitle.textContent = data.title;
      if (protocolContent) {
        protocolContent.innerHTML = data.items.map((item, i) => `
          <div class="protocol-item">
            <span class="protocol-bullet">${i + 1}</span>
            <span>${item}</span>
          </div>`).join('');
      }
    }
    phaseTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        phaseTabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        renderProtocol(tab.dataset.phase);
      });
    });
    renderProtocol('before');
  } catch (e) { console.error('[Checklist/Protocol]', e); }

  /* ----------------------------------------------------------------
     4. ACCORDIONS
     ---------------------------------------------------------------- */
  try {
    $$('.acc-header').forEach(header => {
      header.addEventListener('click', () => {
        const acc = header.closest('.acc');
        if (!acc) return;
        const wasOpen = acc.classList.contains('open');
        $$('.acc').forEach(a => a.classList.remove('open'));
        if (!wasOpen) acc.classList.add('open');
      });
    });
  } catch (e) { console.error('[Accordions]', e); }

  /* ----------------------------------------------------------------
     5. REPORT FORM
     ---------------------------------------------------------------- */
  try {
    const depthButtons = $$('.depth-btn');
    let selectedDepth = '';

    depthButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        depthButtons.forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        selectedDepth = btn.dataset.depth;
      });
    });

    const gpsBtn = $('#gps-btn');
    const locInput = $('#report-location');
    if (gpsBtn && locInput) {
      gpsBtn.addEventListener('click', () => {
        if (!navigator.geolocation) { toast('Geolokasi tidak didukung', 'warn'); return; }
        const prevHtml = gpsBtn.innerHTML;
        gpsBtn.textContent = '...';
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            locInput.value = `${state.locationName || 'Lokasi'} (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`;
            gpsBtn.innerHTML = prevHtml;
            toast('Lokasi GPS terdeteksi', 'safe');
          },
          () => { gpsBtn.innerHTML = prevHtml; toast('Gagal mendapat lokasi GPS', 'danger'); },
          { timeout: 8000 }
        );
      });
    }

    const photoInput = $('#photo-input');
    const photoPreview = $('#photo-preview');
    const photoPlaceholder = $('#photo-placeholder');
    if (photoInput && photoPreview && photoPlaceholder) {
      photoInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
          photoPreview.src = ev.target.result;
          photoPreview.hidden = false;
          photoPlaceholder.style.display = 'none';
        };
        reader.readAsDataURL(file);
      });
    }

    const submitBtn = $('#submit-report');
    if (submitBtn) {
      submitBtn.addEventListener('click', () => {
        const loc = locInput ? locInput.value.trim() : '';
        const descEl = $('#report-desc');
        const desc = descEl ? descEl.value.trim() : '';

        if (!loc) { toast('Isi lokasi terlebih dahulu', 'warn'); return; }
        if (!selectedDepth) { toast('Pilih ketinggian air', 'warn'); return; }

        state.userReports.unshift({
          loc,
          depth: selectedDepth,
          desc: desc || 'Laporan warga tanpa deskripsi tambahan.',
          time: 'Baru saja',
          verified: false
        });

        renderFeed();

        if (locInput) locInput.value = '';
        if (descEl) descEl.value = '';
        depthButtons.forEach(b => b.classList.remove('selected'));
        selectedDepth = '';
        if (photoPreview) { photoPreview.hidden = true; photoPreview.src = ''; }
        if (photoPlaceholder) photoPlaceholder.style.display = '';
        if (photoInput) photoInput.value = '';

        toast('Laporan terkirim. Terima kasih!', 'safe');
      });
    }
  } catch (e) { console.error('[Report Form]', e); }

  /* ----------------------------------------------------------------
     6. WEATHER HELPERS
     ---------------------------------------------------------------- */
  function weatherCodeToInfo(code) {
    code = Number(code) || 0;
    if (code === 0) return { text: 'Cerah', icon: 'sun' };
    if (code === 1) return { text: 'Cerah Berawan', icon: 'partly' };
    if (code === 2) return { text: 'Berawan Sebagian', icon: 'partly' };
    if (code === 3) return { text: 'Berawan', icon: 'cloud' };
    if (code === 45 || code === 48) return { text: 'Berkabut', icon: 'cloud' };
    if (code >= 51 && code <= 57) return { text: 'Gerimis', icon: 'rain' };
    if (code >= 61 && code <= 67) return { text: 'Hujan', icon: 'rain' };
    if (code >= 71 && code <= 77) return { text: 'Salju', icon: 'cloud' };
    if (code >= 80 && code <= 82) return { text: 'Hujan Deras', icon: 'rain' };
    if (code >= 85 && code <= 86) return { text: 'Hujan Salju', icon: 'cloud' };
    if (code >= 95 && code <= 99) return { text: 'Badai Petir', icon: 'thunder' };
    return { text: 'Berawan', icon: 'cloud' };
  }

  function getWeatherTheme(code) {
    code = Number(code) || 0;
    if (code === 0 || code === 1) return 'clear';
    if (code === 2 || code === 3 || code === 45 || code === 48) return 'cloudy';
    if (code >= 51 && code <= 67) return 'rain';
    if (code >= 71 && code <= 77) return 'cloudy';
    if (code >= 80 && code <= 82) return 'rain';
    if (code >= 85 && code <= 86) return 'cloudy';
    if (code >= 95 && code <= 99) return 'thunder';
    return 'cloudy';
  }

  function iconSVG(type) {
    const cloudBase = (y = 0) =>
      `<path d="M6.6 ${15.4 + y}a4 4 0 0 1-.4-7.97 5.5 5.5 0 0 1 10.62-1.1A3.75 3.75 0 0 1 17.5 ${15.4 + y}h-10.9Z" fill="#B7BEC7"/>`;
    const shapes = {
      sun: `<circle cx="12" cy="12" r="4.4" fill="#FBBC04"/><g stroke="#FBBC04" stroke-width="1.7" stroke-linecap="round"><path d="M12 2.6v2.1M12 19.3v2.1M2.6 12h2.1M19.3 12h2.1M5.4 5.4l1.5 1.5M17.1 17.1l1.5 1.5M18.6 5.4l-1.5 1.5M6.9 17.1l-1.5 1.5"/></g>`,
      partly: `<circle cx="9" cy="9" r="3.4" fill="#FBBC04"/><g stroke="#FBBC04" stroke-width="1.4" stroke-linecap="round"><path d="M9 2.6v1.7M2.6 9h1.7M4.4 4.4l1.2 1.2M13.6 4.4l-1.2 1.2"/></g><path d="M9.4 18.4a3.5 3.5 0 0 1-.35-6.98 4.8 4.8 0 0 1 9.28-.96A3.28 3.28 0 0 1 18 18.4H9.4Z" fill="#C9CFD6"/>`,
      cloud: cloudBase(),
      rain: `${cloudBase(-2.2)}<g stroke="#8AB4F8" stroke-width="1.9" stroke-linecap="round"><path d="M8 16.6v2.6M12 16.6v2.6M16 16.6v2.6"/></g>`,
      thunder: `${cloudBase(-2.6)}<path d="M13.1 14.4 9.7 19h2.4l-.9 3.4 4-4.7h-2.5l.4-3.3Z" fill="#FBBC04"/>`
    };
    return `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">${shapes[type] || shapes.cloud}</svg>`;
  }

  function windDirLabel(deg) {
    if (deg === undefined || deg === null) return '—';
    const idx = Math.round(((deg % 360) / 45)) % 8;
    return WIND_DIRS[idx];
  }

  function findCurrentHourIndex(hourly, currentTime) {
    if (!hourly || !hourly.time) return 0;
    if (currentTime) {
      const targetHour = currentTime.slice(0, 13);
      const idx = hourly.time.findIndex(t => t.slice(0, 13) === targetHour);
      if (idx >= 0) return idx;
    }
    return 0;
  }

  function formatHourLabel(isoTime, isNow) {
    if (isNow) return 'Sekarang';
    const m = isoTime.match(/T(\d{2}):/);
    return m ? m[1] + '.00' : '';
  }

  function dayNameFromIso(isoDate) {
    try {
      const d = new Date(isoDate + 'T12:00:00');
      return DAY_NAMES_ID[d.getDay()] || 'Hari';
    } catch { return 'Hari'; }
  }

  /* ----------------------------------------------------------------
     7. FETCH: Weather (Open-Meteo)
     ---------------------------------------------------------------- */
  async function fetchWeather(lat, lon) {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,` +
      `weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,dew_point_2m` +
      `&hourly=temperature_2m,precipitation_probability,precipitation,weather_code` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
      `&timezone=auto&forecast_days=7`;

    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!data || !data.current || !data.hourly || !data.daily) throw new Error('Invalid payload');
      return data;
    } catch (e) {
      console.warn('[Weather] API failed, generating mock', e);
      return generateMockWeather();
    }
  }

  function generateMockWeather() {
    const now = new Date();
    const hourlyTime = [], hourlyTemps = [], hourlyCodes = [], hourlyProb = [], hourlyPrecip = [];
    for (let i = 0; i < 168; i++) {
      const t = new Date(now.getTime() + i * 3600000);
      const iso = t.toISOString().slice(0, 13) + ':00';
      hourlyTime.push(iso);
      const hour = t.getHours();
      const temp = 24 + Math.sin((hour - 6) / 24 * Math.PI * 2) * 4;
      hourlyTemps.push(+temp.toFixed(1));
      hourlyCodes.push(hour >= 12 && hour <= 17 ? 61 : hour >= 4 && hour <= 9 ? 3 : 1);
      hourlyProb.push(hour >= 12 && hour <= 17 ? 70 : 20);
      hourlyPrecip.push(hour >= 12 && hour <= 17 ? 2.5 : 0.1);
    }
    const dailyTime = [], dailyCodes = [], dailyMax = [], dailyMin = [], dailyProbMax = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(now.getTime() + i * 86400000);
      dailyTime.push(d.toISOString().slice(0, 10));
      dailyCodes.push([3, 61, 61, 2, 1, 61, 95][i] || 3);
      dailyMax.push(30 + Math.round(Math.sin(i) * 2));
      dailyMin.push(22 + Math.round(Math.cos(i) * 2));
      dailyProbMax.push([60, 75, 80, 45, 30, 70, 85][i] || 50);
    }
    return {
      current: {
        time: hourlyTime[0],
        temperature_2m: 24,
        apparent_temperature: 26,
        relative_humidity_2m: 82,
        precipitation: 0.4,
        weather_code: 3,
        wind_speed_10m: 6,
        wind_direction_10m: 225,
        wind_gusts_10m: 14,
        dew_point_2m: 21
      },
      hourly: {
        time: hourlyTime, temperature_2m: hourlyTemps, weather_code: hourlyCodes,
        precipitation_probability: hourlyProb, precipitation: hourlyPrecip
      },
      daily: {
        time: dailyTime, weather_code: dailyCodes,
        temperature_2m_max: dailyMax, temperature_2m_min: dailyMin,
        precipitation_probability_max: dailyProbMax
      }
    };
  }

  /* ----------------------------------------------------------------
     8. FETCH: Reverse geocode (Nominatim)
     ---------------------------------------------------------------- */
  async function reverseGeocode(lat, lon) {
    try {
      const url =
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}` +
        `&zoom=10&addressdetails=1&accept-language=id`;
      const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const addr = data.address || {};

      const city = addr.city || addr.town || addr.village || addr.municipality || addr.county || addr.state_district || '';
      const district = addr.suburb || addr.district || addr.neighbourhood || '';
      const province = addr.state || addr.region || '';
      const country = addr.country || 'Indonesia';

      let primary = '';
      if (district && city && district.toLowerCase() !== city.toLowerCase()) primary = `${district}, ${city}`;
      else if (city) primary = city;
      else if (province) primary = province;
      else primary = 'Lokasi Anda';

      return {
        primary, city: city || province || 'Lokasi Anda',
        district, province, country,
        displayName: data.display_name || primary
      };
    } catch (e) {
      console.warn('[ReverseGeocode] failed', e);
      return { primary: 'Lokasi Anda', city: 'Lokasi Anda', district: '', province: '', country: 'Indonesia', displayName: 'Lokasi Anda' };
    }
  }

  /* ----------------------------------------------------------------
     9. FETCH: City search (Open-Meteo Geocoding)
     ---------------------------------------------------------------- */
  async function searchCities(query) {
    if (!query || query.length < 2) return [];
    try {
      const url =
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}` +
        `&count=8&language=id&format=json`;
      const res = await fetch(url);
      if (!res.ok) return [];
      const data = await res.json();
      return (data.results || []).filter(r =>
        r.country_code === 'ID' || r.country === 'Indonesia'
      );
    } catch (e) {
      console.warn('[SearchCities]', e);
      return [];
    }
  }

  /* ----------------------------------------------------------------
     10. FLOOD RISK CALCULATION
     ---------------------------------------------------------------- */
  function calculateFloodRisk(weather) {
    try {
      const idx = findCurrentHourIndex(weather.hourly, weather.current.time);
      const next12Precip = weather.hourly.precipitation.slice(idx, idx + 12);
      const next12Prob = weather.hourly.precipitation_probability.slice(idx, idx + 12);

      const maxPrecip = Math.max(...next12Precip, 0);
      const maxProb = Math.max(...next12Prob, 0);
      const avgPrecip = next12Precip.reduce((a, b) => a + b, 0) / Math.max(1, next12Precip.length);
      const curPrecip = Number(weather.current.precipitation) || 0;

      let score = 0;
      if (curPrecip >= 2) score += 1;
      if (curPrecip >= 5) score += 1;
      if (curPrecip >= 10) score += 1;
      if (maxProb >= 40) score += 0.5;
      if (maxProb >= 60) score += 0.5;
      if (maxProb >= 80) score += 0.5;
      if (maxPrecip >= 3) score += 1;
      if (maxPrecip >= 7) score += 1;
      if (avgPrecip >= 2) score += 0.5;

      const rounded = Math.round(score);
      if (rounded >= 4) return 'siaga1';
      if (rounded >= 2.5) return 'siaga2';
      if (rounded >= 1) return 'siaga3';
      return 'aman';
    } catch (e) {
      console.error('[FloodRisk]', e);
      return 'aman';
    }
  }

  /* ----------------------------------------------------------------
     11. GENERATORS
     ---------------------------------------------------------------- */
  function generateTMA(risk) {
    const base = { aman: 470, siaga3: 580, siaga2: 680, siaga1: 760 }[risk] || 470;
    const hours = 24;
    const labels = [], hulu = [], hilir = [];
    const now = new Date();
    for (let i = hours - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 3600000);
      labels.push(String(d.getHours()).padStart(2, '0') + '.00');
    }
    for (let i = 0; i < hours; i++) {
      const progress = i / (hours - 1);
      const trend = 410 + (base - 410) * Math.pow(progress, 1.3);
      const noise = Math.sin(i * 0.7) * 12 + Math.cos(i * 1.3) * 6;
      hulu.push(Math.round(trend + noise));
      hilir.push(Math.round(trend - 70 + Math.sin(i * 0.5) * 8));
    }
    return { labels, hulu, hilir };
  }

  function generateAlertMessage(weather) {
    try {
      const idx = findCurrentHourIndex(weather.hourly, weather.current.time);
      const next6Prob = weather.hourly.precipitation_probability.slice(idx, idx + 6);
      const next6Precip = weather.hourly.precipitation.slice(idx, idx + 6);
      const maxProb = Math.max(...next6Prob, 0);
      const maxPrecip = Math.max(...next6Precip, 0);
      const peakRel = next6Prob.indexOf(maxProb);
      const peakIso = weather.hourly.time[idx + peakRel];
      const peakHour = peakIso ? peakIso.slice(11, 16) : '';

      if (maxProb < 20 && maxPrecip < 0.3) {
        return { title: 'Cuaca cerah berawan hari ini', sub: 'Tidak ada potensi hujan signifikan dalam 6 jam ke depan.' };
      }
      if (maxProb < 50) {
        return {
          title: 'Potensi hujan ringan dalam beberapa jam',
          sub: `Peluang hujan ${maxProb}% dengan curah maksimum ${maxPrecip.toFixed(1)} mm/jam${peakHour ? ' sekitar pukul ' + peakHour : ''}.`
        };
      }
      if (maxProb >= 80) {
        return {
          title: 'Hujan lebat diperkirakan segera turun',
          sub: `Peluang hujan ${maxProb}% dengan curah ${maxPrecip.toFixed(1)} mm/jam${peakHour ? ' sekitar pukul ' + peakHour : ''}. Waspada potensi genangan.`
        };
      }
      return {
        title: 'Hujan diperkirakan turun dalam beberapa jam',
        sub: `Peluang hujan ${maxProb}% dengan curah ${maxPrecip.toFixed(1)} mm/jam${peakHour ? ' sekitar pukul ' + peakHour : ''}.`
      };
    } catch (e) {
      return { title: 'Prakiraan cuaca tidak tersedia', sub: 'Coba muat ulang halaman.' };
    }
  }

  function generateSensors(lat, lon, city, risk) {
    const baseLevel = { aman: 470, siaga3: 580, siaga2: 680, siaga1: 750 }[risk] || 470;
    const st = (v) => v >= 650 ? 'danger' : v >= 550 ? 'warn' : 'safe';
    return [
      { name: `Stasiun ${city} Hulu`,   river: 'DAS Hulu',    lat: lat + 0.025, lng: lon + 0.020, level: baseLevel + 30, status: st(baseLevel + 30) },
      { name: `Pos TMA ${city} Tengah`, river: 'DAS Tengah',  lat: lat + 0.008, lng: lon + 0.006, level: baseLevel,      status: st(baseLevel) },
      { name: `Stasiun ${city} Hilir`,  river: 'DAS Hilir',   lat: lat - 0.012, lng: lon - 0.008, level: baseLevel - 40, status: st(baseLevel - 40) },
      { name: `Sensor ${city} Barat`,   river: 'Anak sungai', lat: lat + 0.005, lng: lon - 0.020, level: baseLevel - 80, status: st(baseLevel - 80) },
      { name: `Sensor ${city} Timur`,   river: 'Anak sungai', lat: lat - 0.003, lng: lon + 0.018, level: baseLevel - 50, status: st(baseLevel - 50) }
    ];
  }

  function generateZones(lat, lon, risk) {
    if (risk === 'aman') return [];
    const zones = [
      { name: 'Titik Rawan A', depth: '120 cm', lat: lat + 0.006, lng: lon + 0.004, radius: 600 },
      { name: 'Titik Rawan B', depth: '80 cm',  lat: lat - 0.005, lng: lon - 0.003, radius: 450 },
      { name: 'Titik Rawan C', depth: '60 cm',  lat: lat + 0.010, lng: lon - 0.008, radius: 380 }
    ];
    if (risk === 'siaga1') {
      zones.push({ name: 'Titik Rawan D', depth: '150 cm', lat: lat - 0.010, lng: lon + 0.010, radius: 700 });
    }
    return zones;
  }

  function generateShelters(lat, lon, city) {
    return [
      { name: `GOR ${city}`,           cap: 400, lat: lat + 0.004, lng: lon + 0.010 },
      { name: `Balai RW ${city}`,      cap: 200, lat: lat - 0.008, lng: lon - 0.005 },
      { name: `SDN ${city} 01`,        cap: 300, lat: lat + 0.015, lng: lon - 0.012 },
      { name: `Masjid Agung ${city}`,  cap: 500, lat: lat - 0.013, lng: lon + 0.008 }
    ];
  }

  function generateLocalReports(city, risk) {
    const cityName = city || 'Lokasi';
    if (risk === 'aman') {
      return [
        { loc: `Jl. Raya ${cityName}`,        depth: 'Mata Kaki', desc: 'Genangan ringan setelah hujan, sudah surut.', time: '12 menit lalu', verified: true },
        { loc: `Perumahan ${cityName} Indah`, depth: 'Mata Kaki', desc: 'Kondisi jalan normal, cuaca berawan.',        time: '40 menit lalu', verified: true }
      ];
    }
    return [
      { loc: `Jl. Raya ${cityName}`,        depth: 'Pinggang',  desc: 'Air deras, kendaraan roda dua tidak bisa melintas.', time: '5 menit lalu',  verified: true },
      { loc: `Perumahan ${cityName} Indah`, depth: 'Lutut',     desc: 'Genangan mulai memasuki halaman rumah warga.',       time: '18 menit lalu', verified: true },
      { loc: `Jl. Melati ${cityName}`,      depth: 'Mata Kaki', desc: 'Genangan setempat, masih dapat dilalui kendaraan.',  time: '32 menit lalu', verified: false },
      { loc: `Jl. Kenanga ${cityName}`,     depth: 'Pinggang',  desc: 'Warga mulai mengungsi ke posko RW setempat.',        time: '1 jam lalu',    verified: true }
    ];
  }

  /* ----------------------------------------------------------------
     12. THEME + LANDSCAPE + PARTICLES
     ---------------------------------------------------------------- */
  function getLandscapeSVG(theme) {
    const skyStops = {
      clear: `<stop offset="0%" stop-color="#1b2838"/><stop offset="60%" stop-color="#2a3442"/><stop offset="100%" stop-color="#2b241d"/>`,
      cloudy: `<stop offset="0%" stop-color="#1e2229"/><stop offset="100%" stop-color="#282c34"/>`,
      rain: `<stop offset="0%" stop-color="#16242f"/><stop offset="100%" stop-color="#1c2833"/>`,
      thunder: `<stop offset="0%" stop-color="#191828"/><stop offset="100%" stop-color="#231d2b"/>`
    };
    const colors = {
      clear: { r1: '#4b7fa8', r2: '#2c5875', h1: '#2f6b45', h2: '#245434', h3: '#1a3d24' },
      cloudy: { r1: '#3d5f78', r2: '#2a4459', h1: '#3a4a48', h2: '#2c3a38', h3: '#1f2b2a' },
      rain: { r1: '#2a5570', r2: '#1a3d52', h1: '#1e4838', h2: '#153626', h3: '#0f2a1e' },
      thunder: { r1: '#2a3f5e', r2: '#1a2c44', h1: '#1f2c40', h2: '#162033', h3: '#0e1828' }
    }[theme] || { r1: '#3d5f78', r2: '#2a4459', h1: '#3a4a48', h2: '#2c3a38', h3: '#1f2b2a' };

    let extras = '';
    if (theme === 'clear') {
      extras = `
        <circle cx="310" cy="28" r="26" fill="url(#lsSunGlow)" class="sun-glow"/>
        <circle cx="310" cy="28" r="10" fill="#FBBC04"/>
        <g stroke="#FBBC04" stroke-width="0.7" stroke-linecap="round" opacity="0.5">
          <path d="M310 12v-3M310 47v3M295 28h-3M325 28h3"/>
        </g>
      `;
    } else if (theme === 'cloudy') {
      extras = `
        <ellipse cx="70" cy="20" rx="32" ry="9" fill="#c9cfd6" opacity="0.14" class="drift-cloud"/>
        <ellipse cx="180" cy="14" rx="40" ry="10" fill="#c9cfd6" opacity="0.10" class="drift-cloud" style="animation-delay:-4s"/>
        <ellipse cx="300" cy="18" rx="34" ry="9" fill="#c9cfd6" opacity="0.12" class="drift-cloud" style="animation-delay:-8s"/>
      `;
    } else if (theme === 'rain' || theme === 'thunder') {
      extras = `
        <ellipse cx="80" cy="18" rx="40" ry="11" fill="#3a4c5e" opacity="0.35"/>
        <ellipse cx="200" cy="14" rx="50" ry="13" fill="#3a4c5e" opacity="0.30"/>
        <ellipse cx="320" cy="20" rx="38" ry="10" fill="#3a4c5e" opacity="0.32"/>
        <g stroke="#a0c8ff" stroke-width="0.7" stroke-linecap="round" opacity="0.4">
          <path d="M40 40l-3 8M90 32l-3 8M140 45l-3 8M190 36l-3 8M240 42l-3 8M290 34l-3 8M340 44l-3 8M380 38l-3 8"/>
        </g>
      `;
      if (theme === 'thunder') {
        extras += `<path d="M260 20 L245 42 L258 42 L248 62" stroke="#FBBC04" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>`;
      }
    }

    const ripples = (theme === 'rain' || theme === 'thunder')
      ? `<g fill="none" stroke="#8AB4F8" stroke-width="0.7" opacity="0.5">
           <circle cx="80" cy="85" r="6" class="ripple"/>
           <circle cx="200" cy="83" r="5" class="ripple" style="animation-delay:0.8s"/>
           <circle cx="320" cy="85" r="7" class="ripple" style="animation-delay:1.6s"/>
         </g>`
      : '';

    const shimmerColor = theme === 'clear' ? '#FBBC04' : '#8AB4F8';
    const shimmerOpacity = theme === 'clear' ? '0.5' : '0.25';

    return `
      <svg viewBox="0 0 400 90" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="lsSky" x1="0" y1="0" x2="0" y2="1">${skyStops[theme] || skyStops.cloudy}</linearGradient>
          <linearGradient id="lsRiver" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${colors.r1}"/>
            <stop offset="100%" stop-color="${colors.r2}"/>
          </linearGradient>
          <radialGradient id="lsSunGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#FBBC04" stop-opacity="0.9"/>
            <stop offset="55%" stop-color="#FBBC04" stop-opacity="0.25"/>
            <stop offset="100%" stop-color="#FBBC04" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="400" height="90" fill="url(#lsSky)"/>
        ${extras}
        <path d="M0 62 Q45 36 92 56 T190 52 T290 58 T400 50 L400 90 L0 90 Z" fill="${colors.h1}" opacity="0.85"/>
        <path d="M0 72 Q60 48 130 66 T260 62 T400 70 L400 90 L0 90 Z" fill="${colors.h2}"/>
        <path d="M0 82 Q90 70 175 78 T400 74 L400 90 L0 90 Z" fill="url(#lsRiver)"/>
        <path d="M0 86 Q80 78 150 84 T290 82 T400 86 L400 90 L0 90 Z" fill="${colors.h3}"/>
        <g stroke="${shimmerColor}" stroke-width="1" stroke-linecap="round" opacity="${shimmerOpacity}">
          <path d="M60 84h26M120 82h18M210 82h30M270 80h16"/>
        </g>
        ${ripples}
      </svg>
    `;
  }

  function renderParticles(theme) {
    try {
      const container = document.getElementById('weather-particles');
      if (!container) return;
      container.innerHTML = '';
      if (theme === 'rain' || theme === 'thunder') {
        const count = theme === 'thunder' ? 32 : 22;
        for (let i = 0; i < count; i++) {
          const d = document.createElement('div');
          d.className = 'raindrop';
          d.style.left = (Math.random() * 100) + '%';
          d.style.animationDelay = (-Math.random() * 1.5) + 's';
          d.style.animationDuration = (0.6 + Math.random() * 0.8) + 's';
          d.style.height = (10 + Math.random() * 10) + 'px';
          d.style.opacity = (0.5 + Math.random() * 0.5).toString();
          container.appendChild(d);
        }
      }
    } catch (e) { console.error('[Particles]', e); }
  }

  function manageLightning(theme) {
    try {
      if (state.lightningTimer) {
        clearInterval(state.lightningTimer);
        state.lightningTimer = null;
      }
      const overlay = document.getElementById('lightning-overlay');
      if (overlay) overlay.classList.remove('flash');
      if (theme !== 'thunder') return;

      const flash = () => {
        if (!overlay) return;
        overlay.classList.remove('flash');
        void overlay.offsetWidth;
        overlay.classList.add('flash');
        setTimeout(() => overlay.classList.remove('flash'), 420);
      };
      state.lightningTimer = setInterval(flash, 4000 + Math.random() * 3000);
      setTimeout(flash, 800);
    } catch (e) { console.error('[Lightning]', e); }
  }

  function applyWeatherTheme(theme) {
    try {
      state.theme = theme;
      const hero = document.getElementById('weather-hero');
      if (!hero) return;
      hero.classList.remove('theme-clear', 'theme-cloudy', 'theme-rain', 'theme-thunder');
      hero.classList.add('theme-' + theme);

      const landscape = document.getElementById('landscape');
      if (landscape) landscape.innerHTML = getLandscapeSVG(theme);

      renderParticles(theme);
      manageLightning(theme);
    } catch (e) { console.error('[applyWeatherTheme]', e); }
  }

  /* ----------------------------------------------------------------
     13. FLOOD IMPACT SUMMARY
     ---------------------------------------------------------------- */
  const IMPACT_CATEGORIES = [
    { min: 10,  level: 'danger', label: 'Dampak Berat',      message: 'Risiko genangan tinggi & kenaikan debit sungai signifikan.' },
    { min: 5,   level: 'warn',   label: 'Dampak Signifikan', message: 'Waspadai genangan di titik rawan & luapan drainase.' },
    { min: 2,   level: 'warn',   label: 'Dampak Sedang',     message: 'Drainase masih aman, waspadai genangan lokal.' },
    { min: 0.5, level: 'safe',   label: 'Dampak Ringan',     message: 'Drainase lingkungan masih aman, tidak ada risiko banjir.' },
    { min: -1,  level: 'safe',   label: 'Aman',              message: 'Tidak ada hujan signifikan dalam 24 jam ke depan.' }
  ];

  function updateFloodImpact(weather) {
    try {
      const idx = findCurrentHourIndex(weather.hourly, weather.current.time);
      const hours = [];
      for (let i = idx; i < idx + 24 && i < weather.hourly.time.length; i++) {
        hours.push({
          precip: weather.hourly.precipitation[i] || 0,
          prob: weather.hourly.precipitation_probability[i] || 0
        });
      }
      const maxPrecip = Math.max(...hours.map(h => h.precip), 0);
      const total24 = hours.reduce((a, h) => a + h.precip, 0);
      const cat = IMPACT_CATEGORIES.find(c => maxPrecip >= c.min) || IMPACT_CATEGORIES[IMPACT_CATEGORIES.length - 1];

      const badge = document.getElementById('flood-impact-badge');
      if (badge) {
        badge.className = `flood-impact-badge ${cat.level}`;
        badge.innerHTML = `
          <span class="fi-label">${escapeHtml(cat.label)}</span>
          <span class="fi-desc">${escapeHtml(cat.message)}</span>
          <span class="fi-metric">Curah maks ${maxPrecip.toFixed(1)} mm/jam · Total ${total24.toFixed(1)} mm (24 jam)</span>
        `;
      }
    } catch (e) { console.error('[FloodImpact]', e); }
  }

  /* ----------------------------------------------------------------
     14. RENDER: BERANDA
     ---------------------------------------------------------------- */
  function updateBeranda(weather, risk, cityName) {
    try {
      const cfg = RISK_CONFIG[risk] || RISK_CONFIG.aman;
      const hero = $('#hero-alert');
      if (hero) hero.setAttribute('data-risk', risk);

      const badge = $('#hero-badge');
      if (badge) {
        badge.className = `badge ${cfg.badgeClass}`;
        badge.innerHTML = `<span class="dot"></span> ${cfg.badgeText}`;
      }

      const titleEl = $('#hero-title');
      if (titleEl) titleEl.textContent = cfg.title;

      const riverEl = $('#hero-river');
      if (riverEl) riverEl.textContent = `${cityName || 'Wilayah Anda'} · DAS lokal`;

      const tmaEl = $('#hero-tma');
      if (tmaEl) {
        tmaEl.className = `stat-value ${cfg.trendColor}-txt`;
        tmaEl.innerHTML = `${cfg.tma}<small>cm</small>`;
      }

      const etaEl = $('#hero-eta');
      if (etaEl) {
        etaEl.className = `stat-value ${cfg.etaColor}-txt`;
        etaEl.textContent = cfg.eta;
      }

      const trendEl = $('#hero-trend');
      if (trendEl) {
        trendEl.className = `stat-value ${cfg.trendColor}-txt`;
        const arrow = risk === 'aman'
          ? '<svg class="ic" style="width:14px;height:14px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14"/></svg>'
          : '<svg class="ic" style="width:14px;height:14px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/></svg>';
        trendEl.innerHTML = `${cfg.trend} ${arrow}`;
      }

      const noteEl = $('#hero-note');
      if (noteEl) {
        const notes = {
          aman:   `Tidak ada potensi banjir signifikan dalam 24 jam ke depan di ${cityName || 'wilayah Anda'}. Tetap pantau informasi resmi BMKG dan BPBD.`,
          siaga3: `Hujan ringan-sedang terdeteksi di sekitar ${cityName || 'wilayah Anda'}. Antisipasi genangan di titik rawan banjir.`,
          siaga2: `Kenaikan muka air signifikan di ${cityName || 'wilayah Anda'}. Warga bantaran sungai diminta bersiap evakuasi ke posko terdekat.`,
          siaga1: `Banjir diperkirakan segera terjadi di ${cityName || 'wilayah Anda'}. Segera evakuasi ke posko terdekat dan ikuti arahan petugas!`
        };
        noteEl.textContent = notes[risk] || notes.aman;
      }
    } catch (e) { console.error('[Beranda]', e); }
  }

  /* ----------------------------------------------------------------
     15. RENDER: WEATHER PAGE
     ---------------------------------------------------------------- */
  function renderHourlyStrip(weather, dayIdx = 0) {
    const strip = $('#hourly-strip');
    if (!strip) return;

    let startIdx;
    if (dayIdx === 0) {
      startIdx = findCurrentHourIndex(weather.hourly, weather.current.time);
    } else {
      startIdx = Math.min(dayIdx * 24 + 6, weather.hourly.time.length - 1);
    }

    const items = [];
    for (let i = 0; i < 6; i++) {
      const h = startIdx + i;
      if (h >= weather.hourly.time.length) break;
      const iso = weather.hourly.time[h];
      const temp = Math.round(weather.hourly.temperature_2m[h]);
      const code = weather.hourly.weather_code[h];
      const info = weatherCodeToInfo(code);
      const isNow = (i === 0 && dayIdx === 0);
      items.push(`
        <div class="hourly-item ${isNow ? 'now' : ''}">
          <span class="h-temp">${temp}°</span>
          <span class="h-icon">${iconSVG(info.icon)}</span>
          <span class="h-label">${formatHourLabel(iso, isNow)}</span>
        </div>`);
    }
    strip.innerHTML = items.join('');
  }

  function renderDailyForecast(weather) {
    const strip = $('#daily-forecast');
    if (!strip) return;
    const items = [];
    for (let i = 0; i < Math.min(7, weather.daily.time.length); i++) {
      const iso = weather.daily.time[i];
      const code = weather.daily.weather_code[i];
      const info = weatherCodeToInfo(code);
      const hi = Math.round(weather.daily.temperature_2m_max[i]);
      const lo = Math.round(weather.daily.temperature_2m_min[i]);
      const dayName = i === 0 ? 'Hari ini' : dayNameFromIso(iso);
      items.push(`
        <button type="button" data-dayidx="${i}" class="day-card ${i === 0 ? 'active' : ''}">
          <span class="day-name">${dayName}</span>
          <span class="day-icon">${iconSVG(info.icon)}</span>
          <span class="day-temp">${hi}°<span class="lo">/${lo}°</span></span>
        </button>`);
    }
    strip.innerHTML = items.join('');

    $$('.day-card', strip).forEach(card => {
      card.addEventListener('click', () => {
        const idx = Number(card.dataset.dayidx);
        $$('.day-card', strip).forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        state.selectedDayIdx = idx;
        applyDayForecast(weather, idx);
      });
    });
  }

  function updateDayDetail(weather, idx) {
    const detailEl = $('#day-detail');
    if (!detailEl) return;
    const iso = weather.daily.time[idx];
    const code = weather.daily.weather_code[idx];
    const info = weatherCodeToInfo(code);
    const hi = Math.round(weather.daily.temperature_2m_max[idx]);
    const lo = Math.round(weather.daily.temperature_2m_min[idx]);
    const prob = weather.daily.precipitation_probability_max[idx];
    const dayName = idx === 0 ? 'Hari ini' : dayNameFromIso(iso);
    detailEl.innerHTML =
      `<strong>${dayName}</strong> · ${info.text} · ${hi}° / ${lo}°` +
      (prob !== undefined ? ` · Peluang hujan <span style="color:var(--accent);font-weight:600">${prob}%</span>` : '');
  }

  function applyDayForecast(weather, dayIdx) {
    try {
      state.selectedDayIdx = dayIdx;
      const dayCode = weather.daily.weather_code[dayIdx];
      const dayInfo = weatherCodeToInfo(dayCode);
      const theme = getWeatherTheme(dayCode);

      // 1) Theme + landscape + particles
      applyWeatherTheme(theme);

      // 2) Hourly strip
      renderHourlyStrip(weather, dayIdx);

      // 3) Hero temp / condition / feels
      if (dayIdx === 0) {
        const cur = weather.current;
        const curInfo = weatherCodeToInfo(cur.weather_code);
        const tempEl = $('#cur-temp');
        const condEl = $('#cur-cond');
        const iconEl = $('#hero-weather-icon');
        const feelsRow = $('#cur-feels-row');
        if (tempEl) tempEl.textContent = Math.round(cur.temperature_2m);
        if (condEl) condEl.textContent = curInfo.text;
        if (iconEl) iconEl.innerHTML = iconSVG(curInfo.icon);
        if (feelsRow) feelsRow.innerHTML = `Terasa seperti <span id="cur-feels">${Math.round(cur.apparent_temperature)}</span>°`;
      } else {
        const hi = Math.round(weather.daily.temperature_2m_max[dayIdx]);
        const lo = Math.round(weather.daily.temperature_2m_min[dayIdx]);
        const tempEl = $('#cur-temp');
        const condEl = $('#cur-cond');
        const iconEl = $('#hero-weather-icon');
        const feelsRow = $('#cur-feels-row');
        if (tempEl) tempEl.textContent = hi;
        if (condEl) condEl.textContent = dayInfo.text;
        if (iconEl) iconEl.innerHTML = iconSVG(dayInfo.icon);
        if (feelsRow) feelsRow.innerHTML = `Min ${lo}° · Maks ${hi}°`;
      }

      // 4) Day detail text
      updateDayDetail(weather, dayIdx);
    } catch (e) { console.error('[applyDayForecast]', e); }
  }

  function updateWeatherPage(weather, risk, cityLabel) {
    try {
      const locEl = $('#weather-location');
      if (locEl) locEl.textContent = cityLabel || 'Lokasi Anda';

      // Initial render for day 0
      applyDayForecast(weather, 0);

      // Daily cards
      renderDailyForecast(weather);

      // Alert banner (current/next-6h)
      updateAlert(weather);

      // Flood impact badge (current/next-24h)
      updateFloodImpact(weather);

      // Accordions
      updatePrecipAccordion(weather, risk);
      updateWindAccordion(weather);
      updateHumidityAccordion(weather);

      // Report form placeholder
      const rptLoc = $('#report-location');
      if (rptLoc) rptLoc.placeholder = `Nama jalan / kelurahan di ${cityLabel}...`;
    } catch (e) { console.error('[WeatherPage]', e); }
  }

  function updateAlert(weather) {
    const msg = generateAlertMessage(weather);
    const titleEl = $('#alert-title');
    const subEl = $('#alert-sub');
    if (titleEl) titleEl.textContent = msg.title;
    if (subEl) subEl.textContent = msg.sub;
  }

  function updatePrecipAccordion(weather, risk) {
    const idx = findCurrentHourIndex(weather.hourly, weather.current.time);
    const probs = weather.hourly.precipitation_probability.slice(idx, idx + 6);
    const precips = weather.hourly.precipitation.slice(idx, idx + 6);
    const times = weather.hourly.time.slice(idx, idx + 6);
    const maxProb = Math.max(...probs, 0);

    // 24h total accumulation
    const next24Precip = weather.hourly.precipitation.slice(idx, idx + 24);
    const total24 = next24Precip.reduce((a, b) => a + (b || 0), 0);
    const maxHour = next24Precip.length ? Math.max(...next24Precip) : 0;

    const subEl = $('#precip-sub');
    if (subEl) {
      subEl.textContent = `${maxProb}% · Maks ${maxHour.toFixed(1)} mm/jam · Total ${total24.toFixed(1)} mm (24 jam)`;
    }

    const barsEl = $('#rain-bars');
    const labelsEl = $('#rain-labels');
    if (barsEl && labelsEl) {
      const maxV = Math.max(...precips, 1);
      barsEl.innerHTML = precips.map(v => {
        const h = Math.max(6, Math.round((v / maxV) * 72));
        const color = v > 5 ? '#EA4335' : v > 2.5 ? '#FBBC04' : '#8AB4F8';
        return `<div class="rain-bar-col">
                  <span class="rain-bar-val">${v.toFixed(1)}</span>
                  <div class="rain-bar" style="height:${h}px;background:${color}"></div>
                </div>`;
      }).join('');

      labelsEl.innerHTML = times.map((t, i) => {
        const label = i === 0 ? 'Now' : (t.slice(11, 13) + ':00');
        return `<span>${label}</span>`;
      }).join('');
    }

    const noteEl = $('#upstream-note');
    if (noteEl) {
      const riskText = { aman: 'Rendah', siaga3: 'Sedang', siaga2: 'Tinggi', siaga1: 'Sangat Tinggi' }[risk] || 'Rendah';
      const riskColor = risk === 'aman' ? '#34A853' : risk === 'siaga3' ? '#FBBC04' : '#EA4335';
      noteEl.innerHTML =
        `Risiko banjir lokal: <strong style="color:${riskColor}">${riskText}</strong> — ` +
        `potensi kenaikan TMA 2–4 jam ke depan di DAS sekitar lokasi Anda.`;
    }
  }

  function updateWindAccordion(weather) {
    const cur = weather.current;
    const windKmh = Math.round((cur.wind_speed_10m || 0));
    const gustKmh = Math.round((cur.wind_gusts_10m || 0));
    const dirDeg = cur.wind_direction_10m;

    const subEl = $('#wind-sub');
    if (subEl) subEl.textContent = `${windKmh} km/j`;

    const dirEl = $('#wind-dir');
    if (dirEl) dirEl.textContent = windDirLabel(dirDeg);

    const gustEl = $('#wind-gust');
    if (gustEl) gustEl.textContent = gustKmh ? `${gustKmh} km/j` : '—';
  }

  function updateHumidityAccordion(weather) {
    const cur = weather.current;
    const hum = Math.round(cur.relative_humidity_2m || 0);
    const dew = cur.dew_point_2m !== undefined ? Math.round(cur.dew_point_2m) : null;

    const idx = findCurrentHourIndex(weather.hourly, weather.current.time);
    const recentPrecip = weather.hourly.precipitation.slice(idx, idx + 3).reduce((a, b) => a + b, 0);
    const soil = clamp(Math.round(hum * 0.75 + recentPrecip * 4), 10, 99);

    const subEl = $('#humidity-sub');
    if (subEl) subEl.textContent = `${hum}%`;

    const dewEl = $('#dew-point');
    if (dewEl) dewEl.textContent = dew !== null ? `${dew}°` : '—';

    const soilEl = $('#soil-value');
    if (soilEl) soilEl.textContent = `${soil}%`;

    const barEl = $('#soil-bar');
    if (barEl) {
      const color = soil > 85 ? '#EA4335' : soil > 70 ? '#FBBC04' : '#8AB4F8';
      barEl.style.width = soil + '%';
      barEl.style.background = color;
    }

    const noteEl = $('#soil-note');
    if (noteEl) {
      if (soil > 85) {
        noteEl.textContent = 'Tanah hampir jenuh — air hujan tidak terserap, limpasan permukaan meningkat drastis.';
      } else if (soil > 70) {
        noteEl.textContent = 'Tanah cukup lembap — waspadai genangan jika hujan deras berlanjut.';
      } else {
        noteEl.textContent = 'Tanah masih mampu menyerap air hujan dengan baik.';
      }
    }
  }

  /* ----------------------------------------------------------------
     16. RENDER: TMA CHART
     ---------------------------------------------------------------- */
  function updateChart(risk) {
    try {
      const canvas = document.getElementById('tmaChart');
      if (!canvas || !window.Chart) return;

      if (state.chart) {
        try { state.chart.destroy(); } catch {}
        state.chart = null;
      }

      const ctx = canvas.getContext('2d');
      const { labels, hulu, hilir } = generateTMA(risk);

      const gradHulu = ctx.createLinearGradient(0, 0, 0, 260);
      gradHulu.addColorStop(0, 'rgba(138,180,248,.42)');
      gradHulu.addColorStop(1, 'rgba(138,180,248,0)');

      const gradHilir = ctx.createLinearGradient(0, 0, 0, 260);
      gradHilir.addColorStop(0, 'rgba(251,188,4,.30)');
      gradHilir.addColorStop(1, 'rgba(251,188,4,0)');

      const threshold = (value, color, label) => ({
        label, data: new Array(labels.length).fill(value),
        borderColor: color, borderWidth: 1.2, borderDash: [5, 6],
        pointRadius: 0, pointHitRadius: 0, fill: false, tension: 0
      });

      state.chart = new Chart(ctx, {
        type: 'line',
        data: {
          labels,
          datasets: [
            { label: 'Hulu',  data: hulu,  borderColor: '#8AB4F8', backgroundColor: gradHulu,  borderWidth: 2.4, fill: true, tension: 0.4, pointRadius: 0, pointHoverRadius: 5, pointHoverBackgroundColor: '#8AB4F8', pointHoverBorderColor: '#121212', pointHoverBorderWidth: 2 },
            { label: 'Hilir', data: hilir, borderColor: '#FBBC04', backgroundColor: gradHilir, borderWidth: 2.4, fill: true, tension: 0.4, pointRadius: 0, pointHoverRadius: 5, pointHoverBackgroundColor: '#FBBC04', pointHoverBorderColor: '#121212', pointHoverBorderWidth: 2 },
            threshold(550, 'rgba(52,168,83,.75)', 'Siaga 3'),
            threshold(650, 'rgba(251,188,4,.75)', 'Siaga 2'),
            threshold(750, 'rgba(234,67,53,.75)', 'Siaga 1')
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          animation: { duration: 900, easing: 'easeOutQuart' },
          layout: { padding: { top: 6, right: 4, bottom: 0, left: 0 } },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: 'rgba(40,41,46,.97)',
              borderColor: 'rgba(255,255,255,.09)', borderWidth: 1,
              titleColor: '#E3E3E3', bodyColor: '#9AA0A6',
              titleFont: { size: 11, weight: '600' }, bodyFont: { size: 11 },
              padding: 10, cornerRadius: 10, displayColors: true,
              boxWidth: 8, boxHeight: 8, boxPadding: 4,
              callbacks: { label: (item) => ` ${item.dataset.label}: ${item.parsed.y} cm` }
            }
          },
          scales: {
            x: {
              grid: { display: false }, border: { display: false },
              ticks: { color: '#9AA0A6', font: { size: 9 }, maxRotation: 0, autoSkip: true, maxTicksLimit: 7 }
            },
            y: {
              grid: { color: 'rgba(255,255,255,.05)', drawTicks: false },
              border: { display: false },
              suggestedMin: 350, suggestedMax: 850,
              ticks: { color: '#9AA0A6', font: { size: 9 }, stepSize: 100, callback: (v) => v + ' cm', padding: 6 }
            }
          }
        }
      });
    } catch (e) { console.error('[TMA Chart]', e); }
  }

  /* ----------------------------------------------------------------
     17. MAP
     ---------------------------------------------------------------- */
  function initMap(lat, lon) {
    try {
      const el = document.getElementById('floodMap');
      if (!el || state.map) return;

      state.map = L.map(el, {
        zoomControl: true, attributionControl: true, scrollWheelZoom: true
      }).setView([lat, lon], 12);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, subdomains: 'abc',
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(state.map);

      state.mapLayers = {
        user:     L.layerGroup().addTo(state.map),
        zones:    L.layerGroup().addTo(state.map),
        sensors:  L.layerGroup().addTo(state.map),
        shelters: L.layerGroup().addTo(state.map)
      };

      $$('.filter-pill').forEach(pill => {
        pill.addEventListener('click', () => {
          $$('.filter-pill').forEach(p => p.classList.remove('active'));
          pill.classList.add('active');
          state.mapFilter = pill.dataset.filter;
          applyMapFilter();
        });
      });

      const recenter = document.getElementById('map-recenter');
      if (recenter) {
        recenter.addEventListener('click', () => {
          if (state.map) {
            state.map.setView([state.lat, state.lon], 14, { animate: true });
            toast('Peta dipusatkan ke lokasi Anda', 'accent');
          }
        });
      }
    } catch (e) { console.error('[Map init]', e); }
  }

  function applyMapFilter() {
    try {
      if (!state.map || !state.mapLayers) return;
      const { user, zones, sensors, shelters } = state.mapLayers;
      [user, zones, sensors, shelters].forEach(g => state.map.removeLayer(g));

      const f = state.mapFilter;
      user.addTo(state.map);

      if (f === 'all' || f === 'sensors') sensors.addTo(state.map);
      if (f === 'all' || f === 'zones') {
        if (f === 'zones' && zones.getLayers().length === 0) {
          toast('Tidak ada area tergenang di sekitar Anda', 'safe');
        }
        zones.addTo(state.map);
      }
      if (f === 'all' || f === 'shelters') shelters.addTo(state.map);
    } catch (e) { console.error('[Map filter]', e); }
  }

  function pinIcon(color) {
    return L.divIcon({
      className: '',
      html: `<div style="width:24px;height:24px;border-radius:50%;background:${color};border:2.5px solid rgba(255,255,255,.9);box-shadow:0 0 0 5px ${color}33, 0 4px 12px rgba(0,0,0,.55);"></div>`,
      iconSize: [24, 24], iconAnchor: [12, 12], popupAnchor: [0, -16]
    });
  }

  function shelterIcon() {
    return L.divIcon({
      className: '',
      html: `<div style="width:24px;height:24px;border-radius:6px;background:#8AB4F8;border:2.5px solid rgba(255,255,255,.9);display:grid;place-items:center;box-shadow:0 0 0 4px #8AB4F833,0 4px 12px rgba(0,0,0,.55)">
               <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#121212" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                 <path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>
               </svg>
             </div>`,
      iconSize: [24, 24], iconAnchor: [12, 12], popupAnchor: [0, -16]
    });
  }

  function updateMapMarkers(lat, lon, city, risk) {
    try {
      if (!state.map) initMap(lat, lon);
      if (!state.map || !state.mapLayers) return;

      const { user, zones, sensors, shelters } = state.mapLayers;
      user.clearLayers(); zones.clearLayers(); sensors.clearLayers(); shelters.clearLayers();

      const userLabel = state.locationSource === 'gps' ? 'Lokasi Anda' : city;
      const userMarker = L.marker([lat, lon], {
        icon: L.divIcon({
          className: '',
          html: `<div class="user-pulse"></div>`,
          iconSize: [20, 20], iconAnchor: [10, 10], popupAnchor: [0, -12]
        }),
        zIndexOffset: 1000
      });
      userMarker.bindPopup(`<div style="min-width:130px">
        <div style="font-weight:700;font-size:12px;margin-bottom:4px">${escapeHtml(userLabel)}</div>
        <div style="color:#9AA0A6;font-size:11px">Lat: ${lat.toFixed(4)}, Lon: ${lon.toFixed(4)}</div>
      </div>`);
      user.addLayer(userMarker);

      generateSensors(lat, lon, city || 'Lokal', risk).forEach(s => {
        const color = { safe: '#34A853', warn: '#FBBC04', danger: '#EA4335' }[s.status] || '#34A853';
        const m = L.marker([s.lat, s.lng], { icon: pinIcon(color) });
        m.bindPopup(`<div style="min-width:150px">
          <div style="font-weight:700;font-size:12px;margin-bottom:4px">${escapeHtml(s.name)}</div>
          <div style="color:#9AA0A6;font-size:11px">${escapeHtml(s.river)}</div>
          <div style="margin-top:6px;font-size:11px">TMA: <b style="color:${color}">${s.level} cm</b></div>
        </div>`);
        sensors.addLayer(m);
      });

      generateZones(lat, lon, risk).forEach(z => {
        const c = L.circle([z.lat, z.lng], {
          radius: z.radius, color: '#EA4335', weight: 1.4, opacity: 0.7,
          fillColor: '#EA4335', fillOpacity: 0.16, dashArray: '5 7'
        });
        c.bindPopup(`<div style="min-width:150px">
          <div style="font-weight:700;font-size:12px;margin-bottom:4px">${escapeHtml(z.name)}</div>
          <div style="color:#9AA0A6;font-size:11px">Area tergenang</div>
          <div style="margin-top:6px;font-size:11px">Kedalaman: <b style="color:#EA4335">${escapeHtml(z.depth)}</b></div>
        </div>`);
        zones.addLayer(c);
      });

      generateShelters(lat, lon, city || 'Lokal').forEach(s => {
        const m = L.marker([s.lat, s.lng], { icon: shelterIcon() });
        m.bindPopup(`<div style="min-width:140px">
          <div style="font-weight:700;font-size:12px;margin-bottom:4px">${escapeHtml(s.name)}</div>
          <div style="color:#8AB4F8;font-size:11px">Posko Evakuasi</div>
          <div style="margin-top:6px;font-size:11px">Kapasitas: <b>${s.cap} orang</b></div>
        </div>`);
        shelters.addLayer(m);
      });

      applyMapFilter();

      try {
        const bounds = L.latLngBounds([[lat, lon]]);
        Object.values(state.mapLayers).forEach(g => {
          g.eachLayer(layer => {
            if (layer.getLatLng) bounds.extend(layer.getLatLng());
            else if (layer.getBounds) bounds.extend(layer.getBounds());
          });
        });
        state.map.fitBounds(bounds, { padding: [30, 30], maxZoom: 14 });
      } catch {}

      setTimeout(() => { try { state.map.invalidateSize(); } catch {} }, 200);

      const mapLoc = document.getElementById('map-location');
      if (mapLoc) mapLoc.textContent = `Menampilkan area sekitar ${city}`;
    } catch (e) { console.error('[Map markers]', e); }
  }

  /* ----------------------------------------------------------------
     18. RENDER: CITIZEN REPORTS
     ---------------------------------------------------------------- */
  function renderFeed() {
    const feed = document.getElementById('report-feed');
    if (!feed) return;

    const initial = generateLocalReports(state.locationName, state.floodRisk);
    const merged = [...state.userReports, ...initial];

    function depthTone(d) {
      if (d === 'Dada+' || d === 'Pinggang') return 'danger';
      if (d === 'Lutut') return 'warn';
      return 'safe';
    }

    feed.innerHTML = merged.map(r => {
      const tone = depthTone(r.depth);
      return `<div class="report-item">
        <div class="report-top">
          <span class="report-loc">${escapeHtml(r.loc)}</span>
          <span class="report-time">${escapeHtml(r.time)}</span>
        </div>
        <div class="report-meta">
          <span class="tag ${tone}">${escapeHtml(r.depth)}</span>
          <span class="tag ${r.verified ? 'safe' : 'accent'}">${r.verified ? 'Terverifikasi' : 'Menunggu Verifikasi'}</span>
        </div>
        <p class="report-desc">${escapeHtml(r.desc)}</p>
      </div>`;
    }).join('');
  }

  /* ----------------------------------------------------------------
     19. LOAD FOR LOCATION
     ---------------------------------------------------------------- */
  function updateLocationLabels(name) {
    const homeLoc = document.getElementById('home-location');
    if (homeLoc) homeLoc.textContent = name;
    const wLoc = document.getElementById('weather-location');
    if (wLoc) wLoc.textContent = name;
  }

  async function loadForLocation(lat, lon, name, source, extra = {}) {
    const myToken = ++state.loadToken;
    state.lat = lat;
    state.lon = lon;
    state.locationName = name;
    state.locationSource = source;
    state.locationProvince = extra.province || '';

    updateLocationLabels(name);

    try {
      const weather = await fetchWeather(lat, lon);
      if (myToken !== state.loadToken) return;

      state.weather = weather;
      state.floodRisk = calculateFloodRisk(weather);

      updateBeranda(weather, state.floodRisk, name);
      updateWeatherPage(weather, state.floodRisk, name);
      updateChart(state.floodRisk);
      updateMapMarkers(lat, lon, name, state.floodRisk);
      renderFeed();
    } catch (e) {
      console.error('[LoadLocation]', e);
      toast('Gagal memuat data cuaca untuk ' + name, 'danger');
    }
  }

  /* ----------------------------------------------------------------
     20. GEOLOCATION
     ---------------------------------------------------------------- */
  function setGpsLoading(loading) {
    const btn = document.getElementById('gps-refresh');
    if (btn) btn.classList.toggle('loading', loading);
  }

  function detectUserLocation(showToast = true) {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        if (showToast) toast('GPS tidak didukung browser', 'warn');
        resolve(false);
        return;
      }
      if (state.gpsInFlight) { resolve(false); return; }
      state.gpsInFlight = true;
      setGpsLoading(true);

      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        state.gpsInFlight = false;
        setGpsLoading(false);
        resolve(ok);
      };

      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const lat = pos.coords.latitude;
            const lon = pos.coords.longitude;
            const geo = await reverseGeocode(lat, lon);
            await loadForLocation(lat, lon, geo.primary || 'Lokasi Anda', 'gps', geo);
            if (showToast) toast('Lokasi terdeteksi: ' + (geo.primary || 'GPS'), 'safe');
            finish(true);
          } catch (e) {
            console.error('[GPS handler]', e);
            finish(false);
          }
        },
        (err) => {
          const msg = err && err.code === 1
            ? 'Izin lokasi ditolak. Menggunakan lokasi default.'
            : 'Gagal mendapat GPS. Menggunakan lokasi default.';
          if (showToast) toast(msg, 'warn');
          finish(false);
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
      );

      setTimeout(() => finish(false), 12000);
    });
  }

  /* ----------------------------------------------------------------
     21. WEATHER SEARCH
     ---------------------------------------------------------------- */
  try {
    const searchInput = document.getElementById('city-search');
    const suggestions = document.getElementById('search-suggestions');

    if (searchInput && suggestions) {
      let currentResults = [];

      const renderResults = (results) => {
        currentResults = results || [];
        if (!currentResults.length) {
          suggestions.innerHTML = `<div style="padding:14px 16px;font-size:12px;color:var(--text-2)">Lokasi tidak ditemukan</div>`;
          suggestions.classList.add('open');
          return;
        }
        suggestions.innerHTML = currentResults.map((r, i) => {
          const region = [r.admin1, r.admin2].filter(Boolean).join(', ');
          return `<button type="button" class="search-suggestion" data-idx="${i}">
            <span class="sugg-avatar">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                <path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z"/>
                <circle cx="12" cy="10" r="2.6"/>
              </svg>
            </span>
            <span style="min-width:0">
              <span class="sugg-name">${escapeHtml(r.name)}</span>
              <span class="sugg-region">${escapeHtml(region || r.country || '')}</span>
            </span>
          </button>`;
        }).join('');

        suggestions.classList.add('open');
        $$('.search-suggestion', suggestions).forEach(btn => {
          btn.addEventListener('click', () => {
            const r = currentResults[Number(btn.dataset.idx)];
            if (!r) return;
            suggestions.classList.remove('open');
            searchInput.value = '';
            const label = r.name + (r.admin1 && r.admin1 !== r.name ? ', ' + r.admin1 : '');
            loadForLocation(r.latitude, r.longitude, label, 'search', {
              province: r.admin1, country: r.country
            });
            toast('Cuaca dimuat untuk ' + label, 'accent');
          });
        });
      };

      const doSearch = debounce(async (q) => {
        if (!q || q.length < 2) {
          suggestions.classList.remove('open');
          return;
        }
        const results = await searchCities(q);
        renderResults(results);
      }, 400);

      searchInput.addEventListener('input', (e) => doSearch(e.target.value.trim()));
      searchInput.addEventListener('focus', () => {
        if (searchInput.value.trim().length >= 2) doSearch(searchInput.value.trim());
      });
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') suggestions.classList.remove('open');
      });

      document.addEventListener('click', (e) => {
        if (!e.target.closest('.search-wrap')) suggestions.classList.remove('open');
      });
    }
  } catch (e) { console.error('[Search]', e); }

  /* ----------------------------------------------------------------
     22. GPS REFRESH BUTTON
     ---------------------------------------------------------------- */
  try {
    const gpsBtn = document.getElementById('gps-refresh');
    if (gpsBtn) {
      gpsBtn.addEventListener('click', () => detectUserLocation(true));
    }
  } catch (e) { console.error('[GPS btn]', e); }

  /* ----------------------------------------------------------------
     23. BOOT SEQUENCE
     ---------------------------------------------------------------- */
  (async function boot() {
    // 1) Load fallback (Jakarta) immediately so the UI is never blank
    await loadForLocation(
      DEFAULT_LOCATION.lat, DEFAULT_LOCATION.lon,
      DEFAULT_LOCATION.name, 'fallback'
    );

    // 2) Attempt GPS in the background without blocking
    setTimeout(() => detectUserLocation(false), 400);
  })().catch(e => console.error('[Boot]', e));

});
