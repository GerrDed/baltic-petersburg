const { Map, View } = ol;
const { Tile: TileLayer, Vector: VectorLayer, Image: ImageLayer } = ol.layer;
const { OSM, Vector: VectorSource, ImageStatic } = ol.source;
const { Feature } = ol;
const { Point } = ol.geom;
const { Style, Circle: CircleStyle, Fill, Stroke } = ol.style;
const { fromLonLat, transformExtent } = ol.proj;

const categoryNames = { economic: 'Экономический', cultural: 'Культурный', military: 'Военный' };
const typeNames = { person: 'Персоналия', event: 'Событие', organization: 'Организация' };
const categoryColors = { economic: '#347b67', cultural: '#426f9a', military: '#a66b35' };

const markerSource = new VectorSource();
const markerLayer = new VectorLayer({
  source: markerSource,
  style: feature => {
    const color = categoryColors[feature.get('category')] || '#555';
    return new Style({
      image: new CircleStyle({ radius: 8, fill: new Fill({ color }), stroke: new Stroke({ color: '#ffffff', width: 2 }) })
    });
  }
});

const map = new Map({
  target: 'map',
  layers: [new TileLayer({ source: new OSM() }), markerLayer],
  view: new View({ center: fromLonLat([30.3141, 59.9386]), zoom: 12 })
});

let allObjects = [];
let selectedFeatureId = null;
let historicLayer = null;
let historicObjectUrl = null;

const yearInput = document.getElementById('year');
const yearLabel = document.getElementById('yearLabel');
const objectList = document.getElementById('objectList');
const resultCount = document.getElementById('resultCount');
const detail = document.getElementById('detail');
const historicToggle = document.getElementById('historicToggle');
const historicFile = document.getElementById('historicFile');
const historicOpacity = document.getElementById('historicOpacity');
const opacityLabel = document.getElementById('opacityLabel');
const fileStatus = document.getElementById('fileStatus');

function checkedValues(selector) {
  return [...document.querySelectorAll(selector + ':checked')].map(el => el.value);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
  }[ch]));
}

function showDetails(item) {
  const sources = (item.sources || []).map(s => `<li>${escapeHtml(s)}</li>`).join('');
  const images = (item.images || []).length
    ? item.images.map(src => `<img class="detail-image" src="${escapeHtml(src)}" alt="">`).join('')
    : '<p class="hint">Изображения пока не добавлены.</p>';
  detail.innerHTML = `
    <article class="detail-card">
      <h2>${escapeHtml(item.name)}</h2>
      <div class="meta">${typeNames[item.type] || item.type} · ${categoryNames[item.category] || item.category}<br>
      ${item.year_start}${item.year_end !== item.year_start ? '–' + item.year_end : ''}</div>
      <span class="tag">Эстония</span>
      <span class="tag">${categoryNames[item.category] || item.category}</span>
      <p>${escapeHtml(item.description || 'Описание пока не добавлено.')}</p>
      <h3>Изображения</h3>${images}
      <h3>Источники и литература</h3>
      <ul>${sources || '<li>Источники пока не добавлены.</li>'}</ul>
      <p class="hint">Координаты: ${item.coordinates[0].toFixed(5)}, ${item.coordinates[1].toFixed(5)}</p>
    </article>`;
}

function selectObject(item, feature) {
  selectedFeatureId = item.id;
  map.getView().animate({ center: feature.getGeometry().getCoordinates(), zoom: Math.max(map.getView().getZoom(), 15), duration: 350 });
  showDetails(item);
  document.querySelectorAll('.object-item').forEach(button => {
    button.classList.toggle('active', button.dataset.id === item.id);
  });
}

