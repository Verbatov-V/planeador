(() => {
  'use strict';
  if (window.__taskToolsInstalled) return;
  if (typeof db === 'undefined' || !db || !Array.isArray(db.tasks) ||
      typeof taskCard !== 'function' || typeof persist !== 'function' ||
      typeof renderAll !== 'function') {
    console.error('No se pudieron instalar las herramientas de planificación.');
    return;
  }
  window.__taskToolsInstalled = true;

  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[c]));
  const frequencies = {
    daily: 'Diaria',
    weekly: 'Semanal',
    monthly: 'Mensual',
    yearly: 'Anual'
  };

  function shiftDate(value, frequency, anchorDay = null) {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return '';
    const [year, month, day] = String(value).split('-').map(Number);
    const date = new Date(year, month - 1, day, 12, 0, 0, 0);
    if (frequency === 'daily') date.setDate(date.getDate() + 1);
    else if (frequency === 'weekly') date.setDate(date.getDate() + 7);
    else if (frequency === 'monthly') {
      date.setDate(1);
      date.setMonth(date.getMonth() + 1);
      const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
      date.setDate(Math.min(Number(anchorDay) || day, lastDay));
    } else if (frequency === 'yearly') {
      const targetYear = year + 1;
      const lastDay = new Date(targetYear, month, 0).getDate();
      date.setFullYear(targetYear, month - 1, Math.min(Number(anchorDay) || day, lastDay));
    } else return '';
    return date.getFullYear() + '-' +
      String(date.getMonth() + 1).padStart(2, '0') + '-' +
      String(date.getDate()).padStart(2, '0');
  }

  function recurrenceOptions(selected) {
    return '<option value="">No se repite</option>' +
      Object.entries(frequencies).map(([value, label]) =>
        '<option value="' + value + '"' + (selected === value ? ' selected' : '') + '>' + label + '</option>'
      ).join('');
  }

  const originalTaskCard = taskCard;
  taskCard = function(task) {
    let html = originalTaskCard(task);
    const selected = task.recurrenceFrequency || '';
    const label = frequencies[selected];
    const recurrence = '<div class="task-recurrence">' +
      '<label><span>↻ Repetición</span>' +
      '<select data-task-tool="recurrence" data-task-id="' + escapeHtml(task.id) + '" aria-label="Frecuencia de repetición">' +
      recurrenceOptions(selected) + '</select></label>' +
      (label ? '<small>Se creará la siguiente actividad al completar esta.</small>' : '') +
      '</div>';

    const templates = Array.isArray(db.templates)
      ? db.templates.filter(template => Array.isArray(template.items) && template.items.length)
      : [];
    const options = templates.length
      ? '<option value="">Selecciona una plantilla…</option>' + templates.map(template =>
          '<option value="' + escapeHtml(template.id) + '">' +
          escapeHtml(template.name) + ' (' + template.items.length + ' pasos)</option>'
        ).join('')
      : '<option value="">No hay plantillas disponibles</option>';
    const subCount = Array.isArray(task.subtasks) ? task.subtasks.length : 0;
    const templateTools = '<div class="task-template-tools">' +
      '<div class="task-template-use"><select data-template-source="' + escapeHtml(task.id) + '" aria-label="Seleccionar plantilla">' +
      options + '</select><button type="button" data-template-action="apply" data-task-id="' + escapeHtml(task.id) +
      '"' + (templates.length ? '' : ' disabled') + '>Aplicar</button>' +
      '<button type="button" class="task-template-delete" title="Eliminar plantilla seleccionada" data-template-action="delete" data-task-id="' +
      escapeHtml(task.id) + '"' + (templates.length ? '' : ' disabled') + '>×</button></div>' +
      '<button type="button" class="task-template-save" data-template-action="save" data-task-id="' + escapeHtml(task.id) +
      '"' + (subCount ? '' : ' disabled') + '>Guardar checklist como plantilla</button></div>';

    const utilityPanel = '<div class="task-extra-tools">' + recurrence + templateTools + '</div>';
    return html.replace(/<\/article>\s*$/, utilityPanel + '</article>');
  };

  function findTask(taskId) {
    return db.tasks.find(task => String(task.id) === String(taskId));
  }

  function save(task, message) {
    if (typeof log === 'function') log(task, message);
    persist();
  }

  document.addEventListener('change', event => {
    const select = event.target.closest('select[data-task-tool="recurrence"]');
    if (!select) return;
    const task = findTask(select.dataset.taskId);
    if (!task) return;

    const frequency = select.value;
    if (frequency && !task.due) {
      select.value = task.recurrenceFrequency || '';
      if (typeof toast === 'function') toast('Agrega una fecha límite para configurar la repetición.');
      return;
    }
    if (frequency && !shiftDate(task.due, frequency)) {
      select.value = task.recurrenceFrequency || '';
      if (typeof toast === 'function') toast('La fecha límite no tiene un formato válido.');
      return;
    }

    task.recurrenceFrequency = frequency || '';
    if (frequency) {
      task.recurrenceSeriesId = task.recurrenceSeriesId || task.id;
      task.recurrenceAnchorDay = task.recurrenceAnchorDay || Number(String(task.due).slice(-2));
    } else {
      delete task.recurrenceGenerated;
      delete task.recurrenceSeriesId;
      delete task.recurrenceAnchorDay;
    }
    save(task, frequency
      ? 'Repetición configurada: ' + frequencies[frequency]
      : 'Se desactivó la repetición');
    if (typeof toast === 'function') toast(frequency
      ? 'Repetición ' + frequencies[frequency].toLowerCase() + ' configurada'
      : 'Repetición desactivada');
  });

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-template-action]');
    if (!button) return;
    const task = findTask(button.dataset.taskId);
    if (!task) return;

    if (!Array.isArray(db.templates)) db.templates = [];
    if (button.dataset.templateAction === 'save') {
      const items = Array.isArray(task.subtasks) ? task.subtasks : [];
      const titles = items.map(item => String(item.title || '').trim()).filter(Boolean);
      if (!titles.length) {
        if (typeof toast === 'function') toast('Agrega subactividades antes de guardar una plantilla.');
        return;
      }
      const name = window.prompt('Nombre de la plantilla de checklist:', task.title + ' · Checklist');
      if (!name || !name.trim()) return;
      const normalized = name.trim().toLocaleLowerCase();
      const existing = db.templates.find(template => String(template.name || '').trim().toLocaleLowerCase() === normalized);
      if (existing) {
        if (!window.confirm('Ya existe una plantilla con ese nombre. ¿Quieres reemplazar su checklist?')) return;
        existing.items = titles;
      } else {
        db.templates.push({
          id: typeof id === 'function' ? id() : 'tpl-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
          name: name.trim(),
          items: titles
        });
      }
      save(task, 'Plantilla de checklist guardada: ' + name.trim());
      if (typeof toast === 'function') toast('Plantilla guardada y sincronizada');
      return;
    }

    if (button.dataset.templateAction === 'apply') {
      const card = button.closest('article.task');
      const picker = card && card.querySelector('select[data-template-source]');
      const template = picker && db.templates.find(item => String(item.id) === String(picker.value));
      if (!template || !Array.isArray(template.items)) {
        if (typeof toast === 'function') toast('Selecciona una plantilla válida.');
        return;
      }
      const items = template.items.filter(Boolean);
      if (!items.length) return;
      const current = Array.isArray(task.subtasks) ? task.subtasks : [];
      if (current.length && !window.confirm('Se agregarán ' + items.length +
          ' subactividades a la lista actual. Las existentes se conservarán. ¿Continuar?')) return;
      if (!Array.isArray(task.subtasks)) task.subtasks = [];
      items.forEach(title => task.subtasks.push({
        id: typeof id === 'function' ? id() : 'sub-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
        title,
        done: false
      }));
      save(task, 'Se aplicó la plantilla: ' + template.name);
      if (typeof toast === 'function') toast('Checklist agregado desde la plantilla');
      return;
    }

    if (button.dataset.templateAction === 'delete') {
      const card = button.closest('article.task');
      const picker = card && card.querySelector('select[data-template-source]');
      const template = picker && db.templates.find(item => String(item.id) === String(picker.value));
      if (!template) {
        if (typeof toast === 'function') toast('Selecciona la plantilla que deseas eliminar.');
        return;
      }
      if (String(template.id).startsWith('builtin-')) {
        if (typeof toast === 'function') toast('Las plantillas iniciales no se pueden eliminar.');
        return;
      }
      if (!window.confirm('¿Eliminar la plantilla "' + template.name + '"?')) return;
      db.templates = db.templates.filter(item => String(item.id) !== String(template.id));
      save(task, 'Se eliminó la plantilla: ' + template.name);
      if (typeof toast === 'function') toast('Plantilla eliminada');
      return;
    }
  });

  // Detecta las transiciones de estado y solo entonces genera la siguiente repetición.
  if (!Array.isArray(db.templates)) db.templates = [];
  const builtInTemplates = [
    {id:'builtin-socialization',name:'Reunión / socialización',items:[
      'Confirmar fecha, hora y lugar','Coordinar convocatoria con autoridad y JAC',
      'Preparar y revisar presentación','Verificar logística y materiales',
      'Realizar la reunión','Registrar asistencia y evidencias',
      'Elaborar el acta','Registrar compromisos y responsables'
    ]},
    {id:'builtin-report',name:'Informe periódico',items:[
      'Definir periodo y alcance','Recopilar información de las áreas',
      'Consolidar cifras y soportes','Revisar evidencias y resultados',
      'Redactar el informe','Realizar validación interna','Entregar y registrar el envío'
    ]},
    {id:'builtin-pqrs',name:'Gestión de PQRS',items:[
      'Registrar la solicitud','Clasificar y asignar responsable',
      'Recopilar información y soportes','Preparar la respuesta',
      'Validar y aprobar la respuesta','Enviar la respuesta',
      'Registrar cierre y evidencias'
    ]},
    {id:'builtin-comms',name:'Publicación de comunicación',items:[
      'Definir objetivo y público','Redactar el contenido',
      'Validar la información','Diseñar la pieza',
      'Revisar logos y lineamientos','Programar la publicación',
      'Monitorear resultados'
    ]}
  ];
  let seedSavePending = false;
  function ensureBuiltInTemplates() {
    if (!Array.isArray(db.templates)) db.templates = [];
    let added = false;
    builtInTemplates.forEach(template => {
      if (!db.templates.some(item => String(item.id) === template.id)) {
        db.templates.push({...template, items:[...template.items]});
        added = true;
      }
    });
    if (added && !seedSavePending) {
      seedSavePending = true;
      setTimeout(() => {
        seedSavePending = false;
        if (typeof persist === 'function') persist();
      }, 0);
    }
    return added;
  }

  function ensureIddeaMeeting() {
    if (typeof currentUser === 'undefined' || !currentUser ||
        typeof remoteReady === 'undefined' || !remoteReady) return false;

    // Marcador persistente: evita recrear el registro si el usuario lo elimina.
    // Se almacena en db.templates, que ya está incluida en nube, respaldo y carga local.
    if (!Array.isArray(db.templates)) db.templates = [];
    const seedId = 'system-seed-iddea-meeting-v1';
    if (db.templates.some(item => String(item.id) === seedId)) return false;

    const exists = db.tasks.some(task =>
      String(task.title || '').trim().toLocaleLowerCase() === 'reunión con iddea'
    );
    db.templates.push({id:seedId,name:'',items:[]});
    if (exists) return 'seeded';

    const meeting = {
      id: typeof id === 'function' ? id() : 'iddea-' + Date.now(),
      title: 'Reunión con IDDEA',
      type: 'meeting',
      status: 'pending',
      priority: 'medium',
      area: '',
      projectId: '',
      owner: 'Andrés',
      start: '',
      due: '',
      desc: 'Reunión con IDDEA.',
      next: '',
      notes: '',
      created: Date.now()
    };
    db.tasks.push(meeting);
    if (typeof log === 'function') log(meeting, 'Actividad creada');
    knownStatuses.set(String(meeting.id), meeting.status);
    return 'created';
  }

  const knownStatuses = new Map(db.tasks.map(task => [String(task.id), task.status]));
  const originalRenderAll = renderAll;
  renderAll = function(...args) {
    ensureBuiltInTemplates();
    const meetingSeedResult = ensureIddeaMeeting();
    const result = originalRenderAll.apply(this, args);
    db.tasks.forEach(task => knownStatuses.set(String(task.id), task.status));
    if (meetingSeedResult) setTimeout(() => {
      if (typeof persist === 'function') persist();
      if (meetingSeedResult === 'created' && typeof toast === 'function')
        toast('Se agregó la actividad Reunión con IDDEA');
    }, 0);
    return result;
  };

  function createNextOccurrence(task, frequency) {
    const nextDue = shiftDate(task.due, frequency, task.recurrenceAnchorDay);
    if (!nextDue) return null;
    const next = {
      ...task,
      id: typeof id === 'function' ? id() : 'task-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
      status: 'pending',
      due: nextDue,
      start: task.start ? (shiftDate(task.start, frequency) || task.start) : '',
      created: Date.now(),
      recurrenceGenerated: false,
      recurrenceSeriesId: task.recurrenceSeriesId || task.id,
      recurrenceAnchorDay: task.recurrenceAnchorDay || Number(String(task.due).slice(-2)),
      subtasks: (Array.isArray(task.subtasks) ? task.subtasks : []).map(item => ({
        id: typeof id === 'function' ? id() : 'sub-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
        title: item.title,
        done: false
      }))
    };
    delete next.subtasksAutoCompleted;
    delete next.subtasksAutoInProgress;
    delete next.subtasksPreviousStatus;
    delete next.subtaskTemplate;
    if (Number(next.reminderLeadMinutes) > 0 && next.eventTime) {
      const eventAt = new Date(next.due + 'T' + next.eventTime + ':00');
      if (!Number.isNaN(eventAt.getTime())) next.reminderAt = new Date(eventAt.getTime() - Number(next.reminderLeadMinutes) * 60000).toISOString();
      else delete next.reminderAt;
    } else delete next.reminderAt;
    delete next.reminderSentAt;
    if (Array.isArray(task.reminderSentOccurrences) && task.reminderSentOccurrences.includes(nextDue)) {
      next.reminderSentAt = new Date().toISOString();
    }
    return next;
  }

  const originalPersist = persist;
  persist = function(...args) {
    const generated = [];
    for (const task of [...db.tasks]) {
      const key = String(task.id);
      const previous = knownStatuses.get(key);
      const frequency = task.recurrenceFrequency;
      const justCompleted = previous != null && previous !== 'done' && task.status === 'done';
      if (justCompleted && frequency && !task.recurrenceGenerated) {
        const next = createNextOccurrence(task, frequency);
        if (next) {
          task.recurrenceGenerated = true;
          db.tasks.push(next);
          knownStatuses.set(String(next.id), next.status);
          generated.push(next);
          if (typeof log === 'function') log(task,
            'Se programó la siguiente repetición para el ' + next.due + '.');
        } else if (typeof toast === 'function') {
          toast('No se pudo crear la repetición: revisa la fecha límite.');
        }
      }
      knownStatuses.set(key, task.status);
    }
    const result = originalPersist.apply(this, args);
    if (generated.length && typeof toast === 'function') {
      toast('Siguiente actividad programada: ' + generated[0].due);
    }
    return result;
  };

  const style = document.createElement('style');
  style.textContent = `
    .task-extra-tools{grid-column:2/-1;display:grid;grid-template-columns:minmax(180px,.7fr) minmax(220px,1.3fr);gap:9px;padding:8px 10px;margin:0 0 2px;border:1px solid var(--line);border-radius:9px;background:var(--bg);min-width:0}
    .task-recurrence{display:grid;gap:3px;align-content:start;min-width:0}
    .task-recurrence label{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:10px;font-weight:700;color:var(--ink)}
    .task-recurrence select,.task-template-use select{min-width:0;max-width:100%;border:1px solid var(--line);border-radius:7px;padding:6px 8px;background:var(--surface);color:var(--ink);font:inherit;font-size:10px}
    .task-recurrence small{font-size:9px;color:var(--muted)}
    .task-template-tools{display:grid;gap:5px;min-width:0}.task-template-delete{border:1px solid var(--line);border-radius:7px;padding:4px 8px;background:var(--surface);color:var(--muted);font-size:13px}
    .task-template-use{display:flex;gap:5px;min-width:0}
    .task-template-use select{flex:1}
    .task-template-use button,.task-template-save{border:1px solid var(--line);border-radius:7px;padding:6px 9px;background:var(--surface);color:var(--ink);font-size:10px;font-weight:700}
    .task-template-tools button:disabled{opacity:.45;cursor:not-allowed}
    .task-template-save{justify-self:start}
    @media(max-width:760px){.task-extra-tools{grid-template-columns:1fr}.task-recurrence select,.task-template-use select{font-size:16px}.task-template-use button,.task-template-save{font-size:11px}}
  `;
  document.head.appendChild(style);
  ensureBuiltInTemplates();
  renderAll();
})();
