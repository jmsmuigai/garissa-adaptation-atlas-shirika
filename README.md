# Garissa Adaptation Atlas & Shirika Plan Sovereign GeoAI Hub

**From Aid to Sovereign Integration: Agentic GeoAI & Low-Connectivity Civic Intelligence for Shirika Plan & GISEDP Communities in Garissa**

[![Open Science](https://img.shields.io/badge/Open_Science-Factual_%26_Reproducible-0f766e)](#)
[![Privacy](https://img.shields.io/badge/Kenya_DPA_2019-PII_Redacted-059669)](#)
[![Bilingual](https://img.shields.io/badge/Language-English_%7C_Af--Soomaali-d97706)](#)
[![AIFOD 2027](https://img.shields.io/badge/6th_AIFOD_Summit-UNON_Nairobi_2027-0284c7)](#)

---

## Overview
Inspired by the **CGIAR Africa Agriculture Adaptation Atlas (AAAA)** and tailored for **Garissa County's CIDP III (2023–2027)**, **GISEDP**, and Kenya's **Shirika Plan (2025–2035)**, this platform provides a factual, low-connectivity, community-consumable GeoAI portal uniting:

- **Real County GIS & Water Telemetry (300 KB total web payload):** 7 Garissa sub-counties, 4 Dadaab refugee hubs (Dagahaley, Hagadera, Ifo 1, Ifo 2), 190 field-surveyed boreholes (100% PII-redacted), 325 water pans, Tana River & Lagh Dera hydrography, extreme flood zones, 16 community mosques, and wildlife sanctuaries (including the critically endangered **Ijara Hirola Sanctuary**).
- **Reproducible Python Machine Learning (`pipeline/`):**
  - `RandomForestClassifier` (5-fold Stratified CV, **ROC-AUC 0.789**, Accuracy **78.3%**) predicting borehole failure risk and ranking the top diesel-dependent boreholes for **Solarization + IoT Telemetry**.
  - `KMeans` (`k=3`) + standardized multi-criteria scoring classifying all **11 spatial units** (7 host sub-counties + 4 Dadaab camps) into bankable Adaptation Investment Tiers.
  - `LinearRegression` on **31 years of Copernicus/Open-Meteo ERA5 Reanalysis (1995–2025)** confirming **+0.52°C/decade** warming in Dadaab (+1.06°C) and **+1.30°C** in Garissa Town, alongside **50.7% inter-annual rainfall volatility**.
- **Google Earth Engine (GEE) Monitoring Suite (`gee/`):** Ready-to-run MODIS NDVI degradation trends, Hansen tree-cover loss, Sentinel-2 *Jilaal* dry-season camp buffers, CHIRPS rainfall, and NASA GRACE groundwater storage anomalies.
- **Somali Culture, Islamic Stewardship & Indigenous Knowledge:** Bilingual **English ↔ Af-Soomaali** toggle, peer-reviewed Somali ethnobotanical archive (*Qudhac*, *Garas*, *Higlo*, *Caday*, *Gob/Qasil*, *Dumei*, *Dhamas*, *Dheddin*), pastoralist seasonal calendar (*Gu*, *Hagaa*, *Deyr*, *Jilaal* & *Xiddigis*), *Maanso* oral media (*Gabay*, *Buraanbur*, *Geeraar*), *Xeer* elder governance, and Islamic environmental stewardship (*Khalifah*, *Israf*, *Sadaqah Jariyah*, *Hima*, *Ansar & Muhajirun*).
- **Dual-Mode Agentic Civic Intelligence & Two-Way GRM:** Works 100% offline with verified factual datasets and upgrades optionally to live **Gemini API (`gemini-2.5-flash`)** using browser `sessionStorage` only (zero hardcoded keys).

---

## Security & Data Sovereignty
- **Zero Secrets in Repository:** No API keys, tokens, or `.env` files are committed.
- **Kenya Data Protection Act (2019) Compliance:** `pipeline/01_clean_and_redact_gis.py` explicitly strips all personal contact names and phone numbers from county borehole surveys prior to public GeoJSON export.
- **Factual Transparency:** All dashboards distinguish `[OBSERVED/PUBLISHED]` empirical evidence (REACH June/Nov 2026, UNHCR, WFP, UNICEF, Mercy Corps, BGS/Blandenier, ERA5) from `[ML MODEL OUTPUT]` and `[POLICY SCENARIO]` simulations.

---

## Repository Structure
```text
garissa-adaptation-atlas/
├── docs/                           # Live Portal (GitHub Pages root)
│   ├── index.html                  # Bilingual Garissa Adaptation Atlas & Civic Portal
│   ├── styles.css                  # Responsive, accessible modern UI
│   ├── app.js                      # Leaflet Hybrid/OSM Map, Chart.js, Simulator & Gemini Agent
│   └── data/
│       ├── atlas_intelligence.json # Verified ML, REACH 2026, Merti Aquifer, Ethnobotany & ERA5
│       ├── era5_climate_1995_2025.json
│       ├── gis_manifest.json
│       ├── gee_script_preview.txt
│       └── gis/                    # 8 PII-redacted, web-optimized Garissa GeoJSON layers
├── pipeline/
│   ├── 01_clean_and_redact_gis.py  # GIS cleaning & Kenya DPA 2019 PII redaction
│   └── 02_ml_adaptation_engine.py  # scikit-learn RandomForest, K-Means & ERA5 regression
├── gee/
│   └── garissa_adaptation_atlas_gee.js # Google Earth Engine satellite suite
└── README.md
```

## Quick Start (Local)
```bash
# Serve the portal locally
cd docs && python3 -m http.server 8080
# Open http://localhost:8080
```
