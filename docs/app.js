/**
 * Garissa Adaptation Atlas & Shirika Plan Sovereign Integration Portal
 * Loads verified PII-redacted GeoJSON layers + Python scikit-learn ML & ERA5 intelligence.
 */

const I18N = {
  en: {
    brand_title: "Garissa Adaptation Atlas & Shirika Sovereign Hub",
    brand_sub: "Agentic GeoAI • Merti Aquifer ML • GISEDP & CIDP III • Af-Soomaali Civic Intelligence",
    tab_atlas: "🗺️ Adaptation Atlas & Simulator",
    tab_aquifer: "💧 Merti Aquifer & Water ML",
    tab_land: "🌳 Deforestation, Land & Climate",
    tab_culture: "🌿 Somali Culture, Faith & AI",
    tab_shirika: "🤝 Shirika, REACH 2026 & Hope",
    tab_agents: "🤖 Agentic GeoAI & GRM",
    hero_title: "From Aid to Sovereign Integration: Garissa Adaptation Atlas",
    hero_desc:
      "A factual, community-consumable GeoAI platform uniting 190 field-surveyed Garissa boreholes, 325 water pans, 31 years of Copernicus ERA5 satellite climate records (1995–2025), June 2026 REACH MSNA evidence, and Somali indigenous knowledge to guide climate-resilient investments across Garissa's 7 host sub-counties and 4 Dadaab refugee hubs.",
    kpi_pop: "Dadaab Refugee Hub (June 2026)",
    kpi_bh: "Field Boreholes Analyzed",
    kpi_diesel: "Diesel-Only Boreholes",
    kpi_warm: "Observed ERA5 Warming",
    kpi_prosopis: "Invasive Prosopis (Mathenge)",
    kpi_duksi: "Duksi / Madrassa Reach",
    map_title: "Garissa County & Dadaab Multi-Hazard Hybrid GIS Map",
    sim_title: "CGIAR-Inspired Garissa Adaptation Investment Simulator",
    culture_hero_title: "Culture, Faith & Af-Soomaali: The Heart of Community Adoption",
  },
  so: {
    brand_title: "Khariidadda La-qabsiga Garissa & Qorshaha Shirika",
    brand_sub: "GeoAI Madax-bannaan • Biyaha Merti ML • GISEDP & CIDP III • Caqliga Bulshada Af-Soomaali",
    tab_atlas: "🗺️ Khariidadda & Jilitaanka",
    tab_aquifer: "💧 Biyaha Merti & Ceelasha",
    tab_land: "🌳 Xaalufka, Dhulka & Cimilada",
    tab_culture: "🌿 Dhaqanka, Diinta & Af-Soomaali",
    tab_shirika: "🤝 Shirika, REACH 2026 & Rajo",
    tab_agents: "🤖 Kaaliyaha AI & Cabashada (GRM)",
    hero_title: "Ka-guuridda Gargaarka una Guuridda Is-ku-filnaansho: Khariidadda Garissa",
    hero_desc:
      "Madal cilmiyeed xaqiiqo ku dhisan oo mideynaysa 190 ceel oo Garissa ah, 325 balliyo biyood, 31 sano oo xogta cimilada dayax-gacmeedka ERA5 (1995–2025), xogta REACH June 2026, iyo aqoonta dhaqameed ee Soomaalida si loo hago maalgashiga 7-da degmo ee Garissa iyo 4-ta xero ee Dhadhaab.",
    kpi_pop: "Qaxootiga Dhadhaab (Juun 2026)",
    kpi_bh: "Ceelasha La Falanqeeyay",
    kpi_diesel: "Ceelasha Naafada/Matoorrada",
    kpi_warm: "Kuleylka Cimilada ERA5",
    kpi_prosopis: "Geedka Garangara / Mathenge",
    kpi_duksi: "Ardayda Dugsiga Quraanka / Madrasada",
    map_title: "Khariidadda Isku-dhafka ah ee Garissa & Dhadhaab (Satellite + OSM)",
    sim_title: "Jilitaanka Maalgashiga La-qabsiga Cimilada (GISEDP & Shirika)",
    culture_hero_title: "Dhaqanka, Diinta Islaamka & Af-Soomaaliga: Wadnaha Horumarka Bulshada",
  },
};

let currentLang = "en";
let atlasData = null;
let manifestData = null;
let mapInstance = null;
let activePersona = "aquifer";
const mapLayers = {};
const charts = {};

