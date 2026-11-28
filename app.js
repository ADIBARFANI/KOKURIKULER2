/* ================================================================
   SIRANA — app.js
   All logic wrapped in DOMContentLoaded + isolated try/catch blocks.
   ================================================================ */

document.addEventListener('DOMContentLoaded', () => {

  /* ----------------------------------------------------------------
     UTILITIES
     ---------------------------------------------------------------- */
  const $  = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function toast(msg, tone) {
    try {
      const colors = { accent: '#8AB4F8', safe: '#34A853', warn: '#FBBC04', danger: '#EA4335' };
      const el = document.createElement('div');
      el.style.cssText = 'position:fixed;left:50%;bottom:6.5rem;transform:translateX(-50%);z-index:200;'
        + 'padding:10px 16px;border-radius:999px;font-size:12px;font-weight:500;'
        + 'background:#28292E;color:#E3E3E3;border:1px solid rgba(255,255,255,.1);'
        + 'box-shadow:0 10px 30px rgba(0,0,0,.5);display:flex;align-items:center;gap:8px;';
      el.innerHTML =
        `<span style="width:7px;height:7px;border-radius:50%;background:${colors[tone] || colors.accent}"></span>${msg}`;
      document.body.appendChild(el);
      setTimeout(() => {
        el.style.transition = 'opacity .35s ease, transform .35s ease';
        el.style.opacity = '0';
        el.style.transform = 'translate(-50%, 8px)';
        setTimeout(() => el.remove(), 400);
      }, 2400);
    } catch (e) { console.error('[Toast]', e); }
  }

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
        void target.offsetWidth; // restart animation
        target.classList.add('active');
      }

      navButtons.forEach(b => {
        if (b.dataset.target === targetId) b.classList.add('active');
      });

      window.scrollTo({ top: 0, behavior: 'auto' });

      if (targetId === 'page-peta' && window.floodMap) {
        setTimeout(() => {
          try { window.floodMap.invalidateSize(); } catch (e) { console.error(e); }
        }, 200);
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
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: 'Asia/Jakarta'
        }).format(new Date());
        if (clockEl) clockEl.textContent = wib;
      } catch (err) {
        const d = new Date();
        if (clockEl) {
          clockEl.textContent =
            String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
        }
      }
    }
    tick();
    setInterval(tick, 1000);
  } catch (e) { console.error('[Clock]', e); }

  /* ----------------------------------------------------------------
     3. TMA CHART (Chart.js)
     ---------------------------------------------------------------- */
  try {
    const canvas = document.getElementById('tmaChart');
    if (canvas && window.Chart) {
      const ctx = canvas.getContext('2d');
      const labels = [];
      for (let i = 23; i >= 0; i--) {
        const d = new Date(Date.now() - i * 3600 * 1000);
        labels.push(String(d.getHours()).padStart(2, '0') + '.00');
      }

      const hulu = [568, 572, 580, 575, 590, 602, 598, 610, 625, 618, 632, 645,
                    640, 655, 668, 660, 675, 690, 685, 700, 712, 708, 718, 720];
      const hilir = [402, 408, 415, 410, 422, 430, 426, 438, 446, 441, 452, 460,
                     455, 466, 474, 468, 478, 486, 481, 492, 500, 496, 506, 514];

      const gradHulu = ctx.createLinearGradient(0, 0, 0, 260);
      gradHulu.addColorStop(0, 'rgba(138,180,248,.42)');
      gradHulu.addColorStop(1, 'rgba(138,180,248,0)');

      const gradHilir = ctx.createLinearGradient(0, 0, 0, 260);
      gradHilir.addColorStop(0, 'rgba(251,188,4,.30)');
      gradHilir.addColorStop(1, 'rgba(251,188,4,0)');

      const threshold = (value, color, label) => ({
        label,
        data: new Array(labels.length).fill(value),
        borderColor: color,
        borderWidth: 1.2,
        borderDash: [5, 6],
        pointRadius: 0,
        pointHitRadius: 0,
        fill: false,
        tension: 0
      });

      new Chart(ctx, {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label: 'Hulu',
              data: hulu,
              borderColor: '#8AB4F8',
              backgroundColor: gradHulu,
              borderWidth: 2.4,
              fill: true,
              tension: 0.4,
              pointRadius: 0,
              pointHoverRadius: 5,
              pointHoverBackgroundColor: '#8AB4F8',
              pointHoverBorderColor: '#121212',
              pointHoverBorderWidth: 2
            },
            {
              label: 'Hilir',
              data: hilir,
              borderColor: '#FBBC04',
              backgroundColor: gradHilir,
              borderWidth: 2.4,
              fill: true,
              tension: 0.4,
              pointRadius: 0,
              pointHoverRadius: 5,
              pointHoverBackgroundColor: '#FBBC04',
              pointHoverBorderColor: '#121212',
              pointHoverBorderWidth: 2
            },
            threshold(550, 'rgba(52,168,83,.75)', 'Siaga 3'),
            threshold(650, 'rgba(251,188,4,.75)', 'Siaga 2'),
            threshold(750, 'rgba(234,67,53,.75)', 'Siaga 1')
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          animation: { duration: 900, easing: 'easeOutQuart' },
          layout: { padding: { top: 6, right: 4, bottom: 0, left: 0 } },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: 'rgba(40,41,46,.97)',
              borderColor: 'rgba(255,255,255,.09)',
              borderWidth: 1,
              titleColor: '#E3E3E3',
              bodyColor: '#9AA0A6',
              titleFont: { size: 11, weight: '600' },
              bodyFont: { size: 11 },
              padding: 10,
              cornerRadius: 10,
              displayColors: true,
              boxWidth: 8,
              boxHeight: 8,
              boxPadding: 4,
              callbacks: {
                label: (item) => ` ${item.dataset.label}: ${item.parsed.y} cm`
              }
            }
          },
          scales: {
            x: {
              grid: { display: false },
              border: { display: false },
              ticks: {
                color: '#9AA0A6',
                font: { size: 9 },
                maxRotation: 0,
                autoSkip: true,
                maxTicksLimit: 7
              }
            },
            y: {
              grid: { color: 'rgba(255,255,255,.05)', drawTicks: false },
              border: { display: false },
              suggestedMin: 350,
              suggestedMax: 800,
              ticks: {
                color: '#9AA0A6',
                font: { size: 9 },
                stepSize: 100,
                callback: (v) => v + ' cm',
                padding: 6
              }
            }
          }
        }
      });
    }
  } catch (e) { console.error('[TMA Chart]', e); }

  /* ----------------------------------------------------------------
     4. FLOOD MAP (Leaflet.js)
     ---------------------------------------------------------------- */
  try {
    const mapEl = document.getElementById('floodMap');
    if (mapEl && window.L) {
      const map = L.map(mapEl, {
        zoomControl: true,
        attributionControl: true,
        scrollWheelZoom: true
      }).setView([-6.2088, 106.8456], 12);

      window.floodMap = map;

      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        maxZoom: 19,
        subdomains: 'abcd',
        attribution: '&copy; OpenStreetMap &copy; CARTO'
      }).addTo(map);

      const layerGroups = {
        zones:    L.layerGroup().addTo(map),
        sensors:  L.layerGroup().addTo(map),
        shelters: L.layerGroup().addTo(map)
      };

      const STATUS_COLOR = { safe: '#34A853', warn: '#FBBC04', danger: '#EA4335' };

      /* ---- Sensors ---- */
      const SENSORS = [
        { name: 'Pintu Air Manggarai', river: 'Ciliwung Hilir', lat: -6.2088, lng: 106.8480, level: 720, status: 'danger' },
        { name: 'Katulampa (Hulu)',    river: 'Ciliwung Hulu',  lat: -6.6350, lng: 106.8340, level: 690, status: 'danger' },
        { name: 'Depok (Pos TMA)',     river: 'Ciliwung Tengah',lat: -6.4025, lng: 106.7942, level: 585, status: 'warn' },
        { name: 'Kampung Melayu',      river: 'Ciliwung Hilir', lat: -6.2160, lng: 106.8580, level: 660, status: 'danger' },
        { name: 'Bukit Duri',          river: 'Ciliwung Hilir', lat: -6.2140, lng: 106.8500, level: 640, status: 'warn' },
        { name: 'Karet Pasar Baru',    river: 'Krukut',         lat: -6.1990, lng: 106.8260, level: 470, status: 'safe' },
        { name: 'Cipinang Melayu',     river: 'Sunter',         lat: -6.2200, lng: 106.8800, level: 505, status: 'safe' },
        { name: 'Grogol',              river: 'Grogol',         lat: -6.1660, lng: 106.7900, level: 545, status: 'warn' },
        { name: 'Rawa Jati',           river: 'Ciliwung Hilir', lat: -6.2300, lng: 106.8400, level: 615, status: 'warn' }
      ];

      function pinIcon(color) {
        return L.divIcon({
          className: '',
          html: `<div style="width:24px;height:24px;border-radius:50%;background:${color};border:2.5px solid rgba(255,255,255,.9);box-shadow:0 0 0 5px ${color}33, 0 4px 12px rgba(0,0,0,.55);"></div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
          popupAnchor: [0, -16]
        });
      }

      SENSORS.forEach(s => {
        const color = STATUS_COLOR[s.status] || STATUS_COLOR.safe;
        const marker = L.marker([s.lat, s.lng], { icon: pinIcon(color) });
        marker.bindPopup(
          `<div style="min-width:150px">
             <div style="font-weight:700;font-size:12px;margin-bottom:4px">${s.name}</div>
             <div style="color:#9AA0A6;font-size:11px">${s.river}</div>
             <div style="margin-top:6px;font-size:11px">TMA: <b style="color:${color}">${s.level} cm</b></div>
           </div>`
        );
        layerGroups.sensors.addLayer(marker);
      });

      /* ---- Flood zones ---- */
      const ZONES = [
        { name: 'Kel. Kampung Melayu', depth: '120 cm', lat: -6.2185, lng: 106.8595, radius: 780 },
        { name: 'Kel. Bukit Duri',     depth: '95 cm',  lat: -6.2125, lng: 106.8465, radius: 620 },
        { name: 'Kel. Rawa Jati',      depth: '70 cm',  lat: -6.2310, lng: 106.8390, radius: 540 },
        { name: 'Kel. Cawang',         depth: '45 cm',  lat: -6.2430, lng: 106.8700, radius: 480 },
        { name: 'Kel. Karet Tengsin',  depth: '30 cm',  lat: -6.1995, lng: 106.8240, radius: 400 }
      ];

      ZONES.forEach(z => {
        const circle = L.circle([z.lat, z.lng], {
          radius: z.radius,
          color: '#EA4335',
          weight: 1.4,
          opacity: 0.7,
          fillColor: '#EA4335',
          fillOpacity: 0.16,
          dashArray: '5 7'
        });
        circle.bindPopup(
          `<div style="min-width:150px">
             <div style="font-weight:700;font-size:12px;margin-bottom:4px">${z.name}</div>
             <div style="color:#9AA0A6;font-size:11px">Area tergenang</div>
             <div style="margin-top:6px;font-size:11px">Kedalaman air: <b style="color:#EA4335">${z.depth}</b></div>
           </div>`
        );
        layerGroups.zones.addLayer(circle);
      });

      /* ---- Shelters ---- */
      const SHELTERS = [
        { name: 'GOR Bulungan',      cap: 400, lat: -6.2440, lng: 106.8020 },
        { name: 'Gedung DPRD DKI',   cap: 650, lat: -6.1750, lng: 106.8270 },
        { name: 'Lapangan Banteng',  cap: 800, lat: -6.1700, lng: 106.8340 },
        { name: 'SMPN 8 Jakarta',    cap: 250, lat: -6.2205, lng: 106.8200 },
        { name: 'Balai RW 04 Tebet', cap: 180, lat: -6.2280, lng: 106.8580 }
      ];

      SHELTERS.forEach(s => {
        const marker = L.marker([s.lat, s.lng], {
          icon: L.divIcon({
            className: '',
            html: `<div style="width:24px;height:24px;border-radius:6px;background:#8AB4F8;border:2.5px solid rgba(255,255,255,.9);display:grid;place-items:center;box-shadow:0 0 0 4px #8AB4F833,0 4px 12px rgba(0,0,0,.55)">
                     <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#121212" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                       <path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>
                     </svg>
                   </div>`,
            iconSize: [24, 24],
            iconAnchor: [12, 12],
            popupAnchor: [0, -16]
          })
        });
        marker.bindPopup(
          `<div style="min-width:140px">
             <div style="font-weight:700;font-size:12px;margin-bottom:4px">${s.name}</div>
             <div style="color:#8AB4F8;font-size:11px">Posko Evakuasi</div>
             <div style="margin-top:6px;font-size:11px">Kapasitas: <b>${s.cap} orang</b></div>
           </div>`
        );
        layerGroups.shelters.addLayer(marker);
      });

      /* ---- Filter pills ---- */
      const filterPills = $$('.filter-pill');
      filterPills.forEach(pill => {
        pill.addEventListener('click', () => {
          filterPills.forEach(p => p.classList.remove('active'));
          pill.classList.add('active');
          const filter = pill.dataset.filter;

          Object.values(layerGroups).forEach(g => map.removeLayer(g));

          if (filter === 'all') {
            layerGroups.zones.addTo(map);
            layerGroups.sensors.addTo(map);
            layerGroups.shelters.addTo(map);
          } else if (filter === 'zones') {
            layerGroups.zones.addTo(map);
          } else if (filter === 'sensors') {
            layerGroups.sensors.addTo(map);
          } else if (filter === 'shelters') {
            layerGroups.shelters.addTo(map);
          }
        });
      });

      setTimeout(() => { try { map.invalidateSize(); } catch (e) {} }, 300);
    }
  } catch (e) { console.error('[Flood Map]', e); }

  /* ----------------------------------------------------------------
     5. WEATHER INTERACTIVITY
     ---------------------------------------------------------------- */
  try {
    const DAY_NAMES = ['Sab', 'Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum'];
    const HOURLY_LABELS = ['Sekarang', '07.00', '08.00', '09.00', '10.00', '11.00'];
    const HOURLY_OFFSETS = [0, 1, 2, 2, 1, 1];

    const CITIES = [
      {
        name: 'Jakarta Pusat', region: 'DKI Jakarta',
        temp: 24, feels: 26, cond: 'Berawan',
        hourlyIcons: ['cloud', 'cloud', 'rain', 'rain', 'thunder', 'rain'],
        dailyIcons: ['thunder', 'rain', 'rain', 'cloud', 'partly', 'rain', 'thunder'],
        hi: [30, 29, 31, 32, 31, 30, 29],
        lo: [23, 23, 24, 24, 23, 22, 23]
      },
      {
        name: 'Bogor', region: 'Jawa Barat • DAS Hulu',
        temp: 21, feels: 22, cond: 'Hujan Ringan',
        hourlyIcons: ['rain', 'rain', 'thunder', 'thunder', 'rain', 'rain'],
        dailyIcons: ['thunder', 'thunder', 'rain', 'rain', 'cloud', 'rain', 'thunder'],
        hi: [26, 25, 27, 28, 27, 26, 25],
        lo: [19, 19, 20, 20, 19, 19, 20]
      },
      {
        name: 'Depok', region: 'Jawa Barat • DAS Tengah',
        temp: 23, feels: 25, cond: 'Berawan Tebal',
        hourlyIcons: ['cloud', 'cloud', 'rain', 'rain', 'rain', 'cloud'],
        dailyIcons: ['rain', 'thunder', 'rain', 'cloud', 'partly', 'rain', 'rain'],
        hi: [29, 28, 30, 31, 30, 29, 28],
        lo: [22, 22, 23, 23, 22, 22, 22]
      },
      {
        name: 'Bekasi', region: 'Jawa Barat',
        temp: 26, feels: 28, cond: 'Cerah Berawan',
        hourlyIcons: ['partly', 'partly', 'cloud', 'rain', 'cloud', 'partly'],
        dailyIcons: ['partly', 'cloud', 'rain', 'partly', 'partly', 'cloud', 'rain'],
        hi: [32, 31, 33, 33, 32, 31, 31],
        lo: [24, 24, 25, 25, 24, 24, 24]
      },
      {
        name: 'Bandung', region: 'Jawa Barat',
        temp: 20, feels: 21, cond: 'Hujan Sedang',
        hourlyIcons: ['rain', 'rain', 'rain', 'thunder', 'rain', 'rain'],
        dailyIcons: ['rain', 'rain', 'thunder', 'rain', 'cloud', 'rain', 'rain'],
        hi: [25, 24, 26, 27, 26, 25, 24],
        lo: [18, 18, 19, 19, 18, 18, 19]
      },
      {
        name: 'Tangerang', region: 'Banten',
        temp: 25, feels: 27, cond: 'Berawan',
        hourlyIcons: ['cloud', 'cloud', 'cloud', 'rain', 'rain', 'cloud'],
        dailyIcons: ['cloud', 'rain', 'rain', 'partly', 'cloud', 'rain', 'thunder'],
        hi: [31, 30, 32, 32, 31, 30, 30],
        lo: [23, 23, 24, 24, 23, 23, 23]
      }
    ];

    let currentCity = CITIES[0];
    let selectedDayIdx = 0;

    /* ---------- SVG icon factory ---------- */
    function iconSVG(type) {
      const cloudBase = (y) =>
        `<path d="M6.6 ${15.4 + (y || 0)}a4 4 0 0 1-.4-7.97 5.5 5.5 0 0 1 10.62-1.1A3.75 3.75 0 0 1 17.5 ${15.4 + (y || 0)}h-10.9Z" fill="#B7BEC7"/>`;

      const shapes = {
        sun: `<circle cx="12" cy="12" r="4.4" fill="#FBBC04"/><g stroke="#FBBC04" stroke-width="1.7" stroke-linecap="round"><path d="M12 2.6v2.1M12 19.3v2.1M2.6 12h2.1M19.3 12h2.1M5.4 5.4l1.5 1.5M17.1 17.1l1.5 1.5M18.6 5.4l-1.5 1.5M6.9 17.1l-1.5 1.5"/></g>`,
        partly: `<circle cx="9" cy="9" r="3.4" fill="#FBBC04"/><g stroke="#FBBC04" stroke-width="1.4" stroke-linecap="round"><path d="M9 2.6v1.7M2.6 9h1.7M4.4 4.4l1.2 1.2M13.6 4.4l-1.2 1.2"/></g><path d="M9.4 18.4a3.5 3.5 0 0 1-.35-6.98 4.8 4.8 0 0 1 9.28-.96A3.28 3.28 0 0 1 18 18.4H9.4Z" fill="#C9CFD6"/>`,
        cloud: cloudBase(),
        rain: `${cloudBase(-2.2)}<g stroke="#8AB4F8" stroke-width="1.9" stroke-linecap="round"><path d="M8 16.6v2.6M12 16.6v2.6M16 16.6v2.6"/></g>`,
        thunder: `${cloudBase(-2.6)}<path d="M13.1 14.4 9.7 19h2.4l-.9 3.4 4-4.7h-2.5l.4-3.3Z" fill="#FBBC04"/>`
      };

      return `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">${shapes[type] || shapes.cloud}</svg>`;
    }

    /* ---------- Hourly strip ---------- */
    function renderHourly(city, dayIdx) {
      const strip = $('.hourly-strip');
      if (!strip) return;

      strip.innerHTML = HOURLY_LABELS.map((label, i) => {
        const icon = city.hourlyIcons[(i + dayIdx) % city.hourlyIcons.length];
        const t = city.temp + HOURLY_OFFSETS[i] + (dayIdx % 2);
        const isNow = i === 0;
        return `
          <div class="hourly-item ${isNow ? 'now' : ''}">
            <span class="h-temp">${t}°</span>
            <span class="h-icon">${iconSVG(icon)}</span>
            <span class="h-label">${label}</span>
          </div>`;
      }).join('');
    }

    /* ---------- Daily cards ---------- */
    function renderDaily(city) {
      const strip = $('#daily-forecast');
      if (!strip) return;

      strip.innerHTML = DAY_NAMES.map((day, i) => {
        const active = i === selectedDayIdx;
        return `
          <button type="button" data-day="${i}" class="day-card ${active ? 'active' : ''}">
            <span class="day-name">${day}</span>
            <span class="day-icon">${iconSVG(city.dailyIcons[i])}</span>
            <span class="day-temp">${city.hi[i]}°<span class="lo">/${city.lo[i]}°</span></span>
          </button>`;
      }).join('');

      $$('.day-card', strip).forEach(card => {
        card.addEventListener('click', () => {
          selectedDayIdx = Number(card.dataset.day);
          renderDaily(currentCity);
          updateDayDetail(currentCity, selectedDayIdx);
          renderHourly(currentCity, selectedDayIdx);
        });
      });
    }

    function updateDayDetail(city, dayIdx) {
      const detailEl = $('#day-detail');
      if (!detailEl) return;
      const condMap = {
        thunder: 'Badai petir', rain: 'Hujan',
        cloud: 'Berawan', partly: 'Cerah berawan', sun: 'Cerah'
      };
      detailEl.innerHTML =
        `<strong>${DAY_NAMES[dayIdx]}</strong> · ${condMap[city.dailyIcons[dayIdx]]} · ` +
        `${city.hi[dayIdx]}° / ${city.lo[dayIdx]}°`;
    }

    /* ---------- Render whole city ---------- */
    function renderCity(city) {
      currentCity = city;
      selectedDayIdx = 0;

      const locEl = $('#weather-location');
      if (locEl) locEl.textContent = city.name + ' • ' + city.region;

      const tempEl = $('#cur-temp');
      if (tempEl) tempEl.textContent = city.temp;

      const feelsEl = $('#cur-feels');
      if (feelsEl) feelsEl.textContent = city.feels;

      const condEl = $('#cur-cond');
      if (condEl) condEl.textContent = city.cond;

      renderDaily(city);
      renderHourly(city, 0);
      updateDayDetail(city, 0);
    }

    /* ---------- Search ---------- */
    const searchInput = $('#city-search');
    const suggestions = $('#search-suggestions');

    if (searchInput && suggestions) {
      const showSuggestions = (query) => {
        const q = query.trim().toLowerCase();
        const matches = CITIES.filter(c =>
          !q || c.name.toLowerCase().includes(q) || c.region.toLowerCase().includes(q)
        );

        if (!matches.length) {
          suggestions.innerHTML =
            `<div style="padding:14px 16px;font-size:12px;color:#9AA0A6">Lokasi tidak ditemukan</div>`;
          suggestions.classList.add('open');
          return;
        }

        suggestions.innerHTML = matches.map(c => `
          <button type="button" class="search-suggestion" data-city="${c.name}">
            <span class="sugg-avatar">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                <path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z"/>
                <circle cx="12" cy="10" r="2.6"/>
              </svg>
            </span>
            <span>
              <span class="sugg-name">${c.name}</span>
              <span class="sugg-region">${c.region}</span>
            </span>
            <span class="sugg-temp">${c.temp}°</span>
          </button>`).join('');

        suggestions.classList.add('open');

        $$('.search-suggestion', suggestions).forEach(btn => {
          btn.addEventListener('click', () => {
            const city = CITIES.find(c => c.name === btn.dataset.city);
            if (city) {
              renderCity(city);
              searchInput.value = '';
              suggestions.classList.remove('open');
              toast('Cuaca ' + city.name + ' dimuat', 'accent');
            }
          });
        });
      };

      searchInput.addEventListener('focus', () => showSuggestions(searchInput.value));
      searchInput.addEventListener('input', () => showSuggestions(searchInput.value));
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') suggestions.classList.remove('open');
      });

      document.addEventListener('click', (e) => {
        if (!e.target.closest('.search-wrap')) {
          suggestions.classList.remove('open');
        }
      });
    }

    /* ---------- Accordions ---------- */
    $$('.acc-header').forEach(header => {
      header.addEventListener('click', () => {
        const acc = header.closest('.acc');
        if (!acc) return;
        const wasOpen = acc.classList.contains('open');
        $$('.acc').forEach(a => a.classList.remove('open'));
        if (!wasOpen) acc.classList.add('open');
      });
    });

    /* ---------- Initial render ---------- */
    renderDaily(currentCity);
    renderHourly(currentCity, 0);
    updateDayDetail(currentCity, 0);

  } catch (e) { console.error('[Weather]', e); }

  /* ----------------------------------------------------------------
     6. CITIZEN REPORT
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

    /* ---- GPS ---- */
    const gpsBtn = $('#gps-btn');
    const locInput = $('#report-location');
    if (gpsBtn && locInput) {
      gpsBtn.addEventListener('click', () => {
        if (!navigator.geolocation) {
          toast('Geolokasi tidak didukung', 'warn');
          return;
        }
        const prevHtml = gpsBtn.innerHTML;
        gpsBtn.textContent = '...';
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const lat = pos.coords.latitude.toFixed(4);
            const lng = pos.coords.longitude.toFixed(4);
            locInput.value = `Lokasi GPS (${lat}, ${lng})`;
            gpsBtn.innerHTML = prevHtml;
            toast('Lokasi GPS terdeteksi', 'safe');
          },
          () => {
            gpsBtn.innerHTML = prevHtml;
            toast('Gagal mendapat lokasi GPS', 'danger');
          },
          { timeout: 8000 }
        );
      });
    }

    /* ---- Photo preview ---- */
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

    /* ---- Feed ---- */
    const feed = $('#report-feed');

    const initialReports = [
      { loc: 'Jl. Kampung Melayu Kecil', depth: 'Pinggang', desc: 'Air deras, kendaraan roda dua tidak bisa melintas.', time: '5 menit lalu', verified: true },
      { loc: 'Jl. Bukit Duri Raya',      depth: 'Lutut',    desc: 'Genangan mulai memasuki halaman rumah warga.', time: '18 menit lalu', verified: true },
      { loc: 'Jl. Tebet Barat Dalam',    depth: 'Mata Kaki',desc: 'Genangan setempat, masih dapat dilalui kendaraan.', time: '32 menit lalu', verified: false },
      { loc: 'Jl. Rawa Jati Timur',      depth: 'Pinggang', desc: 'Warga mulai mengungsi ke posko RW setempat.', time: '1 jam lalu', verified: true }
    ];

    function depthTone(depth) {
      if (depth === 'Dada+' || depth === 'Pinggang') return 'danger';
      if (depth === 'Lutut') return 'warn';
      return 'safe';
    }

    function buildReportEl(report) {
      const el = document.createElement('div');
      el.className = 'report-item';
      const tone = depthTone(report.depth);
      el.innerHTML =
        `<div class="report-top">
           <span class="report-loc">${report.loc}</span>
           <span class="report-time">${report.time}</span>
         </div>
         <div class="report-meta">
           <span class="tag ${tone}">${report.depth}</span>
           <span class="tag ${report.verified ? 'safe' : 'accent'}">${report.verified ? 'Terverifikasi' : 'Menunggu Verifikasi'}</span>
         </div>
         <p class="report-desc">${report.desc}</p>`;
      return el;
    }

    if (feed) {
      initialReports.slice().reverse().forEach(r => feed.prepend(buildReportEl(r)));
    }

    const submitBtn = $('#submit-report');
    if (submitBtn && feed) {
      submitBtn.addEventListener('click', () => {
        const loc = locInput ? locInput.value.trim() : '';
        const descEl = $('#report-desc');
        const desc = descEl ? descEl.value.trim() : '';

        if (!loc) { toast('Isi lokasi terlebih dahulu', 'warn'); return; }
        if (!selectedDepth) { toast('Pilih ketinggian air', 'warn'); return; }

        feed.prepend(buildReportEl({
          loc,
          depth: selectedDepth,
          desc: desc || 'Laporan warga tanpa deskripsi tambahan.',
          time: 'Baru saja',
          verified: false
        }));

        // Reset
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
  } catch (e) { console.error('[Report]', e); }

  /* ----------------------------------------------------------------
     7. CHECKLIST + PROTOCOL TABS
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

    let state = {};
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) state = JSON.parse(raw) || {};
    } catch (err) { console.error(err); }

    if (container) {
      if (totalEl) totalEl.textContent = CHECKLIST_ITEMS.length;

      function render() {
        container.innerHTML = CHECKLIST_ITEMS.map(item => {
          const done = !!state[item.id];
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
            state[id] = !state[id];
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
            render();
            updateProgress();
          });
        });
      }

      function updateProgress() {
        const total = CHECKLIST_ITEMS.length;
        const done = CHECKLIST_ITEMS.filter(i => state[i.id]).length;
        const pct = Math.round((done / total) * 100);
        if (countEl) countEl.textContent = done;
        if (percentEl) percentEl.textContent = pct + '%';
        if (barEl) barEl.style.width = pct + '%';
      }

      render();
      updateProgress();
    }

    /* ---- Protocol tabs ---- */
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

});
