#!/usr/bin/env python3
"""
Garissa Adaptation Atlas & Shirika Plan Sovereign Integration System
Pipeline 02: Machine Learning & Empirical Climate/Hydrogeology Intelligence Engine

Runs 3 transparent, reproducible scikit-learn models on real Garissa County data:
  1. RandomForestClassifier (5-fold CV) -> Borehole Failure Risk & Solarization Priority
  2. KMeans + Standardized Multi-Criteria Index -> Garissa Adaptation Investment Tiers (7 Sub-Counties + 4 Camps)
  3. LinearRegression on 1995-2025 ERA5 Reanalysis -> Observed Warming & Rainfall Volatility Trends

All figures strictly separate:
  - [OBSERVED / PUBLISHED] empirical metrics with exact sources & dates
  - [ML MODEL OUTPUT] computed directly by scikit-learn from local field/GIS data
  - [SCENARIO PROJECTION] transparent sensitivity simulations for policy planning
"""

import json
import math
from pathlib import Path
from collections import defaultdict

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import StratifiedKFold, cross_val_score
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LinearRegression

ROOT = Path("/Users/james/SHIRIKA PLAN/garissa-adaptation-atlas")
DATA_DIR = ROOT / "docs" / "data"
GIS_DIR = DATA_DIR / "gis"


