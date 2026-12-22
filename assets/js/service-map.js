/* Service area map: Leaflet + OpenStreetMap tiles, linked to the city list.
   City names and ZIP codes are read from the list, so the HTML stays the only source. */
(() => {
  'use strict';

  const root = document.querySelector('[data-area-map]');
  if (!root || !window.L) return;

  const canvas = root.querySelector('[data-area-map-canvas]');
  const status = root.querySelector('[data-area-map-status]');
  const reset = root.querySelector('[data-area-map-reset]');
  const cities = [...document.querySelectorAll('[data-area-city]')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const isTouch = matchMedia('(pointer: coarse)').matches;
  const overviewText = status.textContent;

  // Bounds of the 19 cities, used until the outlines load
  let overview = L.latLngBounds([33.535, -118.12], [33.948, -117.62]);

  canvas.replaceChildren();
  // The wheel always scrolls the page. On touch screens one finger scrolls the
  // page and two fingers move and zoom the map.
  const map = L.map(canvas, {
    scrollWheelZoom: false,
    dragging: !isTouch,
    zoomSnap: 0.25,
    minZoom: 8,
    maxZoom: 18,
  });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
  }).addTo(map);
  map.fitBounds(overview, { padding: [8, 8] });

  const layers = new Map();
  let selected = null; // chosen by the user; stays until reset
  let reading = null; // city currently in view in the list

  const nameOf = (city) => city.querySelector('[data-area-name]').textContent.trim();

  const paint = () => {
    const current = selected || reading;
    layers.forEach((layer, id) => {
      layer.getElement()?.classList.toggle('is-active', id === current);
      if (id === current) layer.bringToFront();
    });
    const city = current && document.getElementById(current);
    status.textContent = city ? nameOf(city) : overviewText;
    reset.hidden = !selected;
  };

  const showAll = () => {
    selected = null;
    map.closePopup();
    map.fitBounds(overview, { padding: [8, 8], animate: !reduced.matches });
    paint();
  };

  const popupFor = (city) => {
    const box = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = nameOf(city);
    const zips = document.createElement('p');
    zips.textContent = `ZIP codes: ${city.querySelector('[data-area-zips]').textContent.trim()}`;
    const link = document.createElement('a');
    link.href = `#${city.id}`;
    link.textContent = 'See neighborhoods';
    box.append(title, zips, link);
    return box;
  };

  const select = (id, zoom) => {
    const layer = layers.get(id);
    if (!layer) return;
    selected = id;
    if (zoom) {
      map.fitBounds(layer.getBounds(), { padding: [24, 24], animate: !reduced.matches });
      layer.openPopup(layer.getBounds().getCenter());
    }
    paint();
  };

  reset.addEventListener('click', () => {
    showAll();
    canvas.focus({ preventScroll: true }); // the button hides itself
  });

  // Keep the overview framed when the panel changes size
  new ResizeObserver(() => {
    map.invalidateSize({ animate: false });
    if (!selected) map.fitBounds(overview, { padding: [8, 8], animate: false });
  }).observe(canvas);

  fetch(root.dataset.areaMap)
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status))))
    .then((data) => {
      const group = L.geoJSON(data, {
        style: { className: 'area-map__city' },
        onEachFeature: (feature, layer) => {
          const id = `city-${feature.properties.id}`;
          const city = document.getElementById(id);
          if (!city) return;
          layers.set(id, layer);
          layer.bindTooltip(nameOf(city), { sticky: true });
          layer.bindPopup(popupFor(city), { maxWidth: 240 });
          layer.on('click', () => select(id, false));
        },
      }).addTo(map);
      overview = group.getBounds();
      if (!selected) map.fitBounds(overview, { padding: [8, 8], animate: false });

      cities.forEach((city) => {
        const button = city.querySelector('[data-area-show]');
        if (!button || !layers.has(city.id)) return;
        button.hidden = false;
        button.addEventListener('click', () => {
          select(city.id, true);
          // Stacked layout: the map sits below the list
          const box = root.getBoundingClientRect();
          if (box.top > innerHeight * 0.6 || box.bottom < innerHeight * 0.4) {
            root.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'start' });
            canvas.focus({ preventScroll: true });
          }
        });
      });

      // Highlight the city being read
      const seen = new Set();
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((e) => (e.isIntersecting ? seen.add(e.target.id) : seen.delete(e.target.id)));
        const next = cities.find((c) => seen.has(c.id))?.id || null;
        if (next === reading) return;
        reading = next;
        paint();
      }, { rootMargin: '-35% 0px -60% 0px' });
      cities.forEach((city) => observer.observe(city));
    })
    .catch(() => {}); // the base map still works without outlines
})();
