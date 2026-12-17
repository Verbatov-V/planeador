(() => {
  'use strict';
  if (window.__productivityToolsInstalled) return;
  if (typeof db === 'undefined' || !db || !Array.isArray(db.tasks) ||
      typeof renderAll !== 'function' || typeof taskCard !== 'function') {
    console.error('No se pudieron instalar las herramientas de productividad.');
    return;
  }
  window.__productivityToolsInstalled = true;

  const escHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[c]));
  const todayKey = () => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  };
  const isOverdue = task => !!task.due && task.due < todayKey() && task.status !== 'done';
  let overdueOnly = false;

  // ---------- Global search ----------
  const launch = document.createElement('button');
  launch.type = 'button';
  launch.id = 'globalSearchLaunch';
  launch.className = 'global-search-launch';
  launch.innerHTML = '<span>⌕ Buscar en tu espacio</span><kbd>Ctrl K</kbd>';
  launch.setAttribute('aria-label','Buscar en actividades y proyectos');
  const brand = document.querySelector('.sidebar .brand');
  if (brand) brand.insertAdjacentElement('afterend', launch);

  const searchLayer = document.createElement('div');
  searchLayer.id = 'globalSearchLayer';
  searchLayer.className = 'global-search-layer';
  searchLayer.hidden = true;
  searchLayer.innerHTML =
    '<section class="global-search-dialog" role="dialog" aria-modal="true" aria-label="Búsqueda global">' +
      '<div class="global-search-input-wrap"><span>⌕</span>' +
      '<input id="globalSearchInput" type="search" autocomplete="off" placeholder="Buscar actividades, proyectos, responsables o subtareas…">' +
      '<button type="button" id="globalSearchClose" aria-label="Cerrar búsqueda">Esc</button></div>' +
      '<div class="global-search-hint" id="globalSearchHint">Busca por título, municipio, área, responsable, proyecto o subactividad.</div>' +
      '<div class="global-search-results" id="globalSearchResults"></div>' +
    '</section>';
  document.body.appendChild(searchLayer);
  const searchInput = searchLayer.querySelector('#globalSearchInput');
  const searchResults = searchLayer.querySelector('#globalSearchResults');
  const searchHint = searchLayer.querySelector('#globalSearchHint');

  function closeGlobalSearch() {
    searchLayer.hidden = true;
  }
  function openGlobalSearch() {
    searchLayer.hidden = false;
    searchInput.value = '';
    renderGlobalResults('');
    setTimeout(() => searchInput.focus(), 0);
  }
  function renderGlobalResults(query) {
    const q = String(query || '').trim().toLocaleLowerCase();
    if (!q) {
      searchHint.textContent = 'Busca por título, municipio, área, responsable, proyecto o subactividad.';
      searchResults.innerHTML = '';
      return;
    }
    const taskResults = db.tasks.map(task => {
      const project = typeof projectName === 'function' ? projectName(task.projectId) : '';
      const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
      const text = [
        task.title, task.type, task.status, task.priority, task.area, project,
        task.owner, task.desc, task.next, task.notes,
        ...subtasks.map(item => item.title)
      ].join(' ').toLocaleLowerCase();
      const subHits = subtasks.filter(item => String(item.title || '').toLocaleLowerCase().includes(q));
      return text.includes(q) ? {kind:'task',task,project,subHits} : null;
    }).filter(Boolean).slice(0,12);

    const projectResults = db.projects.map(project => {
      const text = [project.name, project.desc].join(' ').toLocaleLowerCase();
      return text.includes(q) ? {kind:'project',project} : null;
    }).filter(Boolean).slice(0,5);

    const results = [
      ...taskResults,
      ...projectResults
    ].slice(0,15);

    searchHint.textContent = results.length
      ? results.length + ' resultado(s). Selecciona uno para abrirlo.'
      : 'No se encontraron coincidencias.';
    searchResults.innerHTML = results.map(result => {
      if (result.kind === 'project') {
        const count = db.tasks.filter(task => task.projectId === result.project.id).length;
        return '<button type="button" class="global-search-result" data-search-kind="project" data-search-id="' +
          escHtml(result.project.id) + '"><span class="global-search-result-icon">▣</span><span class="global-search-result-text">' +
          '<strong>' + escHtml(result.project.name) + '</strong><small>Proyecto · ' + count + ' actividad(es)</small></span><span class="global-search-arrow">↗</span></button>';
      }
      const task = result.task;
      const subLabel = result.subHits.length
        ? ' · Coincidencia en: ' + result.subHits.slice(0,2).map(item => item.title).join(', ')
        : '';
      return '<button type="button" class="global-search-result" data-search-kind="task" data-search-id="' +
        escHtml(task.id) + '"><span class="global-search-result-icon">▤</span><span class="global-search-result-text">' +
        '<strong>' + escHtml(task.title) + '</strong><small>' +
        escHtml((typeof ST !== 'undefined' ? ST[task.status] : task.status) || 'Actividad') +
        (task.area ? ' · ' + escHtml(task.area) : '') +
        (result.project ? ' · ' + escHtml(result.project) : '') +
        (task.due ? ' · ' + escHtml(typeof fmt === 'function' ? fmt(task.due) : task.due) : '') +
        escHtml(subLabel) + '</small></span><span class="global-search-arrow">↗</span></button>';
    }).join('');
  }

  launch.addEventListener('click',openGlobalSearch);
  searchLayer.querySelector('#globalSearchClose').addEventListener('click',closeGlobalSearch);
  searchLayer.addEventListener('click',event => {
    if (event.target === searchLayer) closeGlobalSearch();
  });
  searchInput.addEventListener('input',() => renderGlobalResults(searchInput.value));
  searchResults.addEventListener('click',event => {
    const button = event.target.closest('[data-search-kind]');
    if (!button) return;
    const kind = button.dataset.searchKind;
    const id = button.dataset.searchId;
    closeGlobalSearch();
    if (kind === 'task' && typeof window.editTask === 'function') window.editTask(id);
    if (kind === 'project' && typeof window.filterProject === 'function') window.filterProject(id);
  });
  document.addEventListener('keydown',event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openGlobalSearch();
    } else if (event.key === 'Escape' && !searchLayer.hidden) {
      closeGlobalSearch();
    }
  });

  // ---------- Saved activity filters ----------
  const activityFilters = document.querySelector('#view-activities .filters');
  if (activityFilters) {
    const tools = document.createElement('div');
    tools.className = 'saved-filter-tools';
    tools.innerHTML =
      '<select id="savedFiltersSelect" aria-label="Filtros guardados"><option value="">Filtros guardados…</option></select>' +
      '<button type="button" class="btn sm" id="applySavedFilter" disabled>Aplicar</button>' +
      '<button type="button" class="btn sm" id="saveCurrentFilter">Guardar vista</button>' +
      '<button type="button" class="btn sm" id="deleteSavedFilter" disabled>Eliminar</button>';
    activityFilters.appendChild(tools);

    const overdueBar = document.createElement('div');
    overdueBar.className = 'overdue-filter-bar';
    overdueBar.innerHTML =
      '<span id="overdueFilterDescription">Consulta las actividades cuya fecha límite ya pasó.</span>' +
      '<button type="button" class="btn sm overdue-filter-button" id="toggleOverdueFilter">Vencidas (0)</button>';
    activityFilters.appendChild(overdueBar);
  }

  const savedSelect = document.getElementById('savedFiltersSelect');
  const saveButton = document.getElementById('saveCurrentFilter');
  const applyButton = document.getElementById('applySavedFilter');
  const deleteButton = document.getElementById('deleteSavedFilter');
  const overdueButton = document.getElementById('toggleOverdueFilter');

  function ensureSavedFilters() {
    if (!Array.isArray(db.savedFilters)) db.savedFilters = [];
  }
  function refreshSavedFilters() {
    if (!savedSelect) return;
    ensureSavedFilters();
    const previous = savedSelect.value;
    savedSelect.innerHTML = '<option value="">Filtros guardados…</option>' +
      db.savedFilters.map(item => '<option value="' + escHtml(item.id) + '">' +
        escHtml(item.name) + '</option>').join('');
    if (db.savedFilters.some(item => String(item.id) === String(previous))) savedSelect.value = previous;
    applyButton.disabled = !savedSelect.value;
    deleteButton.disabled = !savedSelect.value;
  }
  function currentFilter() {
    return {
      query: document.getElementById('search')?.value || '',
      status: document.getElementById('fStatus')?.value || '',
      area: document.getElementById('fArea')?.value || '',
      priority: document.getElementById('fPriority')?.value || '',
      sort: document.getElementById('fSort')?.value || 'due'
    };
  }
  function applyFilter(filter) {
    const values = [
      ['search',filter.query || ''],
      ['fStatus',filter.status || ''],
      ['fArea',filter.area || ''],
      ['fPriority',filter.priority || ''],
      ['fSort',filter.sort || 'due']
    ];
    values.forEach(([id,value]) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (id === 'fArea' && value && ![...el.options].some(option => option.value === value)) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = value;
        el.appendChild(option);
      }
      el.value = value;
    });
    overdueOnly = false;
    renderActivitiesList();
    updateOverdueButton();
  }
  function renderActivitiesList() {
    const list = document.getElementById('activityList');
    if (!list) return;
    const query = (document.getElementById('search')?.value || '').trim().toLocaleLowerCase();
    const status = document.getElementById('fStatus')?.value || '';
    const area = document.getElementById('fArea')?.value || '';
    const priority = document.getElementById('fPriority')?.value || '';
    const sort = document.getElementById('fSort')?.value || 'due';
    let items = db.tasks.filter(task =>
      (!overdueOnly || isOverdue(task)) &&
      (!query || [
        task.title,task.area,task.desc,task.next,task.notes,task.owner,
        typeof projectName === 'function' ? projectName(task.projectId) : '',
        ...(Array.isArray(task.subtasks) ? task.subtasks.map(item=>item.title) : [])
      ].join(' ').toLocaleLowerCase().includes(query)) &&
      (!status || task.status === status) &&
      (!area || task.area === area) &&
      (!priority || task.priority === priority)
    );
    if (sort === 'new') items.sort((a,b)=>(b.created||0)-(a.created||0));
    else if (sort === 'priority') items.sort((a,b)=>
      ({high:0,medium:1,low:2}[a.priority] ?? 3)-({high:0,medium:1,low:2}[b.priority] ?? 3)
    );
    else if (typeof sorted === 'function') items = sorted(items);
    list.innerHTML = items.length ? items.map(taskCard).join('') :
      (typeof empty === 'function' ? empty(overdueOnly ? 'No tienes actividades vencidas.' : 'No se encontraron actividades.') : '');
  }
  function overdueCount() {
    return db.tasks.filter(isOverdue).length;
  }
  function updateOverdueButton() {
    if (!overdueButton) return;
    const count = overdueCount();
    overdueButton.textContent = overdueOnly ? 'Mostrar todas' : 'Vencidas (' + count + ')';
    overdueButton.classList.toggle('active',overdueOnly);
    const description = document.getElementById('overdueFilterDescription');
    if (description) description.textContent = overdueOnly
      ? 'Mostrando solo actividades activas con fecha límite superada.'
      : 'Consulta las actividades cuya fecha límite ya pasó.';
  }

  if (saveButton) saveButton.addEventListener('click',() => {
    ensureSavedFilters();
    const name = window.prompt('Nombre para guardar esta vista:');
    if (!name || !name.trim()) return;
    const normalized = name.trim().toLocaleLowerCase();
    const existing = db.savedFilters.find(item => String(item.name).trim().toLocaleLowerCase() === normalized);
    if (existing) {
      if (!window.confirm('Ya existe una vista con ese nombre. ¿Deseas reemplazar sus filtros?')) return;
      existing.filter = currentFilter();
    } else {
      db.savedFilters.push({
        id: typeof id === 'function' ? id() : 'filter-' + Date.now(),
        name: name.trim(),
        filter: currentFilter()
      });
    }
    persist();
    refreshSavedFilters();
    if (typeof toast === 'function') toast('Vista guardada');
  });
  if (applyButton) applyButton.addEventListener('click',() => {
    ensureSavedFilters();
    const item = db.savedFilters.find(value => String(value.id) === String(savedSelect.value));
    if (item) applyFilter(item.filter || {});
  });
  if (deleteButton) deleteButton.addEventListener('click',() => {
    ensureSavedFilters();
    const item = db.savedFilters.find(value => String(value.id) === String(savedSelect.value));
    if (!item || !window.confirm('¿Eliminar la vista guardada "' + item.name + '"?')) return;
    db.savedFilters = db.savedFilters.filter(value => String(value.id) !== String(item.id));
    persist();
    refreshSavedFilters();
    if (typeof toast === 'function') toast('Vista eliminada');
  });
  if (savedSelect) savedSelect.addEventListener('change',() => {
    applyButton.disabled = !savedSelect.value;
    deleteButton.disabled = !savedSelect.value;
  });

  if (overdueButton) overdueButton.addEventListener('click',() => {
    overdueOnly = !overdueOnly;
    renderActivitiesList();
    updateOverdueButton();
  });
  ['search','fStatus','fArea','fPriority','fSort'].forEach(id => {
    const element = document.getElementById(id);
    if (element) element.addEventListener(id === 'search' ? 'input' : 'change',() => {
      if (overdueOnly) renderActivitiesList();
    });
  });

  const originalRenderAll = renderAll;
  renderAll = function(...args) {
    const result = originalRenderAll.apply(this,args);
    ensureSavedFilters();
    refreshSavedFilters();
    updateOverdueButton();
    if (overdueOnly) renderActivitiesList();
    return result;
  };

  // ---------- Backup validation and recovery ----------
  const backupButton = document.getElementById('export');
  const importButton = document.getElementById('import');
  const backupInput = document.createElement('input');
  backupInput.type = 'file';
  backupInput.accept = '.json,application/json';
  backupInput.hidden = true;
  backupInput.id = 'productivityBackupInput';
  document.body.appendChild(backupInput);

  function exportBackup() {
    ensureSavedFilters();
    const payload = {
      backupFormat: 'centro-gestion-personal',
      backupVersion: 2,
      exportedAt: new Date().toISOString(),
      tasks: db.tasks,
      projects: db.projects,
      history: db.history || [],
      templates: db.templates || [],
      savedFilters: db.savedFilters || [],
      integrity: {
        tasks: db.tasks.length,
        projects: db.projects.length,
        history: (db.history || []).length,
        templates: (db.templates || []).length,
        savedFilters: (db.savedFilters || []).length
      }
    };
    const blob = new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'respaldo-centro-gestion-' + todayKey() + '.json';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
    if (typeof toast === 'function') toast('Respaldo completo descargado');
  }

  function validateBackup(payload) {
    if (!payload || !Array.isArray(payload.tasks) || !Array.isArray(payload.projects))
      throw new Error('El archivo no contiene las listas de actividades y proyectos.');
    if (payload.backupVersion && payload.backupVersion > 2)
      throw new Error('El respaldo fue creado con una versión más reciente de la aplicación.');
    const ids = new Set();
    for (const task of payload.tasks) {
      if (!task || typeof task !== 'object' || !task.id || typeof task.title !== 'string')
        throw new Error('Se encontró una actividad sin identificador o título válido.');
      const key = String(task.id);
      if (ids.has(key)) throw new Error('El respaldo contiene identificadores de actividad duplicados.');
      ids.add(key);
      if (task.subtasks != null && !Array.isArray(task.subtasks))
        throw new Error('Una lista de subactividades tiene un formato incorrecto.');
    }
    for (const project of payload.projects) {
      if (!project || typeof project !== 'object' || !project.id || typeof project.name !== 'string')
        throw new Error('Se encontró un proyecto con datos incompletos.');
    }
    if (payload.integrity) {
      const expected = payload.integrity;
      for (const key of ['tasks','projects','history','templates','savedFilters']) {
        if (!Number.isFinite(expected[key])) continue;
        if (!Array.isArray(payload[key]))
          throw new Error('El respaldo está incompleto: falta la sección "' + key + '".');
        if (expected[key] !== payload[key].length)
          throw new Error('El control de integridad no coincide en "' + key + '". El archivo podría estar incompleto.');
      }
    }
    return true;
  }

  if (backupButton) backupButton.onclick = exportBackup;
  if (importButton) importButton.onclick = () => backupInput.click();
  backupInput.addEventListener('change',async event => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    try {
      const payload = JSON.parse(await file.text());
      validateBackup(payload);
      const currentTasks = db.tasks.length;
      const currentProjects = db.projects.length;
      const question = 'El respaldo contiene ' + payload.tasks.length + ' actividades y ' +
        payload.projects.length + ' proyectos' + (payload.exportedAt ? ' (exportado el ' +
        new Date(payload.exportedAt).toLocaleString('es-CO') + ')' : '') +
        '.\n\nSe reemplazarán los datos actuales (' + currentTasks + ' actividades y ' +
        currentProjects + ' proyectos). ¿Deseas continuar?';
      if (!window.confirm(question)) return;
      db = {
        tasks: payload.tasks,
        projects: payload.projects,
        history: Array.isArray(payload.history) ? payload.history : [],
        templates: Array.isArray(payload.templates) ? payload.templates : [],
        savedFilters: Array.isArray(payload.savedFilters) ? payload.savedFilters : []
      };
      persist();
      if (typeof toast === 'function') toast('Respaldo importado y sincronización iniciada');
    } catch(error) {
      window.alert('No se pudo importar el respaldo: ' + (error.message || 'formato no válido'));
    } finally {
      backupInput.value = '';
    }
  });

  const style = document.createElement('style');
  style.textContent = `
    .global-search-launch{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;border:1px solid #344a65;background:#1c3049;color:#d5dfeb;border-radius:9px;padding:9px 10px;font-size:11px;text-align:left}
    .global-search-launch:hover{background:#293e59;color:#fff}
    .global-search-launch kbd{font:10px/1.4 inherit;color:#aebbd0;border:1px solid #49617e;border-radius:5px;padding:2px 5px}
    .global-search-layer{position:fixed;inset:0;z-index:120;background:#101a2b99;display:grid;place-items:start center;padding:12vh 16px 24px}
    .global-search-layer[hidden]{display:none}
    .global-search-dialog{width:min(680px,100%);max-height:min(72vh,680px);overflow:hidden;background:var(--surface);border:1px solid var(--line);border-radius:14px;box-shadow:0 24px 80px #0004;display:flex;flex-direction:column}
    .global-search-input-wrap{display:flex;align-items:center;gap:10px;padding:13px 15px;border-bottom:1px solid var(--line);color:var(--muted);font-size:18px}
    .global-search-input-wrap input{flex:1;min-width:0;border:0;outline:0;background:transparent;color:var(--ink);font:inherit;font-size:14px}
    .global-search-input-wrap button{border:1px solid var(--line);background:var(--bg);border-radius:6px;padding:3px 7px;color:var(--muted);font-size:10px}
    .global-search-hint{padding:9px 15px;color:var(--muted);font-size:10px;border-bottom:1px solid var(--line)}
    .global-search-results{overflow:auto;padding:5px 8px}
    .global-search-result{display:flex;align-items:center;gap:10px;width:100%;padding:10px;border:0;border-radius:8px;background:transparent;color:var(--ink);text-align:left}
    .global-search-result:hover{background:var(--bg)}
    .global-search-result-icon{width:28px;height:28px;display:grid;place-items:center;flex:none;border-radius:8px;background:var(--bg);color:var(--muted)}
    .global-search-result-text{display:grid;gap:2px;min-width:0;flex:1}
    .global-search-result-text strong{font-size:11px;overflow-wrap:anywhere}
    .global-search-result-text small{font-size:9px;color:var(--muted);overflow-wrap:anywhere}
    .global-search-arrow{color:var(--muted)}
    .saved-filter-tools{display:flex;gap:6px;align-items:center;flex-wrap:wrap;width:100%;padding-top:2px}
    .saved-filter-tools select{min-width:160px;max-width:100%;border:1px solid #dce2e9;background:#fff;border-radius:8px;padding:7px 9px;color:var(--ink);font-size:11px;flex:1}
    .saved-filter-tools button:disabled{opacity:.45;cursor:not-allowed}
    .overdue-filter-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;width:100%;padding-top:3px;color:var(--muted);font-size:10px}
    .overdue-filter-button.active{background:#fff0ef;border-color:#e7b9b6;color:#a83b36}
    @media(max-width:760px){
      .global-search-launch{font-size:12px}
      .global-search-layer{padding:7vh 10px 12px}
      .global-search-dialog{max-height:80vh}
      .global-search-input-wrap input{font-size:16px}
      .saved-filter-tools{display:grid;grid-template-columns:minmax(0,1fr) auto auto}
      .saved-filter-tools select{grid-column:1/-1;width:100%;font-size:16px}
      .saved-filter-tools #saveCurrentFilter{grid-column:1/2}
      .overdue-filter-bar{align-items:flex-start}
    }
  `;
  document.head.appendChild(style);

  ensureSavedFilters();
  refreshSavedFilters();
  updateOverdueButton();
})();
