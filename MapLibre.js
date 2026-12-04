// MapLibre.js — يجب تحميله بعد maplibre-gl و pmtiles
(function () {
  if (typeof maplibregl === 'undefined' || typeof pmtiles === 'undefined') {
    console.error('MapLibre.js: maplibregl أو pmtiles غير محمّلين');
    return;
  }
  window.pmtilesProtocol = new pmtiles.Protocol();
  maplibregl.addProtocol('pmtiles', pmtilesProtocol.tile);
  console.log('✅ pmtiles protocol registered');
})();