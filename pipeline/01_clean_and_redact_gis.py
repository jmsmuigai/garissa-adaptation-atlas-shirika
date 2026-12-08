#!/usr/bin/env python3
"""
Garissa Adaptation Atlas & Shirika Plan Sovereign Integration System
Pipeline 01: GIS Cleaning, PII Redaction (Kenya DPA 2019), and Web-Optimized GeoJSON Export

Sources:
- Garissa County GIS Directorate & Water Telemetry (boreholes_updated.geojson, water_pans_updated.geojson,
  garissa_subcounties.geojson, idp_camps_risk_assessed.geojson, rivers.geojson, mosques_risk_assessed.geojson,
  wildlife_risk_assessed.geojson, subcounty_resource_counts.csv)
- REACH Kenya June/Nov 2026 MSNA / MSNI / WASH / AAP Factsheets (Garissa Host & Dadaab Refugee Strata)

Privacy-by-Design:
- Explicitly strips all personal contact names and telephone numbers (Contact1name, Contact1telephonenumber,
  Contact2name, Contact2telephonenumber) before exporting public-safe GeoJSON for GitHub/web hosting.
"""

import json
import os
import csv
import math
from pathlib import Path
from collections import Counter, defaultdict

SRC_DIR = Path("/Users/james/garissa_local_workdir/OUTPUT")
OUT_ROOT = Path("/Users/james/SHIRIKA PLAN/garissa-adaptation-atlas")
GIS_OUT = OUT_ROOT / "docs" / "data" / "gis"
DATA_OUT = OUT_ROOT / "docs" / "data"
GIS_OUT.mkdir(parents=True, exist_ok=True)
DATA_OUT.mkdir(parents=True, exist_ok=True)


def to_float(v):
    if v in (None, "", "#NULL!", "N/A", "nan", "None"):
        return None
    try:
        val = float(str(v).strip())
        return None if math.isnan(val) or math.isinf(val) else val
    except Exception:
        return None


def norm_subcounty(val):
    s = str(val or "").strip().lower()
    if any(k in s for k in ["dadaab", "daadab"]):
        return "Dadaab"
    if any(k in s for k in ["balam", "mbalam"]):
        return "Balambala"
    if any(k in s for k in ["lagdera", "lagadera", "modogashe"]):
        return "Lagdera"
    if any(k in s for k in ["township", "garissa"]):
        return "Garissa Township"
    if "fafi" in s:
        return "Fafi"
    if "ijara" in s:
        return "Ijara"
    if "hulugho" in s:
        return "Hulugho"
    return "Other / Unspecified"


def norm_power(val):
    s = str(val or "").strip().lower()
    if s in ("", "unknown", "none", "0"):
        return "Unknown"
    if "no" in s and "power" in s or s == "no":
        return "No Power / Handpump"
    if "hyb" in s or ("solar" in s and "gen" in s) or s == "hy":
        return "Hybrid (Solar + Diesel)"
    if "solar" in s:
        return "Solar"
    if "gen" in s or "diesel" in s or "lester" in s:
        return "Diesel Generator"
    if "util" in s or "electr" in s:
        return "Grid Electricity"
    return "Other"


def norm_func(val):
    s = str(val or "").strip().lower()
    if s in ("yes", "fun", "functional"):
        return "Functional"
    if s in ("par", "partial", "partially functional"):
        return "Partially Functional"
    if s in ("no", "non", "non-functional"):
        return "Non-Functional"
    return "Unknown"


def round_coords(coords, precision=4):
    if isinstance(coords[0], (int, float)):
        return [round(coords[0], precision), round(coords[1], precision)]
    return [round_coords(c, precision) for c in coords]


def simplify_ring(ring, step=2):
    if len(ring) <= 12:
        return ring
    out = ring[::step]
    if out[-1] != ring[-1]:
        out.append(ring[-1])
    return out


def simplify_geom(geom, precision=4, step=1):
    if not geom or "coordinates" not in geom:
        return geom
    gtype = geom["type"]
    c = geom["coordinates"]
    if gtype == "Point":
        return {"type": "Point", "coordinates": round_coords(c, precision)}
    if gtype == "LineString":
        pts = c[::step] if step > 1 and len(c) > 8 else c
        if pts[-1] != c[-1]:
            pts.append(c[-1])
        return {"type": "LineString", "coordinates": round_coords(pts, precision)}
    if gtype == "Polygon":
        return {"type": "Polygon", "coordinates": [round_coords(simplify_ring(r, step), precision) for r in c]}
    if gtype == "MultiPolygon":
        return {
            "type": "MultiPolygon",
            "coordinates": [[round_coords(simplify_ring(r, step), precision) for r in poly] for poly in c],
        }
    return geom