function render() {
  const year = Number(yearInput.value);
  yearLabel.textContent = year;
  const categories = checkedValues('.category');
  const types = checkedValues('.type');
  const country = document.getElementById('country').value;
  const visible = allObjects.filter(item =>
    item.country === country && categories.includes(item.category) && types.includes(item.type) &&
    item.year_start <= year && item.year_end >= year
  );

  markerSource.clear();
  objectList.innerHTML = '';

  visible.forEach(item => {
    const feature = new Feature({ geometry: new Point(fromLonLat([item.coordinates[1], item.coordinates[0]])) });
    feature.setProperties({ id: item.id, category: item.category, name: item.name });
    markerSource.addFeature(feature);

    const button = document.createElement('button');
    button.className = 'object-item' + (selectedFeatureId === item.id ? ' active' : '');
    button.dataset.id = item.id;
    button.innerHTML = `<strong>${escapeHtml(item.name)}</strong><span>${typeNames[item.type] || item.type} · ${categoryNames[item.category] || item.category}</span>`;
    button.addEventListener('click', () => selectObject(item, feature));
    objectList.appendChild(button);
  });

  resultCount.textContent = `Найдено объектов: ${visible.length}`;
  if (!visible.length) objectList.innerHTML = '<p class="hint">Для выбранных фильтров объектов нет.</p>';

  if (selectedFeatureId && !visible.some(item => item.id === selectedFeatureId)) {
    selectedFeatureId = null;
    detail.innerHTML = '<div class="empty-state"><div class="empty-icon">⌖</div><h2>Выберите объект</h2><p>Объект скрыт текущими фильтрами.</p></div>';
  }
}

map.on('singleclick', event => {
  const feature = map.forEachFeatureAtPixel(event.pixel, candidate => candidate, { hitTolerance: 5 });
  if (!feature) return;
  const item = allObjects.find(object => object.id === feature.get('id'));
  if (item) selectObject(item, feature);
});

function loadHistoricImage(file) {
  if (historicObjectUrl) URL.revokeObjectURL(historicObjectUrl);
  historicObjectUrl = URL.createObjectURL(file);
  // Тестовая область: приблизительный охват центрального Петербурга.
  const extent = transformExtent([30.20, 59.86, 30.48, 60.02], 'EPSG:4326', 'EPSG:3857');
  if (historicLayer) map.removeLayer(historicLayer);
  historicLayer = new ImageLayer({
    source: new ImageStatic({ url: historicObjectUrl, imageExtent: extent, projection: 'EPSG:3857' }),
    opacity: Number(historicOpacity.value) / 100,
    visible: historicToggle.checked
  });
  map.getLayers().insertAt(1, historicLayer);
  historicToggle.disabled = false;
  historicOpacity.disabled = false;
  fileStatus.textContent = `Загружено: ${file.name}. Масштаб и положение пока условные.`;
}

async function start() {
  try {
    const response = await fetch('data/objects.json');
    if (!response.ok) throw new Error('Не удалось загрузить data/objects.json');
    const data = await response.json();
    allObjects = data.objects || [];
    if (data.notice) console.info(data.notice);
    render();
  } catch (error) {
    resultCount.textContent = 'Ошибка загрузки данных';
    objectList.innerHTML = `<p class="hint">${escapeHtml(error.message)}. Запускайте сайт через локальный сервер, а не двойным щелчком по index.html.</p>`;
    console.error(error);
  }
}

document.querySelectorAll('.category, .type').forEach(el => el.addEventListener('change', render));
yearInput.addEventListener('input', render);
document.getElementById('country').addEventListener('change', render);
historicFile.addEventListener('change', event => {
  const file = event.target.files && event.target.files[0];
  if (file) loadHistoricImage(file);
});
historicToggle.addEventListener('change', () => {
  if (historicLayer) historicLayer.setVisible(historicToggle.checked);
});
historicOpacity.addEventListener('input', () => {
  const value = Number(historicOpacity.value);
  opacityLabel.textContent = `${value}%`;
  if (historicLayer) historicLayer.setOpacity(value / 100);
});

window.addEventListener('beforeunload', () => {
  if (historicObjectUrl) URL.revokeObjectURL(historicObjectUrl);
});

start();