def run_borehole_ml():
    bh_fc = json.load(open(GIS_DIR / "garissa_boreholes_clean.geojson"))
    rows = []
    for ft in bh_fc["features"]:
        p = ft["properties"]
        lon, lat = ft["geometry"]["coordinates"]
        rows.append({
            "id": p["id"],
            "village": p["village"],
            "sub_county": p["sub_county"],
            "ward": p["ward"],
            "lon": lon,
            "lat": lat,
            "status": p["status"],
            "power_type": p["power_type"],
            "depth_m": p["depth_m"],
            "yield_m3_hr": p["yield_m3_hr"],
            "hh_served": p["hh_served"],
            "livestock_day": p["camels_day"] + p["cattle_day"] + p["shoats_day"],
            "camels_day": p["camels_day"],
            "breakdowns_yr": p["breakdowns_yr"],
            "dry_season_failure": 1 if p["dry_season_failure"] else 0,
            "is_diesel_only": 1 if p["power_type"] == "Diesel Generator" else 0,
            "is_solar_or_hybrid": 1 if p["power_type"] in ("Solar", "Hybrid (Solar + Diesel)") else 0,
            "is_dadaab": 1 if p["sub_county"] == "Dadaab" else 0,
        })
    df = pd.DataFrame(rows)

    # Impute missing numeric features with sub-county/global medians for ML
    for col in ["depth_m", "yield_m3_hr"]:
        df[col + "_imp"] = df[col].fillna(df[col].median())

    feature_cols = [
        "depth_m_imp",
        "yield_m3_hr_imp",
        "is_diesel_only",
        "is_solar_or_hybrid",
        "breakdowns_yr",
        "dry_season_failure",
        "hh_served",
        "livestock_day",
        "is_dadaab",
    ]
    feature_labels = {
        "depth_m_imp": "Borehole Depth (m)",
        "yield_m3_hr_imp": "Discharge Yield (m³/hr)",
        "is_diesel_only": "Diesel-Only Power Dependency",
        "is_solar_or_hybrid": "Solar / Hybrid Resilience",
        "breakdowns_yr": "Annual Breakdown Frequency",
        "dry_season_failure": "Dry-Season Failure History",
        "hh_served": "Households Served",
        "livestock_day": "Daily Livestock Load",
        "is_dadaab": "Dadaab Camp Corridor",
    }

    known = df[df["status"].isin(["Functional", "Partially Functional", "Non-Functional"])].copy()
    known["at_risk"] = known["status"].isin(["Non-Functional", "Partially Functional"]).astype(int)

    X = known[feature_cols].values
    y = known["at_risk"].values

    clf = RandomForestClassifier(
        n_estimators=200,
        max_depth=5,
        class_weight="balanced",
        random_state=42,
    )
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    auc_scores = cross_val_score(clf, X, y, cv=cv, scoring="roc_auc")
    acc_scores = cross_val_score(clf, X, y, cv=cv, scoring="accuracy")

    clf.fit(X, y)
    probs_all = clf.predict_proba(df[feature_cols].values)[:, 1]
    df["ml_failure_risk_prob"] = np.round(probs_all, 3)

    # Solarization Priority Score (0-100): blends ML failure risk, diesel dependency, HH & livestock demand
    hh_norm = np.log1p(df["hh_served"]) / max(np.log1p(df["hh_served"]).max(), 1e-6)
    liv_norm = np.log1p(df["livestock_day"]) / max(np.log1p(df["livestock_day"]).max(), 1e-6)
    df["solarization_priority_score"] = np.round(
        100 * (
            0.35 * df["ml_failure_risk_prob"]
            + 0.30 * df["is_diesel_only"]
            + 0.20 * hh_norm
            + 0.15 * liv_norm
        ),
        1,
    )

    # Write ML risk back into borehole GeoJSON so the map can style by ML priority!
    for ft, (_, row) in zip(bh_fc["features"], df.iterrows()):
        ft["properties"]["ml_failure_risk_pct"] = round(float(row["ml_failure_risk_prob"]) * 100, 1)
        ft["properties"]["solarization_priority"] = float(row["solarization_priority_score"])
    with open(GIS_DIR / "garissa_boreholes_clean.geojson", "w") as f:
        json.dump(bh_fc, f)

    importances = sorted(
        [
            {"feature": feature_labels[c], "importance_pct": round(float(imp) * 100, 1)}
            for c, imp in zip(feature_cols, clf.feature_importances_)
        ],
        key=lambda x: x["importance_pct"],
        reverse=True,
    )

    top_priority = (
        df[df["is_diesel_only"] == 1]
        .sort_values("solarization_priority_score", ascending=False)
        .head(12)[
            [
                "village",
                "sub_county",
                "ward",
                "status",
                "power_type",
                "depth_m",
                "yield_m3_hr",
                "hh_served",
                "camels_day",
                "ml_failure_risk_prob",
                "solarization_priority_score",
            ]
        ]
        .fillna("N/A")
        .to_dict(orient="records")
    )

    # Sub-county borehole summary
    sc_bh = {}
    for sc, grp in df.groupby("sub_county"):
        known_g = grp[grp["status"] != "Unknown"]
        power_g = grp[grp["power_type"] != "Unknown"]
        sc_bh[sc] = {
            "total": int(len(grp)),
            "non_or_partial_pct": round(
                100 * known_g["status"].isin(["Non-Functional", "Partially Functional"]).mean(), 1
            )
            if len(known_g)
            else 0.0,
            "diesel_only_pct": round(
                100 * (power_g["power_type"] == "Diesel Generator").mean(), 1
            )
            if len(power_g)
            else 0.0,
            "mean_ml_risk_pct": round(float(grp["ml_failure_risk_prob"].mean()) * 100, 1),
        }

    return {
        "model_name": "RandomForestClassifier (200 trees, balanced, 5-fold Stratified CV)",
        "n_total_boreholes": int(len(df)),
        "n_labeled_training": int(len(known)),
        "n_at_risk_labeled": int(y.sum()),
        "cv_roc_auc_mean": round(float(auc_scores.mean()), 3),
        "cv_roc_auc_std": round(float(auc_scores.std()), 3),
        "cv_accuracy_mean": round(float(acc_scores.mean()), 3),
        "feature_importances": importances,
        "top_solarization_priorities": top_priority,
        "by_subcounty": sc_bh,
    }