async function loadJSON(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Failed to load ${path}`);
  return res.json();
}

function initTabs() {
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  const panels = Array.from(document.querySelectorAll('[role="tabpanel"]'));

  function selectTab(tab) {
    tabs.forEach((t) => t.setAttribute("aria-selected", String(t === tab)));
    panels.forEach((p) => {
      const match = p.id === tab.dataset.panel;
      p.hidden = !match;
      if (match) p.setAttribute("tabindex", "0");
      else p.removeAttribute("tabindex");
    });
    tab.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (tab.dataset.panel === "panel-atlas" && mapInstance) {
      setTimeout(() => mapInstance.invalidateSize(), 120);
    }
  }

  tabs.forEach((tab, idx) => {
    tab.addEventListener("click", () => selectTab(tab));
    tab.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        const next = tabs[(idx + 1) % tabs.length];
        next.focus();
        selectTab(next);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
        prev.focus();
        selectTab(prev);
      }
    });
  });
}

function initLanguageToggle() {
  const btn = document.getElementById("lang-toggle");
  const lbl = document.getElementById("lang-label");
  btn.addEventListener("click", () => {
    currentLang = currentLang === "en" ? "so" : "en";
    lbl.textContent = currentLang === "en" ? "Af-Soomaali" : "English";
    const dict = I18N[currentLang];
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.dataset.i18n;
      if (dict[key]) el.textContent = dict[key];
    });
  });
}

function initDialogs() {
  // Light-dismiss fallback for browsers lacking closedBy (Modern Web Guidance)
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const outside = (e, d) => {
      const r = d.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    document.querySelectorAll('dialog[closedby="any"]').forEach((d) => {
      let downOut = false;
      d.addEventListener("pointerdown", (e) => (downOut = outside(e, d)));
      d.addEventListener("pointerup", (e) => {
        if (downOut && outside(e, d)) d.close();
      });
    });
  }

  const gemDialog = document.getElementById("gemini-dialog");
  const aifodDialog = document.getElementById("aifod-dialog");
  document.getElementById("open-gemini-btn").addEventListener("click", () => {
    document.getElementById("gemini-key-input").value = sessionStorage.getItem("GARISSA_GEMINI_KEY") || "";
    gemDialog.showModal();
  });
  document.getElementById("open-aifod-btn").addEventListener("click", () => aifodDialog.showModal());

  document.getElementById("clear-gemini-btn").addEventListener("click", () => {
    sessionStorage.removeItem("GARISSA_GEMINI_KEY");
    document.getElementById("gemini-key-input").value = "";
    updateGeminiBadge();
    gemDialog.close();
  });

  gemDialog.addEventListener("close", () => {
    if (gemDialog.returnValue === "save") {
      const key = document.getElementById("gemini-key-input").value.trim();
      const model = document.getElementById("gemini-model-select").value;
      if (key) {
        sessionStorage.setItem("GARISSA_GEMINI_KEY", key);
        sessionStorage.setItem("GARISSA_GEMINI_MODEL", model);
      }
      updateGeminiBadge();
    }
    gemDialog.returnValue = "";
  });

  document.getElementById("copy-aifod-btn").addEventListener("click", () => {
    const text = aifodDialog.querySelector("div").innerText;
    navigator.clipboard.writeText(text);
    document.getElementById("copy-aifod-btn").textContent = "✅ Copied!";
    setTimeout(() => (document.getElementById("copy-aifod-btn").textContent = "📋 Copy Brief"), 2000);
  });

  updateGeminiBadge();
}

function updateGeminiBadge() {
  const hasKey = Boolean(sessionStorage.getItem("GARISSA_GEMINI_KEY"));
  const dot = document.getElementById("gemini-dot");
  const lbl = document.getElementById("gemini-btn-label");
  const badge = document.getElementById("agent-mode-badge");
  dot.classList.toggle("offline", !hasKey);
  lbl.textContent = hasKey ? "Gemini API: Connected" : "Gemini API: Offline Mode";
  if (badge) badge.textContent = hasKey ? "Live Gemini API Active" : "Offline Factual Mode Active";
}

function setInspector(html) {
  document.getElementById("feature-inspector").innerHTML = html;
}

async function initMap() {
  mapInstance = L.map("atlas-map", { center: [-0.25, 40.05], zoom: 8, preferCanvas: true });

  // Basemaps: Satellite Hybrid, OpenStreetMap, Carto Voyager, Esri Topo
  const esriSat = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    { attribution: "Esri World Imagery" }
  );
  const esriLabels = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
    { attribution: "Esri Labels" }
  );
  const hybridGroup = L.layerGroup([esriSat, esriLabels]).addTo(mapInstance);

  const osm = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors",
  });
  const voyager = L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
    attribution: "&copy; CARTO &copy; OSM",
  });

  L.control.layers(
    {
      "🛰️ Satellite Hybrid": hybridGroup,
      "🗺️ OpenStreetMap": osm,
      "🌤️ Clean Civic Basemap": voyager,
    },
    {},
    { position: "topright" }
  ).addTo(mapInstance);

  // Build priority lookup for subcounties
  const prioByName = {};
  atlasData.adaptation_priority_units.forEach((u) => (prioByName[u.name] = u));

  const [scGeo, campsGeo, bhGeo, rivGeo, floodGeo, wpGeo, mosqGeo, wildGeo] = await Promise.all([
    loadJSON("data/gis/garissa_subcounties.geojson"),
    loadJSON("data/gis/dadaab_camps.geojson"),
    loadJSON("data/gis/garissa_boreholes_clean.geojson"),
    loadJSON("data/gis/garissa_rivers.geojson"),
    loadJSON("data/gis/garissa_flood_extreme.geojson"),
    loadJSON("data/gis/garissa_water_pans.geojson"),
    loadJSON("data/gis/garissa_mosques.geojson"),
    loadJSON("data/gis/garissa_wildlife.geojson"),
  ]);

  // 1. Subcounties
  mapLayers.subcounties = L.geoJSON(scGeo, {
    style: (f) => {
      const u = prioByName[f.properties.sub_county];
      const idx = u ? u.adaptation_priority_index : 55;
      const fill = idx >= 68 ? "#d97706" : idx >= 58 ? "#0f766e" : "#0284c7";
      return { color: "#ffffff", weight: 2, fillColor: fill, fillOpacity: 0.24 };
    },
    onEachFeature: (f, layer) => {
      const p = f.properties;
      const u = prioByName[p.sub_county] || {};
      layer.on("click", () => {
        setInspector(`
          <strong>🏛️ ${p.sub_county} Sub-County</strong>
          <div style="margin-top:0.4rem;display:grid;gap:0.25rem;">
            <div><strong>Population:</strong> ${(p.population || 0).toLocaleString()}</div>
            <div><strong>Poverty / Food Poverty:</strong> ${p.poverty_rate_pct}% / ${p.food_poverty_pct}%</div>
            <div><strong>Child Wasting:</strong> ${p.wasting_rate_pct}%</div>
            <div><strong>Flood Exposed Pop:</strong> ${(p.population_exposed_flood || 0).toLocaleString()}</div>
            <div><strong>Invasive Prosopis:</strong> ${p.prosopis_invasive_km2} km²</div>
            <div><strong>Dominant Clans:</strong> ${p.dominant_clans || "N/A"}</div>
            <div><strong>ML Adaptation Index:</strong> <span class="tag ml">${u.adaptation_priority_index || "N/A"} / 100</span></div>
            <div style="font-size:0.76rem;color:var(--teal-700);margin-top:0.2rem;">${u.investment_tier || ""}</div>
          </div>
        `);
      });
    },
  }).addTo(mapInstance);

  // 2. Dadaab Camps
  mapLayers.camps = L.geoJSON(campsGeo, {
    style: { color: "#dc2626", weight: 2.5, fillColor: "#ef4444", fillOpacity: 0.42 },
    onEachFeature: (f, layer) => {
      const p = f.properties;
      layer.bindTooltip(`🏕️ ${p.camp_name} Camp`, { sticky: true });
      layer.on("click", () => {
        setInspector(`
          <strong>🏕️ Dadaab — ${p.camp_name} Refugee Hub</strong>
          <div style="margin-top:0.4rem;display:grid;gap:0.25rem;">
            <div><strong>Shirika Status:</strong> Transitioning to Integrated Municipality (2025–2035)</div>
            <div><strong>Flood Risk:</strong> <span class="tag alert">${p.flood_risk}</span> (${p.distance_to_flood_km} km to flood zone)</div>
            <div><strong>Nearest Borehole:</strong> ${p.nearest_borehole} (${p.dist_nearest_bh_km} km)</div>
            <div><strong>REACH 2026 WASH:</strong> 10.6 L/p/d; 70% &gt;30 min walk; 88% no handwashing</div>
            <div><strong>REACH 2026 Energy:</strong> 99% woodfuel; 66% avoid firewood routes</div>
          </div>
        `);
      });
    },
  }).addTo(mapInstance);

  // 3. Boreholes (ML Risk colored)
  mapLayers.boreholes = L.geoJSON(bhGeo, {
    pointToLayer: (f, latlng) => {
      const p = f.properties;
      const color =
        p.status === "Non-Functional"
          ? "#dc2626"
          : p.power_type === "Diesel Generator"
          ? "#f59e0b"
          : p.power_type.includes("Solar")
          ? "#10b981"
          : "#0284c7";
      return L.circleMarker(latlng, {
        radius: p.solarization_priority >= 55 ? 6.5 : 4.5,
        fillColor: color,
        color: "#ffffff",
        weight: 1.2,
        fillOpacity: 0.9,
      });
    },
    onEachFeature: (f, layer) => {
      const p = f.properties;
      layer.on("click", () => {
        setInspector(`
          <strong>💧 ${p.village} Borehole</strong>
          <div style="margin-top:0.4rem;display:grid;gap:0.22rem;">
            <div><strong>Location:</strong> ${p.ward ? p.ward + ", " : ""}${p.sub_county}</div>
            <div><strong>Status:</strong> ${p.status} • <strong>Power:</strong> ${p.power_type}</div>
            <div><strong>Depth / Yield:</strong> ${p.depth_m ?? "N/A"} m / ${p.yield_m3_hr ?? "N/A"} m³/hr</div>
            <div><strong>Served:</strong> ${p.hh_served.toLocaleString()} HHs • ${p.camels_day.toLocaleString()} camels/day</div>
            <div><strong>ML Failure Risk:</strong> <span class="tag ml">${p.ml_failure_risk_pct}%</span></div>
            <div><strong>Solarization Priority:</strong> <strong>${p.solarization_priority} / 100</strong></div>
            ${p.notes ? `<div style="font-size:0.75rem;color:var(--text-muted);">Note: ${p.notes}</div>` : ""}
          </div>
        `);
      });
    },
  }).addTo(mapInstance);

  // 4. Rivers
  mapLayers.rivers = L.geoJSON(rivGeo, {
    style: { color: "#38bdf8", weight: 1.8, opacity: 0.85 },
  }).addTo(mapInstance);

  // 5. Extreme Flood
  mapLayers.flood = L.geoJSON(floodGeo, {
    style: { color: "#f59e0b", weight: 1, fillColor: "#f97316", fillOpacity: 0.35 },
  });

  // 6. Water Pans
  mapLayers.waterpans = L.geoJSON(wpGeo, {
    pointToLayer: (f, latlng) =>
      L.circleMarker(latlng, { radius: 3.5, fillColor: "#06b6d4", color: "#0e7490", weight: 1, fillOpacity: 0.75 }),
    onEachFeature: (f, l) => l.bindPopup(`<strong>Water Pan:</strong> ${f.properties.name} (${f.properties.sub_county})`),
  });

  // 7. Mosques
  mapLayers.mosques = L.geoJSON(mosqGeo, {
    pointToLayer: (f, latlng) =>
      L.circleMarker(latlng, { radius: 5.5, fillColor: "#10b981", color: "#064e3b", weight: 1.5, fillOpacity: 0.92 }),
    onEachFeature: (f, l) =>
      l.bindPopup(`<strong>🕌 ${f.properties.name}</strong><br/>Role: ${f.properties.evacuation_center}<br/>Flood Risk: ${f.properties.flood_risk}`),
  });

  // 8. Wildlife (Hirola Antelope)
  mapLayers.wildlife = L.geoJSON(wildGeo, {
    pointToLayer: (f, latlng) =>
      L.circleMarker(latlng, { radius: 7, fillColor: "#7c3aed", color: "#ffffff", weight: 2, fillOpacity: 0.95 }),
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.on("click", () => {
        setInspector(`
          <strong>🦌 ${p.name}</strong>
          <div style="margin-top:0.4rem;display:grid;gap:0.25rem;">
            <div><strong>Species:</strong> ${p.animal} (<span class="tag alert">${p.status}</span>)</div>
            <div><strong>Est. Population:</strong> ${p.population_est} • <strong>Sub-County:</strong> ${p.sub_county}</div>
            <div style="font-size:0.78rem;color:var(--text-muted);">${p.description}</div>
          </div>
        `);
      });
    },
  }).addTo(mapInstance);

  // Wire checkboxes
  document.querySelectorAll("#layer-controls input[type=checkbox]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const lyr = mapLayers[cb.dataset.layer];
      if (!lyr) return;
      if (cb.checked) lyr.addTo(mapInstance);
      else mapInstance.removeLayer(lyr);
    });
  });
}

function initSimulator() {
  const sliders = ["sim-solar", "sim-cook", "sim-mar", "sim-youth", "sim-cash"].map((id) =>
    document.getElementById(id)
  );

  function recalc() {
    const solar = +document.getElementById("sim-solar").value;
    const cook = +document.getElementById("sim-cook").value;
    const mar = +document.getElementById("sim-mar").value;
    const youth = +document.getElementById("sim-youth").value;
    const cash = +document.getElementById("sim-cash").value;

    document.getElementById("val-solar").textContent = solar + "%";
    document.getElementById("val-cook").textContent = cook + "%";
    document.getElementById("val-mar").textContent = mar + "%";
    document.getElementById("val-youth").textContent = youth + "%";
    document.getElementById("val-cash").textContent = cash + "%";

    // Transparent sensitivity equations anchored on June 2026 REACH baselines
    const lpd = (10.6 + 0.095 * solar + 0.042 * mar).toFixed(1);
    const radius = Math.max(12, 55 - 0.38 * cook - 0.08 * youth).toFixed(1);
    const income = Math.round(7532 + 52 * youth + 34 * cash + 12 * cook);
    const prosopisCleared = Math.round((cook / 100) * 280 + (mar / 100) * 65);
    const readiness = Math.min(100, Math.round(0.24 * solar + 0.22 * cook + 0.16 * mar + 0.2 * youth + 0.18 * cash));

    document.getElementById("out-lpd").textContent = `${lpd} L/p/d`;
    document.getElementById("out-radius").textContent = `${radius} km`;
    document.getElementById("out-income").textContent = `KES ${income.toLocaleString()}`;
    document.getElementById("out-prosopis").textContent = `${prosopisCleared} km²`;

    const phase =
      readiness >= 75
        ? "Resilience Phase Ready (Shirika 2035)"
        : readiness >= 50
        ? "Stabilization Phase Advancing (GISEDP)"
        : "Humanitarian Fragility — Increase Solar & Clean Energy";
    document.getElementById("out-readiness").textContent = `${readiness} / 100 — ${phase}`;
  }

  sliders.forEach((s) => s.addEventListener("input", recalc));
  recalc();
}

function renderAquiferAndML() {
  const aq = atlasData.merti_aquifer_analysis;
  const ml = atlasData.borehole_ml;
  document.getElementById("aquifer-verdict").innerHTML = `<strong>💧 Scientific Verdict — Is Water Decreasing in Dadaab?</strong><br/>${aq.verdict}`;
  document.getElementById("ml-metrics-sub").textContent = `${ml.model_name} | CV ROC-AUC: ${ml.cv_roc_auc_mean} ± ${ml.cv_roc_auc_std} | Accuracy: ${(ml.cv_accuracy_mean * 100).toFixed(1)}% (n=${ml.n_labeled_training} labeled boreholes)`;

  const factsList = document.getElementById("aquifer-facts-list");
  const kf = aq.key_facts;
  factsList.innerHTML = [
    `<strong>Freshwater Lens:</strong> ${kf.lens_dimensions}`,
    `<strong>Aquifer Depth:</strong> ${kf.strike_depth_m}`,
    `<strong>Dadaab Camp Abstraction:</strong> ~${kf.dadaab_abstraction_m3_day.toLocaleString()} m³/day across ${kf.dadaab_camp_boreholes}`,
    `<strong>Active Recharge:</strong> ${kf.baseline_regional_recharge_m3_yr}`,
    `<strong>Observed Drawdown:</strong> ${kf.historical_drawdown}`,
    `<strong>Salinity Guardrail:</strong> Core ${kf.salinity_ec_core}; Margin Risk ${kf.salinity_ec_margin_risk}`,
  ]
    .map((li) => `<li>${li}</li>`)
    .join("");

  // Chart 1: Merti Aquifer Timeline
  const tl = aq.timeline;
  charts.aquifer = new Chart(document.getElementById("chart-aquifer"), {
    type: "bar",
    data: {
      labels: tl.map((d) => (d.type.includes("Shirika") ? "2030 (Shirika)" : d.type.includes("BAU") ? "2030 (BAU)" : String(d.year))),
      datasets: [
        {
          label: "Litres / Person / Day (Target = 20 L)",
          data: tl.map((d) => d.litres_per_person_day),
          backgroundColor: tl.map((d) =>
            d.type.includes("Shirika") ? "#10b981" : d.type.includes("BAU") ? "#ef4444" : "#0284c7"
          ),
          borderRadius: 6,
          yAxisID: "y",
        },
        {
          type: "line",
          label: "Cumulative Drawdown (m)",
          data: tl.map((d) => d.cumulative_drawdown_m),
          borderColor: "#d97706",
          backgroundColor: "#d97706",
          borderWidth: 3,
          tension: 0.3,
          yAxisID: "y1",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { beginAtZero: true, title: { display: true, text: "L / person / day" } },
        y1: { beginAtZero: true, position: "right", grid: { drawOnChartArea: false }, title: { display: true, text: "Drawdown (m)" } },
      },
    },
  });

  // Chart 2: Power Source Doughnut
  const bp = manifestData.boreholes_summary.by_power;
  const pLabels = Object.keys(bp).filter((k) => k !== "Unknown");
  charts.power = new Chart(document.getElementById("chart-power"), {
    type: "doughnut",
    data: {
      labels: pLabels,
      datasets: [
        {
          data: pLabels.map((k) => bp[k]),
          backgroundColor: ["#dc2626", "#f59e0b", "#10b981", "#0284c7", "#6366f1"],
        },
      ],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } } },
  });

  // Chart 3: ML Feature Importances
  charts.mlImp = new Chart(document.getElementById("chart-ml-imp"), {
    type: "bar",
    data: {
      labels: ml.feature_importances.map((f) => f.feature),
      datasets: [
        {
          label: "Feature Importance (%)",
          data: ml.feature_importances.map((f) => f.importance_pct),
          backgroundColor: "#4f46e5",
          borderRadius: 6,
        },
      ],
    },
    options: { indexAxis: "y", responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } },
  });

  // Top 12 Priority Boreholes Table
  document.getElementById("bh-priority-tbody").innerHTML = ml.top_solarization_priorities
    .map(
      (b) => `
      <tr>
        <th>${b.village}</th>
        <td>${b.sub_county}</td>
        <td><span class="tag ${b.status === "Non-Functional" ? "alert" : "observed"}">${b.status}</span></td>
        <td>${b.depth_m}</td>
        <td>${b.yield_m3_hr}</td>
        <td>${Number(b.hh_served).toLocaleString()}</td>
        <td>${Number(b.camels_day).toLocaleString()}</td>
        <td><strong>${(b.ml_failure_risk_prob * 100).toFixed(1)}%</strong></td>
        <td><span class="tag ml">${b.solarization_priority_score}</span></td>
      </tr>`
    )
    .join("");
}

function renderLandAndClimate() {
  const ld = atlasData.deforestation_and_land_degradation;
  document.getElementById("land-verdict").innerHTML = `<strong>🌳 Deforestation &amp; Land Degradation Verdict:</strong><br/>${ld.verdict}`;

  // ERA5 Chart
  const era = atlasData.climate_era5.series.dadaab;
  charts.era5 = new Chart(document.getElementById("chart-era5"), {
    type: "bar",
    data: {
      labels: era.map((d) => d.year),
      datasets: [
        {
          label: "Annual Rainfall (mm)",
          data: era.map((d) => d.rainfall_mm),
          backgroundColor: era.map((d) => (d.rainfall_mm > 550 ? "#0284c7" : d.rainfall_mm < 230 ? "#f59e0b" : "#38bdf8")),
          yAxisID: "y",
        },
        {
          type: "line",
          label: "Mean Max Temp (°C)",
          data: era.map((d) => d.mean_tmax_c),
          borderColor: "#dc2626",
          borderWidth: 2.5,
          pointRadius: 2,
          yAxisID: "y1",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { beginAtZero: true, title: { display: true, text: "Rainfall (mm)" } },
        y1: { min: 32, max: 36.5, position: "right", grid: { drawOnChartArea: false }, title: { display: true, text: "Mean Tmax (°C)" } },
      },
    },
  });

  // Prosopis Chart
  charts.prosopis = new Chart(document.getElementById("chart-prosopis"), {
    type: "bar",
    data: {
      labels: ld.prosopis_by_subcounty_km2.map((p) => p.sub_county),
      datasets: [
        {
          label: "Invasive Prosopis Area (km²)",
          data: ld.prosopis_by_subcounty_km2.map((p) => p.km2),
          backgroundColor: "#059669",
          borderRadius: 6,
        },
      ],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } },
  });

  // Woodfuel Radius Chart
  charts.woodfuel = new Chart(document.getElementById("chart-woodfuel"), {
    type: "line",
    data: {
      labels: ld.woodfuel_radius_timeline.map((w) => w.period),
      datasets: [
        {
          label: "Firewood Collection Radius from Dadaab (km)",
          data: ld.woodfuel_radius_timeline.map((w) => w.radius_km),
          borderColor: "#dc2626",
          backgroundColor: "rgba(220, 38, 38, 0.14)",
          fill: true,
          tension: 0.3,
          borderWidth: 3,
        },
      ],
    },
    options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } },
  });

  document.getElementById("mitigation-cards").innerHTML = ld.mitigation_measures
    .map(
      (m) => `
      <div style="border:1px solid var(--border);border-left:4px solid var(--emerald-600);border-radius:10px;padding:0.75rem 0.9rem;background:#f8fafc;">
        <div style="display:flex;justify-content:space-between;gap:0.5rem;align-items:center;">
          <strong style="font-size:0.88rem;color:var(--teal-900);">${m.measure}</strong>
          <span class="tag hope">${m.alignment}</span>
        </div>
        <div style="font-size:0.82rem;color:var(--text-muted);margin-top:0.25rem;">${m.impact}</div>
      </div>`
    )
    .join("");

  // Load GEE script preview
  fetch("../gee/garissa_adaptation_atlas_gee.js")
    .then((r) => (r.ok ? r.text() : fetch("data/gee_script_preview.txt").then((r2) => r2.text())))
    .then((txt) => {
      document.getElementById("gee-code-preview").textContent = txt;
      document.getElementById("copy-gee-btn").addEventListener("click", () => {
        navigator.clipboard.writeText(txt);
        document.getElementById("copy-gee-btn").textContent = "✅ Copied GEE Script!";
        setTimeout(() => (document.getElementById("copy-gee-btn").textContent = "📋 Copy GEE Script"), 2000);
      });
    })
    .catch(() => {
      document.getElementById("gee-code-preview").textContent =
        "// See gee/garissa_adaptation_atlas_gee.js in the repository for the full MODIS, Hansen, Sentinel-2, CHIRPS & GRACE script.";
    });
}

function renderCultureAndFaith() {
  const c = atlasData.somali_culture_and_indigenous_knowledge;
  document.getElementById("somali-ai-gap-text").textContent = c.oral_and_ai_inclusion.somali_ai_gap;

  function drawHerbs(filter = "") {
    const q = filter.toLowerCase();
    const list = c.ethnobotany_herbs.filter(
      (h) => h.somali.toLowerCase().includes(q) || h.botanical.toLowerCase().includes(q) || h.uses.toLowerCase().includes(q)
    );
    document.getElementById("herb-grid").innerHTML = list
      .map(
        (h) => `
        <article class="herb-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="herb-somali">🌿 ${h.somali}</span>
            <span class="tag observed">${h.source}</span>
          </div>
          <div class="herb-bot">${h.botanical}</div>
          <div class="herb-use">${h.uses}</div>
        </article>`
      )
      .join("");
  }
  drawHerbs();
  document.getElementById("herb-search").addEventListener("input", (e) => drawHerbs(e.target.value));

  document.getElementById("faith-grid").innerHTML = c.islamic_stewardship
    .map(
      (f) => `
      <article class="faith-card">
        <div style="font-weight:800;color:#92400e;font-size:0.93rem;">☪️ ${f.principle}</div>
        <div style="font-size:0.78rem;font-weight:700;color:var(--teal-700);margin:0.15rem 0 0.35rem;">${f.arabic_somali}</div>
        <div style="font-size:0.83rem;color:var(--text-main);">${f.application}</div>
      </article>`
    )
    .join("");

  document.getElementById("seasons-list").innerHTML = c.pastoral_seasons
    .map(
      (s) => `
      <div style="border:1px solid var(--border);border-radius:10px;padding:0.7rem 0.9rem;background:#f8fafc;">
        <strong style="color:var(--teal-900);">${s.somali}</strong> <span class="tag scenario">${s.months}</span>
        <div style="font-size:0.82rem;color:var(--text-muted);margin-top:0.25rem;">${s.meaning}</div>
      </div>`
    )
    .join("");

  document.getElementById("oral-list").innerHTML = c.oral_and_ai_inclusion.oral_genres
    .map(
      (o) => `
      <div style="border:1px solid var(--border);border-radius:10px;padding:0.7rem 0.9rem;background:#f0fdfa;">
        <strong style="color:var(--teal-900);">🎙️ ${o.name}</strong>
        <div style="font-size:0.82rem;color:var(--text-main);margin-top:0.2rem;">${o.role}</div>
      </div>`
    )
    .join("");
}

function renderShirikaAndReach() {
  const r = atlasData.reach_2026_evidence;
  charts.reach = new Chart(document.getElementById("chart-reach"), {
    type: "bar",
    data: {
      labels: r.comparison.map((x) => x.indicator),
      datasets: [
        { label: "Garissa Host (%)", data: r.comparison.map((x) => x.garissa_host), backgroundColor: "#0f766e", borderRadius: 4 },
        { label: "Dadaab Refugee (%)", data: r.comparison.map((x) => x.dadaab_refugee), backgroundColor: "#f59e0b", borderRadius: 4 },
      ],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      scales: { x: { max: 100 } },
    },
  });

  const inc = r.income_vs_meb;
  charts.meb = new Chart(document.getElementById("chart-meb"), {
    type: "bar",
    data: {
      labels: ["Garissa Host Community", "Dadaab Refugee Hub"],
      datasets: [
        { label: "Avg Monthly Income (KES)", data: [inc.garissa_host_income_kes, inc.dadaab_refugee_income_kes], backgroundColor: "#0284c7", borderRadius: 6 },
        { label: "Minimum Expenditure Basket (KES)", data: [inc.garissa_host_meb_kes, inc.dadaab_refugee_meb_kes], backgroundColor: "#dc2626", borderRadius: 6 },
      ],
    },
    options: { responsive: true, maintainAspectRatio: false },
  });

  document.getElementById("hope-grid").innerHTML = atlasData.community_hope_and_youth
    .map(
      (h) => `
      <div style="border:1px solid #a7f3d0;background:var(--emerald-50);border-radius:12px;padding:1rem;">
        <div style="display:flex;justify-content:space-between;gap:0.5rem;align-items:center;">
          <strong style="color:var(--teal-900);font-size:0.95rem;">✨ ${h.name}</strong>
          <span class="tag hope">${h.portal_link}</span>
        </div>
        <p style="margin:0.4rem 0 0;font-size:0.84rem;color:var(--text-main);">${h.focus}</p>
      </div>`
    )
    .join("");

  document.getElementById("priority-tbody").innerHTML = atlasData.adaptation_priority_units
    .map(
      (u) => `
      <tr>
        <th>${u.name}</th>
        <td>${u.type}</td>
        <td>${u.population.toLocaleString()}</td>
        <td>${u.poverty_pct}%</td>
        <td>${u.flood_exposed_pct}%</td>
        <td>${u.water_stress_idx}</td>
        <td>${u.prosopis_km2}</td>
        <td><strong>${u.adaptation_priority_index}</strong></td>
        <td><span class="tag ${u.investment_tier.includes("Tier 1") ? "alert" : u.investment_tier.includes("Tier 2") ? "scenario" : "hope"}">${u.investment_tier}</span></td>
      </tr>`
    )
    .join("");
}

function initAgenticAssistant() {
  const log = document.getElementById("chat-log");
  const form = document.getElementById("chat-form");
  const input = document.getElementById("chat-input");

  document.querySelectorAll(".persona-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".persona-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activePersona = btn.dataset.persona;
    });
  });

  document.querySelectorAll(".quick-q").forEach((btn) => {
    btn.addEventListener("click", () => {
      input.value = btn.textContent;
      form.requestSubmit();
    });
  });

  function appendMsg(role, text) {
    const div = document.createElement("div");
    div.className = `msg ${role}`;
    div.textContent = text;
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
  }

  function offlineAnswer(q) {
    const ql = q.toLowerCase();
    if (ql.includes("borehole") || ql.includes("solar") || ql.includes("water") || ql.includes("merti")) {
      const top3 = atlasData.borehole_ml.top_solarization_priorities
        .slice(0, 3)
        .map((b) => `• ${b.village} (${b.sub_county}) — Priority ${b.solarization_priority_score}/100, ML Failure Risk ${(b.ml_failure_risk_prob * 100).toFixed(0)}%, ${b.hh_served} HHs, ${b.camels_day} camels/day`)
        .join("\n");
      return `💧 [Resource & Aquifer Agent — Offline Factual Data]\n61.3% (87 of 142) of known-power Garissa boreholes rely solely on diesel generators. Our scikit-learn RandomForest model (CV ROC-AUC 0.789) flags these top diesel boreholes for immediate Solarization + IoT Telemetry:\n${top3}\n\nHydrogeology note: Merti Aquifer has active episodic recharge, but localized drawdown (~2m/18yrs) and Hagadera saline margin (>3,000 µS/cm) require metered solar pumping.`;
    }
    if (ql.includes("buraanbur") || ql.includes("israf") || ql.includes("somali") || ql.includes("poem")) {
      return `🗣️ [Somali Cultural & GRM Agent — Bilingual Draft]\nAf-Soomaali (Buraanbur / Civic Water Message):\n"Biyaha Merti waa amaano Eebbe ina siiyay —\nIsraafku waa xaaraan, xataa wabiga agtiisa!\nHooyo iyo aabbe, aan ceelasha ilaalinno,\nQorraxda aan ku shidno, si jiilku u noolaado."\n\nEnglish Translation:\n"The waters of Merti are a sacred trust (Amanah) from God —\nWaste (Israf) is forbidden, even beside a flowing river!\nMothers and fathers, let us guard our boreholes together,\nPower them with the sun, so the next generation thrives."\n\n(Grounded in Prophetic Hadith on water conservation & Duksi/Madrassa outreach reaching 73% of Dadaab youth.)`;
    }
    if (ql.includes("nyota") || ql.includes("tie") || ql.includes("qasil") || ql.includes("price")) {
      return `🎨 [Youth Market & Craft Agent — Value-Addition Blueprint]\nFor Nyota Farsamo & Hagadera Digital Centre Producers:\n1. Tie-and-Dye Heritage Textiles: Move from KES 400 local sales to KES 1,800–2,500 Nairobi/Export boutique tiers by adding natural dye storytelling tags ("Handcrafted in Garissa/Dadaab — Shirika Cooperative").\n2. Organic Qasil (Gob / Ziziphus leaf powder): Package in 100g moisture-sealed pouches with bilingual English/Af-Soomaali ethnobotanical provenance cards (KES 650–950 retail).\n3. Digital Bridge: Pair Nyota Farsamo artisans with Hagadera Digital Centre youth for smartphone product photography, WhatsApp Business catalogs, and M-Pesa/Pesapal checkout.`;
    }
    if (ql.includes("prosopis") || ql.includes("mathenge") || ql.includes("green")) {
      return `🌳 [Eco-Stewardship Agent — Prosopis to Green Jobs]\nGarissa has 631 km² of invasive Prosopis juliflora (Balambala 195 km², Garissa Township 185 km², Dadaab 120 km²). Following the KEFRI & ILO PROSPECTS model:\n• Form joint Host + Refugee youth cooperatives to clear Prosopis along Tana River & Lagh Dera.\n• Convert biomass into compressed briquettes, sustainable charcoal, and soil biochar — directly replacing native Acacia harvesting (99% Dadaab woodfuel reliance) and cutting 55 km firewood-route GBV risks.`;
    }
    return `🤖 [Garissa Civic Intelligence — Offline Mode]\nYour query "${q}" is logged under the ${activePersona.toUpperCase()} agent. Verified baseline: Dadaab hosts 420,058 refugees (June 2026), average water is 10.6 L/p/d, 61.3% of Garissa boreholes are diesel-only, and ERA5 confirms +0.52°C/decade warming. Click "Gemini API: Offline Mode" in the top bar to connect your Gemini API key for live custom reasoning in English, Af-Soomaali, or Kiswahili!`;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    input.value = "";
    appendMsg("user", q);

    const apiKey = sessionStorage.getItem("GARISSA_GEMINI_KEY");
    const model = sessionStorage.getItem("GARISSA_GEMINI_MODEL") || "gemini-2.5-flash";

    if (!apiKey) {
      appendMsg("bot", offlineAnswer(q));
      return;
    }

    appendMsg("bot", "⏳ Consulting Gemini with verified Garissa Adaptation Atlas context...");
    const loadingEl = log.lastElementChild;

    try {
      const sysContext = `You are the ${activePersona} agent of the Garissa Adaptation Atlas & Shirika Plan Sovereign Integration Hub. Be strictly factual, never exaggerate, respect Somali culture and Islamic stewardship (Khalifah, Israf, Sadaqah Jariyah, Xeer, Ansar & Muhajirun), and respond in English and/or Af-Soomaali as requested. Verified facts: Dadaab pop 420,058 (June 2026); 190 field boreholes (61.3% diesel-only, 19.7% non/partially functional, ML RandomForest ROC-AUC 0.789); Dadaab water 10.6 L/p/d, 70% >30 min walk, 88% no handwashing, 99% woodfuel, 66% avoid firewood routes; Garissa host income KES 16,026 vs MEB 20,074, Dadaab income KES 7,532 vs MEB 16,836; 631 km2 invasive Prosopis; ERA5 warming +0.52C/decade in Dadaab; 73% of Dadaab & 42% of Garissa host out-of-formal-school youth attend Duksi/Madrassa.`;

      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: `${sysContext}\n\nUser Question: ${q}` }] }],
          }),
        }
      );
      const data = await resp.json();
      const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      loadingEl.textContent = reply || `API Notice: ${data?.error?.message || "No response returned."}\n\nFallback:\n${offlineAnswer(q)}`;
    } catch (err) {
      loadingEl.textContent = `Network/API fallback (${err.message}):\n\n${offlineAnswer(q)}`;
    }
  });
}

async function bootstrap() {
  initTabs();
  initLanguageToggle();
  initDialogs();

  try {
    [atlasData, manifestData] = await Promise.all([
      loadJSON("data/atlas_intelligence.json"),
      loadJSON("data/gis_manifest.json"),
    ]);

    document.getElementById("kpi-bh-val").textContent = manifestData.boreholes_summary.total;
    if (atlasData.climate_era5) {
      document.getElementById("kpi-warm-val").textContent = `+${atlasData.climate_era5.dadaab_stats.warming_c_per_decade}°C/dec`;
    }

    await initMap();
    initSimulator();
    renderAquiferAndML();
    renderLandAndClimate();
    renderCultureAndFaith();
    renderShirikaAndReach();
    initAgenticAssistant();
  } catch (err) {
    console.error("Bootstrap error:", err);
    document.getElementById("feature-inspector").innerHTML = `<strong>Error loading data:</strong> ${err.message}. Serve via local HTTP server or GitHub Pages.`;
  }
}

document.addEventListener("DOMContentLoaded", bootstrap);
