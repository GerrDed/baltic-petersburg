(() => {
  const form = document.getElementById('objectForm');
  const list = document.getElementById('objectList');
  const status = document.getElementById('loadStatus');
  const title = document.getElementById('formTitle');
  const message = document.getElementById('formMessage');
  const deleteButton = document.getElementById('deleteObject');
  const importFile = document.getElementById('importFile');
  let objects = [];
  let notice = 'Локальная база объектов Эстонии.';
  let selectedId = null;

  const fields = name => form.elements.namedItem(name);
  const splitLines = value => value.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function setMessage(text, error = false) {
    message.textContent = text;
    message.classList.toggle('error', error);
  }

  function clearForm() {
    form.reset();
    fields('country').value = 'Estonia';
    selectedId = null;
    title.textContent = 'Новый объект';
    deleteButton.disabled = true;
    setMessage('');
    renderList();
  }

  function renderList() {
    list.innerHTML = '';
    const query = document.getElementById('filterSearch').value.trim().toLocaleLowerCase('ru');
    const category = document.getElementById('filterCategory').value;
    const type = document.getElementById('filterType').value;
    const fromValue = document.getElementById('filterYearFrom').value;
    const toValue = document.getElementById('filterYearTo').value;
    const yearFrom = fromValue === '' ? null : Number(fromValue);
    const yearTo = toValue === '' ? null : Number(toValue);

    const filtered = objects.filter(item => {
      const searchable = (String(item.name || '') + ' ' + String(item.id || '')).toLocaleLowerCase('ru');
      if (query && !searchable.includes(query)) return false;
      if (category && item.category !== category) return false;
      if (type && item.type !== type) return false;
      if (yearFrom !== null && Number(item.year_end) < yearFrom) return false;
      if (yearTo !== null && Number(item.year_start) > yearTo) return false;
      return true;
    });

    document.getElementById('filterSummary').textContent =
      filtered.length === objects.length
        ? 'Показано: ' + filtered.length
        : 'Найдено: ' + filtered.length + ' из ' + objects.length;

    if (!objects.length) {
      list.innerHTML = '<p class="muted">Пока нет объектов. Создай первую запись или импортируй JSON.</p>';
      return;
    }
    if (!filtered.length) {
      list.innerHTML = '<p class="muted">По заданным условиям ничего не найдено.</p>';
      return;
    }
    filtered.forEach(item => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'object-item' + (item.id === selectedId ? ' active' : '');
      button.innerHTML = '<strong>' + esc(item.name) + '</strong><span>' +
        esc(item.id) + ' · ' + esc(item.category) + ' · ' + esc(item.year_start) + '–' + esc(item.year_end) + '</span>';
      button.addEventListener('click', () => editObject(item.id));
      list.appendChild(button);
    });
  }

  function editObject(id) {
    const item = objects.find(x => x.id === id);
    if (!item) return;
    selectedId = id;
    fields('name').value = item.name || '';
    fields('id').value = item.id || '';
    fields('country').value = item.country || 'Estonia';
    fields('category').value = item.category || 'cultural';
    fields('type').value = item.type || 'person';
    fields('year_start').value = item.year_start ?? '';
    fields('year_end').value = item.year_end ?? '';
    fields('lifespan').value = item.lifespan || '';
    fields('latitude').value = item.coordinates?.[0] ?? '';
    fields('longitude').value = item.coordinates?.[1] ?? '';
    fields('description').value = item.description || '';
    fields('sources').value = (item.sources || []).join('\n');
    fields('images').value = (item.images || []).join('\n');
    title.textContent = 'Редактирование объекта';
    deleteButton.disabled = false;
    setMessage('');
    renderList();
  }

  function readForm() {
    const start = Number(fields('year_start').value);
    const end = Number(fields('year_end').value);
    const lat = Number(fields('latitude').value);
    const lon = Number(fields('longitude').value);
    if (end < start) throw new Error('Конечный год не может быть раньше начального.');
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) throw new Error('Проверь широту: допустимо от −90 до 90.');
    if (!Number.isFinite(lon) || lon < -180 || lon > 180) throw new Error('Проверь долготу: допустимо от −180 до 180.');
    return {
      id: fields('id').value.trim(),
      name: fields('name').value.trim(),
      country: 'Estonia',
      category: fields('category').value,
      type: fields('type').value,
      year_start: start,
      year_end: end,
      lifespan: fields('lifespan').value.trim() || undefined,
      coordinates: [lat, lon],
      description: fields('description').value.trim(),
      sources: splitLines(fields('sources').value),
      images: splitLines(fields('images').value)
    };
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    try {
      const item = readForm();
      const duplicate = objects.find(x => x.id === item.id && x.id !== selectedId);
      if (duplicate) throw new Error('Такой ID уже существует. Укажи уникальный идентификатор.');
      if (selectedId) {
        const index = objects.findIndex(x => x.id === selectedId);
        if (index >= 0) objects[index] = item;
      } else {
        objects.push(item);
      }
      selectedId = item.id;
      title.textContent = 'Редактирование объекта';
      deleteButton.disabled = false;
      renderList();
      setMessage('Изменения внесены в редактор. Не забудь экспортировать JSON.');
    } catch (error) {
      setMessage(error.message, true);
    }
  });

  deleteButton.addEventListener('click', () => {
    if (!selectedId) return;
    const item = objects.find(x => x.id === selectedId);
    if (!confirm('Удалить объект «' + (item?.name || selectedId) + '»?')) return;
    objects = objects.filter(x => x.id !== selectedId);
    clearForm();
    setMessage('Объект удалён из текущей сессии. Экспортируй JSON, чтобы сохранить результат.');
  });

  ['filterSearch', 'filterCategory', 'filterType', 'filterYearFrom', 'filterYearTo'].forEach(id => {
    const control = document.getElementById(id);
    control.addEventListener('input', renderList);
    control.addEventListener('change', renderList);
  });
  document.getElementById('clearFilters').addEventListener('click', () => {
    document.getElementById('filterSearch').value = '';
    document.getElementById('filterCategory').value = '';
    document.getElementById('filterType').value = '';
    document.getElementById('filterYearFrom').value = '';
    document.getElementById('filterYearTo').value = '';
    renderList();
  });

  document.getElementById('newObject').addEventListener('click', clearForm);
  document.getElementById('resetForm').addEventListener('click', () => selectedId ? editObject(selectedId) : clearForm());
  document.getElementById('importButton').addEventListener('click', () => importFile.click());
  importFile.addEventListener('change', async () => {
    const file = importFile.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed || !Array.isArray(parsed.objects)) throw new Error('В JSON должен быть массив objects.');
      objects = parsed.objects;
      notice = parsed.notice || notice;
      selectedId = null;
      clearForm();
      status.textContent = 'Импортировано записей: ' + objects.length + ' (' + file.name + ')';
      setMessage('Файл импортирован. Проверь записи и экспортируй результат после редактирования.');
    } catch (error) {
      setMessage('Ошибка импорта: ' + error.message, true);
    } finally {
      importFile.value = '';
    }
  });

  document.getElementById('exportButton').addEventListener('click', () => {
    const payload = JSON.stringify({ notice, objects }, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'objects.json';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setMessage('JSON экспортирован. Замени им файл data/objects.json в папке проекта.');
  });

  async function init() {
    try {
      const response = await fetch('./data/objects.json');
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      objects = Array.isArray(data.objects) ? data.objects : [];
      notice = data.notice || notice;
      status.textContent = 'Загружено записей: ' + objects.length;
      renderList();
    } catch (error) {
      status.textContent = 'Не удалось автоматически загрузить JSON. Используй «Импорт JSON».';
      renderList();
      setMessage('Запусти проект через локальный сервер: py -m http.server 8000. ' + error.message, true);
    }
  }
  init();
})();