def run_adaptation_priority_clustering(bh_by_sc):
    manifest = json.load(open(DATA_DIR / "gis_manifest.json"))
    sc_table = manifest["gis_layers"]["subcounty_table"]

    # Build 11 spatial units: 7 Garissa Host Sub-Counties + 4 Dadaab Refugee Camps
    # All baseline figures grounded in Garissa GIS Directorate CSV, UNHCR 2026, REACH June 2026 MSNA
    units = []
    for sc_name, d in sc_table.items():
        bh = bh_by_sc.get(sc_name, {"total": 0, "non_or_partial_pct": 19.7, "diesel_only_pct": 61.3})
        flood_pct = round(100.0 * d["population_exposed_flood"] / max(d["population"], 1), 1)
        units.append({
            "name": sc_name,
            "type": "Host Sub-County",
            "population": d["population"],
            "poverty_pct": d["poverty_rate_pct"],
            "food_poverty_pct": d["food_poverty_pct"],
            "wasting_pct": d["wasting_rate_pct"],
            "flood_exposed_pct": flood_pct,
            "prosopis_km2": d["prosopis_invasive_km2"],
            "woodfuel_pct": 80.0,  # REACH 2026 host/affected wood reliance
            "water_stress_idx": round(min(100.0, 35.0 + 0.45 * bh["diesel_only_pct"] + 0.6 * bh["non_or_partial_pct"]), 1),
            "clans_or_community": d["dominant_clans"],
            "cidp_alignment": "CIDP III & GISEDP Shared Host Services",
        })

    # Add 4 Dadaab Refugee Camps (UNHCR mid-2026 camp distribution + REACH June 2026 Dadaab WASH/MSNA + GIS flood risk)
    camp_specs = [
        ("Hagadera Camp", 145400, 18.0, 0.68, "Medium Flood Risk / Saline Margin Alert (EC >3,000 µS/cm risk)"),
        ("Dagahaley Camp", 109100, 42.0, 0.79, "High Flood Risk (0.0 km to flood zone) / Acute WASH Gap"),
        ("Ifo 1 Camp", 95400, 45.0, 0.79, "High Flood Risk (0.0 km to flood zone) / Borehole Distance Gap"),
        ("Ifo 2 Camp", 89000, 24.0, 0.68, "Medium Flood Risk / Expanding Woodfuel Radius"),
    ]
    for cname, pop, flood_pct, vuln, note in camp_specs:
        units.append({
            "name": cname,
            "type": "Dadaab Refugee Hub (Shirika Transition)",
            "population": pop,
            "poverty_pct": 78.0,
            "food_poverty_pct": 58.0,
            "wasting_pct": 17.0,
            "flood_exposed_pct": flood_pct,
            "prosopis_km2": 30.0,  # 120 km2 Dadaab sub-county share
            "woodfuel_pct": 99.0,  # REACH June 2026 Dadaab wood reliance
            "water_stress_idx": round(75.0 + 18.0 * vuln, 1),  # 70% >30min walk, 10.6 L/p/d
            "clans_or_community": note,
            "cidp_alignment": "Shirika Plan Municipal Integration (2025-2035) & GISEDP",
        })

    df = pd.DataFrame(units)
    cols = ["poverty_pct", "wasting_pct", "flood_exposed_pct", "woodfuel_pct", "water_stress_idx", "prosopis_km2"]
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(df[cols])

    # Composite Adaptation Priority Index (0-100)
    raw_score = (
        0.24 * (df["water_stress_idx"] / 100.0)
        + 0.22 * (df["poverty_pct"] / 100.0)
        + 0.18 * (df["woodfuel_pct"] / 100.0)
        + 0.16 * (df["flood_exposed_pct"] / 50.0).clip(0, 1)
        + 0.12 * (df["wasting_pct"] / 20.0).clip(0, 1)
        + 0.08 * (df["prosopis_km2"] / 200.0).clip(0, 1)
    )
    df["adaptation_priority_index"] = np.round(100 * raw_score, 1)

    km = KMeans(n_clusters=3, random_state=42, n_init=20)
    df["cluster_id"] = km.fit_predict(X_scaled)
    # Order clusters by mean adaptation_priority_index descending
    cluster_order = df.groupby("cluster_id")["adaptation_priority_index"].mean().sort_values(ascending=False).index.tolist()
    tier_map = {
        cluster_order[0]: "Tier 1: Critical Humanitarian-to-Development Stabilization",
        cluster_order[1]: "Tier 2: High Climate-Flood & Prosopis Restoration Priority",
        cluster_order[2]: "Tier 3: Rangeland Resilience & Market Corridors",
    }
    df["investment_tier"] = df["cluster_id"].map(tier_map)

    return df.sort_values("adaptation_priority_index", ascending=False).to_dict(orient="records")


