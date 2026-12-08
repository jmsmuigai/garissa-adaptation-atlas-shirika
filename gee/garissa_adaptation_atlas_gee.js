/**
 * ============================================================================
 * GARISSA ADAPTATION ATLAS & SHIRIKA PLAN — GOOGLE EARTH ENGINE (GEE) SUITE
 * ============================================================================
 * Purpose: Open-science satellite monitoring for Garissa County & Dadaab
 *          (Dagahaley, Hagadera, Ifo 1, Ifo 2) supporting GISEDP & Shirika Plan.
 *
 * Modules:
 *  1. Multi-Temporal Vegetation & Land Degradation (MODIS MOD13Q1 NDVI 2001-2026)
 *  2. Camp Buffer Woodfuel / Tree-Cover Pressure (Hansen GFC + Sentinel-2 NBR/NDVI)
 *  3. Hydro-Climatic & Merti Aquifer Recharge Proxy (CHIRPS Rainfall + GRACE TWS)
 *  4. Tana River & Lagh Dera Flood Inundation & Prosopis (Mathenge) Corridor
 *
 * Usage: Paste into https://code.earthengine.google.com/ and click Run.
 * Author: Garissa GIS & Sovereign GeoAI Command Center (2026)
 * ============================================================================
 */

// 1. Define Garissa County & Dadaab Refugee Camp Study Areas
var garissaAOI = ee.Geometry.Rectangle([38.65, -2.15, 41.05, 1.05]);

var dadaabCamps = ee.FeatureCollection([
  ee.Feature(ee.Geometry.Point([40.296, 0.185]), {name: 'Dagahaley', type: 'Camp'}),
  ee.Feature(ee.Geometry.Point([40.312, 0.118]), {name: 'Ifo 1', type: 'Camp'}),
  ee.Feature(ee.Geometry.Point([40.348, 0.135]), {name: 'Ifo 2', type: 'Camp'}),
  ee.Feature(ee.Geometry.Point([40.370, 0.008]), {name: 'Hagadera', type: 'Camp'}),
  ee.Feature(ee.Geometry.Point([39.646, -0.453]), {name: 'Garissa Town', type: 'Host Hub'})
]);

// Concentric woodfuel & grazing pressure buffers (5 km, 15 km, 25 km) around Dadaab
var dadaabCenter = ee.Geometry.Point([40.33, 0.11]);
var buffer5km  = dadaabCenter.buffer(5000);
var buffer15km = dadaabCenter.buffer(15000);
var buffer25km = dadaabCenter.buffer(25000);

Map.setCenter(40.15, -0.15, 8);
Map.setOptions('HYBRID');

// ----------------------------------------------------------------------------
// MODULE 1: Multi-Temporal Land Degradation (MODIS NDVI Trend 2001-2026)
// ----------------------------------------------------------------------------
var modisNDVI = ee.ImageCollection('MODIS/061/MOD13Q1')
  .filterBounds(garissaAOI)
  .filterDate('2001-01-01', '2026-10-31')
  .select('NDVI')
  .map(function(img) {
    var year = ee.Number(img.date().get('year')).subtract(2001);
    return img.multiply(0.0001)
      .addBands(ee.Image.constant(year).float().rename('t'))
      .copyProperties(img, ['system:time_start']);
  });

// Linear regression slope (NDVI change per year: negative = degradation/browning)
var ndviTrend = modisNDVI.select(['t', 'NDVI']).reduce(ee.Reducer.linearFit());
var ndviSlope = ndviTrend.select('scale').clip(garissaAOI);

Map.addLayer(ndviSlope, {
  min: -0.004, max: 0.004,
  palette: ['#b91c1c', '#f59e0b', '#fef3c7', '#6ee7b7', '#047857']
}, '1. MODIS NDVI Trend 2001-2026 (Red=Degradation, Green=Prosopis/Greening)');

// ----------------------------------------------------------------------------
// MODULE 2: Deforestation & Canopy Loss (Hansen GFC + Sentinel-2 Dry-Season)
// ----------------------------------------------------------------------------
var hansen = ee.Image('UMD/hansen/global_forest_change_2023_v1_11').clip(garissaAOI);
var treeCover2000 = hansen.select('treecover2000').updateMask(hansen.select('treecover2000').gt(5));
var treeLoss = hansen.select('loss').updateMask(hansen.select('loss'));