def process_boreholes():
    src = SRC_DIR / "boreholes_updated.geojson"
    raw = json.load(open(src))
    cleaned_features = []
    summary = {
        "total": 0,
        "by_subcounty": Counter(),
        "by_power": Counter(),
        "by_status": Counter(),
        "total_hh_served": 0,
        "total_camels_day": 0,
        "total_cattle_day": 0,
        "total_goats_sheep_day": 0,
        "depths_m": [],
        "yields_m3_hr": [],
        "pii_fields_redacted": [
            "Contact1name",
            "Contact1telephonenumber",
            "Contact2name",
            "Contact2telephonenumber",
        ],
    }

    for ft in raw.get("features", []):
        p = ft.get("properties", {})
        geom = ft.get("geometry")
        if not geom or geom.get("type") != "Point":
            continue
        lon, lat = geom["coordinates"][:2]
        if not (-2.5 <= lat <= 2.5 and 38.0 <= lon <= 42.0):
            continue

        sc = norm_subcounty(p.get("SubCounty"))
        power = norm_power(p.get("TypeofPower"))
        status = norm_func(p.get("Isthewaterschemecurrentlyfunctional"))
        depth = to_float(p.get("Boreholeorwelldepthmeters"))
        if depth is not None and not (5 <= depth <= 600):
            depth = None
        yld = to_float(p.get("Productionofsystemyieldordischargemeterscubedhour"))
        if yld is not None and not (0 < yld <= 200):
            yld = None
        hh = to_float(p.get("Totalnumberofhouseholdscurrentlyservedfromthescheme")) or 0
        camels = to_float(p.get("Estimatednumberofcamelsusingschemeperday")) or 0
        cattle = to_float(p.get("Estimatednumberofcattleusingschemeperday")) or 0
        shoats = to_float(p.get("Estimatednumberofgoatssheepusingwaterpointperday")) or 0
        breaks = to_float(p.get("Howmanytimeshasthewaterschemebrokeninthelastyear")) or 0
        seasonal_fail = str(p.get("Isthisaseasonalwaterschemethatcommonlyfailsinthedryseason") or "").strip().lower() == "yes"
        hrs_day = to_float(p.get("Howmanyhoursperdaydoesthepumprunonaverage"))
        tariff = to_float(p.get("WhatisthetariffamountinKES"))
        sensor = str(p.get("Isasensorinstalledatthesite") or "No").strip()
        mgmt = str(p.get("Managementbody") or "Unknown").strip()

        clean_props = {
            "id": p.get("Sno"),
            "village": str(p.get("Village") or "Unnamed Borehole").strip(),
            "ward": str(p.get("Ward") or "").strip(),
            "sub_county": sc,
            "rural_urban": str(p.get("RuralUrban") or "Rural").strip(),
            "status": status,
            "power_type": power,
            "depth_m": round(depth, 1) if depth else None,
            "yield_m3_hr": round(yld, 1) if yld else None,
            "hh_served": int(hh),
            "camels_day": int(camels),
            "cattle_day": int(cattle),
            "shoats_day": int(shoats),
            "breakdowns_yr": int(breaks),
            "dry_season_failure": seasonal_fail,
            "pump_hours_day": round(hrs_day, 1) if hrs_day else None,
            "tariff_kes": round(tariff, 1) if tariff else None,
            "iot_sensor": sensor,
            "management": mgmt,
            "notes": str(p.get("Pleaseaddanotherrelevantnotesontheborehole") or "").strip()[:160],
        }

        cleaned_features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [round(lon, 5), round(lat, 5)]},
            "properties": clean_props,
        })

        summary["total"] += 1
        summary["by_subcounty"][sc] += 1
        summary["by_power"][power] += 1
        summary["by_status"][status] += 1
        summary["total_hh_served"] += int(hh)
        summary["total_camels_day"] += int(camels)
        summary["total_cattle_day"] += int(cattle)
        summary["total_goats_sheep_day"] += int(shoats)
        if depth:
            summary["depths_m"].append(depth)
        if yld:
            summary["yields_m3_hr"].append(yld)

    with open(GIS_OUT / "garissa_boreholes_clean.geojson", "w") as f:
        json.dump({"type": "FeatureCollection", "features": cleaned_features}, f)

    depths = sorted(summary["depths_m"])
    yields = sorted(summary["yields_m3_hr"])
    summary["median_depth_m"] = round(depths[len(depths) // 2], 1) if depths else None
    summary["max_depth_m"] = round(max(depths), 1) if depths else None
    summary["median_yield_m3_hr"] = round(yields[len(yields) // 2], 1) if yields else None
    del summary["depths_m"]
    del summary["yields_m3_hr"]
    summary["by_subcounty"] = dict(summary["by_subcounty"])
    summary["by_power"] = dict(summary["by_power"])
    summary["by_status"] = dict(summary["by_status"])
    return summary, cleaned_features


def process_subcounties_and_layers():
    # Load official resource counts CSV
    res_map = {}
    with open(SRC_DIR / "subcounty_resource_counts.csv") as f:
        for row in csv.DictReader(f):
            key = norm_subcounty(row["Sub-County Name"])
            res_map[key] = {
                "population": int(float(row["Population"])),
                "population_exposed_flood": int(float(row["Population_Exposed"])),
                "poverty_rate_pct": round(float(row["Poverty_Rate"]) * 100, 1),
                "food_poverty_pct": round(float(row["Food_Poverty_Rate"]) * 100, 1),
                "dominant_clans": row["Dominant Clans"],
                "wasting_rate_pct": float(row["Wasting_Rate_Pct"]),
                "prosopis_invasive_km2": float(row["Prosopis_Invasive_km2"]),
                "schools": int(float(row["Schools"])),
                "health_facilities": int(float(row["Health Facilities"])),
            }

    # Subcounties polygon layer
    sc_raw = json.load(open(SRC_DIR / "garissa_subcounties.geojson"))
    sc_feats = []
    for ft in sc_raw["features"]:
        sc_name = norm_subcounty(ft["properties"].get("sub_county"))
        props = {"sub_county": sc_name, **res_map.get(sc_name, {})}
        sc_feats.append({
            "type": "Feature",
            "geometry": simplify_geom(ft["geometry"], precision=4, step=2),
            "properties": props,
        })
    with open(GIS_OUT / "garissa_subcounties.geojson", "w") as f:
        json.dump({"type": "FeatureCollection", "features": sc_feats}, f)

    # Dadaab Refugee Camps polygons
    camps_raw = json.load(open(SRC_DIR / "idp_camps_risk_assessed.geojson"))
    camp_feats = []
    # Official June 2026 UNHCR / REACH Dadaab camp context (total Dadaab = 420,058)
    for ft in camps_raw["features"]:
        p = ft["properties"]
        camp_feats.append({
            "type": "Feature",
            "geometry": simplify_geom(ft["geometry"], precision=4, step=2),
            "properties": {
                "camp_name": p.get("Camp_Name") or p.get("Name"),
                "sub_county": "Dadaab",
                "flood_risk": p.get("Risk_Level"),
                "distance_to_flood_km": to_float(p.get("Distance_to_Flood_km")),
                "vulnerability_index": to_float(p.get("Vulnerability_Index")),
                "boreholes_within_2km": p.get("Boreholes_Within_2km"),
                "nearest_borehole": p.get("Nearest_Borehole"),
                "dist_nearest_bh_km": to_float(p.get("Dist_to_Nearest_Borehole_km")),
            },
        })
    with open(GIS_OUT / "dadaab_camps.geojson", "w") as f:
        json.dump({"type": "FeatureCollection", "features": camp_feats}, f)

    # Water Pans
    wp_raw = json.load(open(SRC_DIR / "water_pans_updated.geojson"))
    wp_feats = []
    for ft in wp_raw["features"]:
        p = ft["properties"]
        geom = ft.get("geometry")
        if not geom or geom.get("type") != "Point":
            continue
        lon, lat = geom["coordinates"][:2]
        if not (-2.5 <= lat <= 2.5 and 38.0 <= lon <= 42.0):
            continue
        wp_feats.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [round(lon, 4), round(lat, 4)]},
            "properties": {
                "name": str(p.get("Name") or "Water Pan").strip(),
                "sub_county": norm_subcounty(p.get("Sub-county")),
                "ward": str(p.get("ward") or "").strip(),
            },
        })
    with open(GIS_OUT / "garissa_water_pans.geojson", "w") as f:
        json.dump({"type": "FeatureCollection", "features": wp_feats}, f)

    # Rivers & Laghas (Tana River, Lagh Dera)
    riv_raw = json.load(open(SRC_DIR / "rivers.geojson"))
    riv_feats = []
    for ft in riv_raw["features"]:
        riv_feats.append({
            "type": "Feature",
            "geometry": simplify_geom(ft["geometry"], precision=4, step=2),
            "properties": {
                "basin": ft["properties"].get("MAJ_NAME") or "Tana / Lagh Dera",
                "sub_basin": ft["properties"].get("SUB_NAME") or "",
            },
        })
    with open(GIS_OUT / "garissa_rivers.geojson", "w") as f:
        json.dump({"type": "FeatureCollection", "features": riv_feats}, f)

    # Mosques (Faith & Community Civic Hubs)
    mosq_raw = json.load(open(SRC_DIR / "mosques_risk_assessed.geojson"))
    mosq_feats = []
    for ft in mosq_raw["features"]:
        p = ft["properties"]
        geom = ft.get("geometry")
        if not geom:
            continue
        mosq_feats.append({
            "type": "Feature",
            "geometry": simplify_geom(geom, precision=5),
            "properties": {
                "name": p.get("name") or "Community Mosque",
                "evacuation_center": p.get("evacuation_center") or p.get("evacuation_centre") or "Community Hub",
                "flood_risk": p.get("Risk_Level") or "Assessed",
            },
        })
    with open(GIS_OUT / "garissa_mosques.geojson", "w") as f:
        json.dump({"type": "FeatureCollection", "features": mosq_feats}, f)

    # Wildlife Sanctuaries (Hirola Antelope, etc.)
    wild_raw = json.load(open(SRC_DIR / "wildlife_risk_assessed.geojson"))
    wild_feats = []
    for ft in wild_raw["features"]:
        p = ft["properties"]
        wild_feats.append({
            "type": "Feature",
            "geometry": simplify_geom(ft["geometry"], precision=5),
            "properties": {
                "name": p.get("name"),
                "animal": p.get("animal"),
                "status": p.get("status"),
                "population_est": p.get("population_est"),
                "sub_county": norm_subcounty(p.get("sub_county")),
                "description": p.get("description"),
            },
        })
    with open(GIS_OUT / "garissa_wildlife.geojson", "w") as f:
        json.dump({"type": "FeatureCollection", "features": wild_feats}, f)

    # Extreme Flood Risk Zone (simplified for web)
    ext_raw = json.load(open(SRC_DIR / "extreme_risk_zone.geojson"))
    ext_feats = [
        {"type": "Feature", "geometry": simplify_geom(ft["geometry"], precision=4, step=3), "properties": {"zone": "Extreme Flood Risk"}}
        for ft in ext_raw["features"]
    ]
    with open(GIS_OUT / "garissa_flood_extreme.geojson", "w") as f:
        json.dump({"type": "FeatureCollection", "features": ext_feats}, f)

    return {
        "subcounties": len(sc_feats),
        "camps": len(camp_feats),
        "water_pans": len(wp_feats),
        "rivers": len(riv_feats),
        "mosques": len(mosq_feats),
        "wildlife": len(wild_feats),
        "flood_extreme_polys": len(ext_feats),
        "subcounty_table": res_map,
    }


def main():
    bh_summary, _ = process_boreholes()
    layer_summary = process_subcounties_and_layers()
    manifest = {
        "project": "Garissa Adaptation Atlas & Shirika Plan Sovereign Integration",
        "privacy_compliance": "Kenya Data Protection Act (2019) — All personal contact PII redacted prior to export",
        "boreholes_summary": bh_summary,
        "gis_layers": layer_summary,
    }
    with open(DATA_OUT / "gis_manifest.json", "w") as f:
        json.dump(manifest, f, indent=2)
    print("Pipeline 01 Complete!")
    print(json.dumps({
        "boreholes_clean": bh_summary["total"],
        "hh_served": bh_summary["total_hh_served"],
        "camels_day": bh_summary["total_camels_day"],
        "goats_sheep_day": bh_summary["total_goats_sheep_day"],
        "by_power": bh_summary["by_power"],
        "by_status": bh_summary["by_status"],
        "water_pans": layer_summary["water_pans"],
        "camps": layer_summary["camps"],
    }, indent=2))


if __name__ == "__main__":
    main()