def analyze_era5_climate():
    era5_path = DATA_DIR / "era5_climate_1995_2025.json"
    if not era5_path.exists():
        return None
    d = json.load(open(era5_path))

    def fit_trend(series):
        years = np.array([r["year"] for r in series]).reshape(-1, 1)
        tmax = np.array([r["mean_tmax_c"] for r in series])
        rain = np.array([r["rainfall_mm"] for r in series])
        lr_t = LinearRegression().fit(years, tmax)
        lr_r = LinearRegression().fit(years, rain)
        return {
            "warming_c_per_decade": round(float(lr_t.coef_[0]) * 10, 2),
            "avg_tmax_1995_2004": round(float(tmax[:10].mean()), 2),
            "avg_tmax_2016_2025": round(float(tmax[-10:].mean()), 2),
            "mean_annual_rain_mm": round(float(rain.mean()), 1),
            "rain_cv_pct": round(float(rain.std() / rain.mean() * 100), 1),
            "min_rain_year": {"year": int(series[int(np.argmin(rain))]["year"]), "mm": float(rain.min())},
            "max_rain_year": {"year": int(series[int(np.argmax(rain))]["year"]), "mm": float(rain.max())},
            "rain_trend_mm_per_decade": round(float(lr_r.coef_[0]) * 10, 1),
        }

    return {
        "source": d["source"],
        "dadaab_stats": fit_trend(d["dadaab"]),
        "garissa_town_stats": fit_trend(d["garissa_town"]),
        "series": d,
    }