Map.addLayer(treeCover2000, {min: 5, max: 50, palette: ['#ecfccb', '#4d7c0f', '#14532d']}, '2a. Baseline Woody Cover (Hansen)', false);
Map.addLayer(treeLoss, {palette: ['#ef4444']}, '2b. Woody Cover Loss (2001-2023)');

// Sentinel-2 Dry-Season (Jilaal) NDVI around Dadaab Woodfuel Buffers
var s2Dry = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(buffer25km)
  .filterDate('2025-01-01', '2026-03-31')
  .filter(ee.Filter.calendarRange(1, 3, 'month')) // Jilaal dry season
  .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 15))
  .median()
  .clip(buffer25km);

var s2NDVI = s2Dry.normalizedDifference(['B8', 'B4']).rename('S2_NDVI');
Map.addLayer(s2NDVI, {min: 0.05, max: 0.45, palette: ['#78350f', '#d97706', '#fde68a', '#22c55e', '#15803d']}, '2c. Sentinel-2 Jilaal Vegetation (Dadaab 25km Buffer)');

// ----------------------------------------------------------------------------
// MODULE 3: CHIRPS Rainfall Anomaly & GRACE Groundwater Storage (Merti Aquifer)
// ----------------------------------------------------------------------------
var chirps = ee.ImageCollection('UCSB-CHG/CHIRPS/DAILY')
  .filterBounds(garissaAOI)
  .filterDate('2000-01-01', '2026-10-31');

// Annual Rainfall Chart for Dadaab / Merti Recharge Basin
var years = ee.List.sequence(2000, 2025);
var annualRain = ee.FeatureCollection(years.map(function(y) {
  var start = ee.Date.fromYMD(y, 1, 1);
  var end   = start.advance(1, 'year');
  var total = chirps.filterDate(start, end).sum().reduceRegion({
    reducer: ee.Reducer.mean(),
    geometry: buffer25km,
    scale: 5000
  }).get('precipitation');
  return ee.Feature(null, {year: y, rainfall_mm: total});
}));
print(ui.Chart.feature.byFeature(annualRain, 'year', 'rainfall_mm')
  .setChartType('ColumnChart')
  .setOptions({
    title: 'Dadaab / Merti Basin Annual Rainfall (CHIRPS, 2000-2025)',
    hAxis: {title: 'Year'},
    vAxis: {title: 'Annual Precipitation (mm)'},
    colors: ['#0284c7']
  }));

// NASA GRACE Mascon Liquid Water Equivalent Thickness (Regional Aquifer Storage)
var grace = ee.ImageCollection('NASA/GRACE/MASS_GRIDS_V04/MASCON_CRI')
  .filterDate('2002-04-01', '2025-12-31')
  .select('lwe_thickness');
print(ui.Chart.image.series({
  imageCollection: grace,
  region: garissaAOI,
  reducer: ee.Reducer.mean(),
  scale: 50000
}).setOptions({
  title: 'Garissa & Merti Aquifer Regional Water Storage Anomaly (NASA GRACE cm)',
  vAxis: {title: 'Liquid Water Equivalent Anomaly (cm)'},
  colors: ['#0f766e']
}));

// ----------------------------------------------------------------------------
// MODULE 4: Surface Water & Flood Extent (JRC GSW) + Camps Overlay
// ----------------------------------------------------------------------------
var jrc = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').clip(garissaAOI);
Map.addLayer(jrc.select('occurrence').updateMask(jrc.select('occurrence').gt(1)),
  {min: 1, max: 100, palette: ['#bae6fd', '#0284c7', '#1e3a8a']},
  '4. Tana River & Lagh Dera Surface Water Occurrence');

Map.addLayer(buffer25km, {color: 'f59e0b'}, 'Dadaab 25km Eco-Buffer', false);
Map.addLayer(dadaabCamps, {color: 'ef4444'}, 'Dadaab Camps & Garissa Hub');

// Export summary CSV to Google Drive for Garissa Adaptation Atlas Portal sync
Export.table.toDrive({
  collection: annualRain,
  description: 'Garissa_Dadaab_CHIRPS_Annual_Rainfall_2000_2025',
  fileFormat: 'CSV'
});