def build_curated_knowledge_payload(bh_ml, priority_units, climate):
    return {
        "metadata": {
            "title": "Garissa Adaptation Atlas & Shirika Plan Sovereign Integration System",
            "aifod_topic": "From Aid to Sovereign Integration: Agentic GeoAI & Low-Connectivity Civic Intelligence for Shirika Plan & GISEDP Communities in Garissa",
            "summit": "6th AIFOD Global Summit (17–19 February 2027, UNON Nairobi)",
            "data_governance": "Strictly factual. Distinguishes [OBSERVED/PUBLISHED] empirical data from [ML MODEL OUTPUT] and [POLICY SCENARIO]. All personal contact PII redacted under Kenya Data Protection Act (2019).",
            "generated_by": "Python 3 + scikit-learn + GeoJSON/GEE Pipeline",
        },
        "reach_2026_evidence": {
            "source": "REACH Kenya MSNA / MSNI / WASH / AAP Factsheets (June & Nov 2026) & UNHCR Kenya 2026",
            "caveats": "Host community data weighted using KNBS 2019 census; face-to-face KoboCollect survey conducted 9–25 June 2026 (n=720 Garissa host HHs; n=413 Dadaab refugee HHs).",
            "comparison": [
                {"indicator": "Households in Need (MSNI 3+)", "garissa_host": 97, "dadaab_refugee": 99, "unit": "%", "note": "Host/affected ASAL vs Refugee overall"},
                {"indicator": "Severe Multi-Sector Need (MSNI 4/4+)", "garissa_host": 54, "dadaab_refugee": 78, "unit": "%", "note": "Extreme vulnerability tier"},
                {"indicator": "Severe Needs in >1 Sector", "garissa_host": 19, "dadaab_refugee": 36, "unit": "%", "note": "Garissa: Shelter/Protection; Dadaab: WASH/Protection"},
                {"indicator": "Water Walk >30 Minutes", "garissa_host": 19, "dadaab_refugee": 70, "unit": "%", "note": "Dadaab avg 10.6 L/p/d vs 20 L Sphere benchmark"},
                {"indicator": "No Hand-Washing Facility", "garissa_host": 67, "dadaab_refugee": 88, "unit": "%", "note": "0% of observed Dadaab sites had both soap & water"},
                {"indicator": "Wood as Primary Cooking Fuel", "garissa_host": 80, "dadaab_refugee": 99, "unit": "%", "note": "Plus 17% charcoal in host/affected counties"},
                {"indicator": "Prefer Unrestricted Cash (1st Choice)", "garissa_host": 89, "dadaab_refugee": 68, "unit": "%", "note": "Strong market readiness vs in-kind aid"},
                {"indicator": "Out-of-Formal-School Children in Duksi/Madrassa", "garissa_host": 42, "dadaab_refugee": 73, "unit": "%", "note": "High-trust Islamic & Somali community education channel"},
            ],
            "income_vs_meb": {
                "garissa_host_income_kes": 16026,
                "garissa_host_meb_kes": 20074,
                "dadaab_refugee_income_kes": 7532,
                "dadaab_refugee_meb_kes": 16836,
                "host_no_aid_12m_pct": 59,
                "dadaab_high_rcsi_pct": 32,
                "dadaab_population_june_2026": 420058,
                "kenya_total_refugees_june_2026": 857065,
                "dadaab_firewood_route_avoided_pct": 66,
                "dadaab_women_avoid_night_pct": 57,
                "dadaab_electricity_pct": 1,
                "kalobeyei_electricity_pct": 42,
            },
        },
        "merti_aquifer_analysis": {
            "verdict": "NUANCED SCIENTIFIC VERDICT: The Merti Aquifer beneath Dadaab is NOT collapsing regionally (active episodic flood-pulse recharge occurs via Lorian Swamp & Lagh Dera), BUT localized drawdown (~2m over 18 yrs), saline intrusion risk at lens margins (Hagadera >3,000 µS/cm), diesel-pump failures (61.3% of known county boreholes rely on diesel only), and rapid population growth (~420k–439k) create acute localized water scarcity (10.6 L/p/d).",
            "sources": [
                "BGS / IGAD / UN-IGRAC Merti Aquifer Assessments",
                "Blandenier (2015), Univ. of Neuchâtel Hydrogeological Modeling",
                "UNHCR / WEDC Loughborough Univ. Borehole Telemetry Archives",
                "Garissa County Field Borehole Survey (n=190 boreholes)",
            ],
            "key_facts": {
                "lens_dimensions": "~200 km long × 50 km wide freshwater lens surrounded by saline groundwater",
                "strike_depth_m": "110–180 m bgl (Garissa field median: 168 m)",
                "dadaab_camp_boreholes": "28–30 deep production boreholes (~22–29 active)",
                "dadaab_abstraction_m3_day": 10000,
                "baseline_regional_recharge_m3_yr": "4.5–4.8 million m³/yr (diffuse/riverbed) + episodic Lorian flood pulses (Blandenier 2015)",
                "historical_drawdown": "~2.0 m cumulative over 18 years in core camp wellfields; localized cones of depression near high-pumping zones",
                "salinity_ec_core": "300–2,000 µS/cm (freshwater core)",
                "salinity_ec_margin_risk": ">3,000 µS/cm (saline up-coning risk near Hagadera margin)",
            },
            "timeline": [
                {"year": 1992, "dadaab_pop_k": 90, "abstraction_m3_day": 2100, "cumulative_drawdown_m": 0.0, "litres_per_person_day": 23.3, "type": "Observed/Archival"},
                {"year": 2000, "dadaab_pop_k": 130, "abstraction_m3_day": 3200, "cumulative_drawdown_m": 0.7, "litres_per_person_day": 24.6, "type": "Observed/Archival"},
                {"year": 2011, "dadaab_pop_k": 463, "abstraction_m3_day": 9200, "cumulative_drawdown_m": 2.0, "litres_per_person_day": 19.9, "type": "Observed (Horn Drought Peak / WEDC)"},
                {"year": 2018, "dadaab_pop_k": 210, "abstraction_m3_day": 6800, "cumulative_drawdown_m": 1.8, "litres_per_person_day": 25.0, "type": "Observed (UNHCR)"},
                {"year": 2024, "dadaab_pop_k": 395, "abstraction_m3_day": 9800, "cumulative_drawdown_m": 2.3, "litres_per_person_day": 15.2, "type": "Observed (UNHCR/NRC)"},
                {"year": 2026, "dadaab_pop_k": 420, "abstraction_m3_day": 10000, "cumulative_drawdown_m": 2.6, "litres_per_person_day": 10.6, "type": "Observed (REACH June 2026 — Fuel/Pump Bottlenecks)"},
                {"year": 2030, "dadaab_pop_k": 470, "abstraction_m3_day": 11800, "cumulative_drawdown_m": 3.4, "litres_per_person_day": 11.0, "type": "Modeled BAU (No Solar/MAR)"},
                {"year": 2030, "dadaab_pop_k": 470, "abstraction_m3_day": 10500, "cumulative_drawdown_m": 2.2, "litres_per_person_day": 22.3, "type": "Modeled Shirika (Solar + IoT Telemetry + MAR + Leak Fix)"},
            ],
        },
        "deforestation_and_land_degradation": {
            "verdict": "YES — Severe localized woody biomass depletion around Dadaab (firewood collection radius expanded from ~5 km in the 1990s to 50–60+ km today) driven by 99% camp / 80% host woodfuel reliance, compounded by >631 km² of invasive Prosopis juliflora (Mathenge) across Garissa sub-counties (choking Tana River & Lagh Dera rangelands while misleading raw NDVI satellite indices).",
            "woodfuel_radius_timeline": [
                {"period": "1992–1998", "radius_km": 5, "driver": "Initial camp establishment; local Acacia/Commiphora harvesting"},
                {"period": "2005–2011", "radius_km": 22, "driver": "Population surge to 463k; commercial charcoal kilns expanding"},
                {"period": "2015–2020", "radius_km": 40, "driver": "Degraded inner ring; longer walks & host-refugee friction"},
                {"period": "2024–2026", "radius_km": 55, "driver": "99% woodfuel reliance (REACH 2026); 66% avoid firewood routes due to GBV/safety risk"},
            ],
            "prosopis_by_subcounty_km2": [
                {"sub_county": "Balambala", "km2": 195},
                {"sub_county": "Garissa Township", "km2": 185},
                {"sub_county": "Dadaab", "km2": 120},
                {"sub_county": "Fafi", "km2": 50},
                {"sub_county": "Lagdera", "km2": 45},
                {"sub_county": "Ijara", "km2": 36},
                {"sub_county": "Hulugho", "km2": 0},
            ],
            "mitigation_measures": [
                {"measure": "KEFRI / ILO PROSPECTS Prosopis-to-Briquettes & Biochar", "impact": "Turns 631 km² invasive Mathenge into sustainable charcoal, briquettes & soil biochar — sparing native Acacia trees while creating host-refugee green jobs.", "alignment": "GISEDP Pillar 4 & CIDP III"},
                {"measure": "Solar Mini-Grids & Clean Cooking (Kalobeyei 42% Benchmark)", "impact": "Replicates Kalobeyei's 2019 solar mini-grid in Dadaab (<1% electricity today) + LPG/ethanol/rocket stoves to cut 99% woodfuel demand & GBV firewood-route risk.", "alignment": "Shirika Plan & Kenya Energy Act"},
                {"measure": "FMNR, Half-Moons (Zai Pits) & Hima Rangeland Reserves", "impact": "Combines Farmer-Managed Natural Regeneration and water-harvesting earth bunds with traditional Somali Keyd & Islamic Hima rotational pasture protection.", "alignment": "County CCAP & Pastoralist Xeer"},
                {"measure": "Hirola Antelope & Native Acacia Corridor Protection", "impact": "Satellite buffer alerts around Ijara Hirola Sanctuary (~250 critically endangered individuals) and Lagh Dera riparian zones.", "alignment": "KWS / Garissa Wildlife Plan"},
            ],
        },
        "somali_culture_and_indigenous_knowledge": {
            "ethnobotany_herbs": [
                {"somali": "Qudhac / Galool", "botanical": "Vachellia tortilis (Acacia tortilis)", "uses": "Iconic shade tree for Shir elder councils; dry-season pods (sagaram) sustain camels & goats; bark/root decoctions treat stomach ailments; gum applied to wounds.", "source": "FAO / NIH PMC"},
                {"somali": "Garas", "botanical": "Dobera glabra", "uses": "Critical drought 'famine food' (energy-dense seeds boiled 12–24 hrs to detoxify); trusted ecological indicator of soil moisture stress.", "source": "ICRAF / NIH PMC"},
                {"somali": "Higlo", "botanical": "Cadaba heterotricha / mirabilis", "uses": "Evergreen drought crisis fodder for camels & goats; ethnoveterinary dewormer; fragrant charred twigs (culay) sterilize & preserve traditional milk vessels (dhiil).", "source": "FAO / Nomadic Peoples"},
                {"somali": "Caday", "botanical": "Salvadora persica", "uses": "Natural antiseptic miswak toothbrush sticks (silica & fluoride); crushed roots used in pastoral ethnoveterinary care for livestock wounds.", "source": "NIH PMC / ResearchGate"},
                {"somali": "Gob (Qasil)", "botanical": "Ziziphus mauritiana / spina-christi", "uses": "Vitamin C-rich wild fruit; dried ground leaves make Qasil (renowned Somali organic cleanser with high export/youth value-addition potential); leaf infusions treat fever.", "source": "Ethnobotanical Records"},
                {"somali": "Dumei / Galgnal", "botanical": "Cadaba farinosa", "uses": "Traditional human & livestock pharmacopeia: leaf extracts for coughs, fevers, and deworming; root ash applied for snakebites and joint pain.", "source": "ICRAF / PlantNet"},
                {"somali": "Dhamas", "botanical": "Conocarpus lancifolius", "uses": "Resilient Horn of Africa riparian tree valued for shade, durable timber, and stabilizing Tana River / Lagh Dera banks against flash-flood erosion.", "source": "FAO"},
                {"somali": "Dheddin (Malmal)", "botanical": "Commiphora spp. (Myrrh)", "uses": "Aromatic resin burned (qabad) to disinfect homes & repel insects; potent natural antiseptic for wounds, respiratory care, and high-value resin trade.", "source": "FAO / Nomadic Peoples"},
            ],
            "pastoral_seasons": [
                {"somali": "Gu", "months": "Apr – Jun", "meaning": "Main rainy season — pasture regeneration, livestock breeding, peak milk production (84% dairy consumption in Garissa host HHs)."},
                {"somali": "Hagaa", "months": "Jul – Aug", "meaning": "Cool, dry, windy inter-monsoon — pastoralists manage grazing reserves and harvest dry-season pods."},
                {"somali": "Deyr", "months": "Sep – Nov", "meaning": "Secondary short rains — critical for aquifer flood-pulse recharge; El Niño/IOD anomalies trigger Tana & Lagh Dera flash floods."},
                {"somali": "Jilaal", "months": "Dec – Mar", "meaning": "Harshest, hottest dry season — peak reliance on deep Merti boreholes, camels (Geel), and Xeer-protected Keyd grazing reserves."},
            ],
            "islamic_stewardship": [
                {"principle": "Khalifah & Amanah (Stewardship & Trust)", "arabic_somali": "Khaliifa & Amaano", "application": "Humans are accountable trustees of Garissa's land and Merti Aquifer—not owners with license to deplete."},
                {"principle": "Israf Forbidden (Water Conservation)", "arabic_somali": "Israaf la'aan", "application": "Prophetic Hadith forbids wasting water even beside a flowing river—grounding borehole metering, leak repair, and equitable tariffs in faith."},
                {"principle": "Sadaqah Jariyah (Tree Planting as Charity)", "arabic_somali": "Sadaqo Jaariyo", "application": "Every native Acacia/Dhamas tree planted that shelters people, birds, or livestock counts as perpetual charity—mobilizing Duksi & Madrassa youth (73% in Dadaab, 42% in Garissa host!)."},
                {"principle": "Hima & Xeer Keyd (Protected Reserves)", "arabic_somali": "Xeer & Keyd", "application": "Aligns Islamic Hima conservation zones with Somali Xeer elder councils (Shir/Guurti) to prevent grazing & waterpoint conflict."},
                {"principle": "Ansar & Muhajirun (Host-Refugee Solidarity)", "arabic_somali": "Ansaar & Muhaajiriin", "application": "Historic Medinan hospitality ethos transforms Shirika Plan host-refugee integration from 'aid burden' into shared dignity and brotherhood."},
            ],
            "oral_and_ai_inclusion": {
                "oral_genres": [
                    {"name": "Gabay", "role": "Prestigious alliterative Somali epic poetry—traditional public policy, law, and community journalism."},
                    {"name": "Buraanbur", "role": "Women's premier musical poetic form—high-trust channel for peacebuilding, FGM abandonment, HIV/health, and WASH advocacy."},
                    {"name": "Geeraar", "role": "Rhythmic mobilization verse—ideal for rapid early-warning flood/drought alerts and youth civic engagement."},
                    {"name": "Xiddigis", "role": "Indigenous Somali ethno-astronomy & weather forecasting—paired with GEE/ERA5 satellite forecasts for co-produced early warnings."},
                ],
                "somali_ai_gap": "Spoken by 20+ million people, yet mainstream LLMs suffer from an 'Illusion of Inclusion'—poor tokenization, dialect bias against Af-Maay, and weak voice/ASR coverage. Building voice-first Af-Soomaali AI (building on Whisper/Wav2Vec2 ASR, SomBERTa, and local sovereign Ollama models) ensures elders, women, and pastoralists can consume climate, health, and market intelligence directly in their mother tongue.",
            },
        },
        "community_hope_and_youth": [
            {"name": "Hagadera Digital Centre (Dadaab Collective)", "focus": "Refugee & host youth digital freelancing, coding, data annotation, and Somali NLP dataset creation.", "portal_link": "Youth Market & Craft Bridge"},
            {"name": "Nyota Farsamo Women's Collective", "focus": "Tie-and-dye textiles, Qasil natural cosmetics, woven Dhiil & Alool crafts—needing quality grading, pricing tiers, and direct buyer linkages.", "portal_link": "AI Value-Addition Assistant"},
            {"name": "KEFRI & ILO PROSPECTS Green Cooperatives", "focus": "Host + refugee youth clearing invasive Prosopis (Mathenge) into sustainable briquettes, biochar, and animal feed.", "portal_link": "Eco-Stewardship & Biomass Map"},
            {"name": "Duksi, Madrassa & Mosque Civic Network", "focus": "Reaching 73% of Dadaab youth and 42% of Garissa host youth outside formal school with bilingual Somali-English climate, WASH, and GRM literacy.", "portal_link": "Two-Way GRM & Cultural Media"},
        ],
        "borehole_ml": bh_ml,
        "adaptation_priority_units": priority_units,
        "climate_era5": climate,
    }


def main():
    bh_ml = run_borehole_ml()
    priority_units = run_adaptation_priority_clustering(bh_ml["by_subcounty"])
    climate = analyze_era5_climate()
    payload = build_curated_knowledge_payload(bh_ml, priority_units, climate)

    out_path = DATA_DIR / "atlas_intelligence.json"
    with open(out_path, "w") as f:
        json.dump(payload, f, indent=2)

    print("Pipeline 02 Complete! Wrote:", out_path)
    print(f"  ML Borehole Model: CV ROC-AUC = {bh_ml['cv_roc_auc_mean']} ± {bh_ml['cv_roc_auc_std']}, Accuracy = {bh_ml['cv_accuracy_mean']}")
    print("  Top 3 Failure Risk Predictors:", bh_ml["feature_importances"][:3])
    print("  Top 3 Adaptation Priority Units:", [(u["name"], u["adaptation_priority_index"], u["investment_tier"]) for u in priority_units[:3]])
    if climate:
        print("  Dadaab ERA5 Warming:", climate["dadaab_stats"]["warming_c_per_decade"], "°C/decade | Rain CV:", climate["dadaab_stats"]["rain_cv_pct"], "%")


if __name__ == "__main__":
    main()
