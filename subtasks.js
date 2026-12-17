(() => {
  'use strict';
  if (window.__subtasksInstalled) return;
  if (typeof db === 'undefined' || !db || !Array.isArray(db.tasks) ||
      typeof taskCard !== 'function' || typeof persist !== 'function' ||
      typeof renderAll !== 'function') {
    console.error('No se pudieron instalar las subactividades: no está disponible el núcleo de actividades.');
    return;
  }
  window.__subtasksInstalled = true;
  const expanded = new Set();

  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[c]));

  const findTask = id => db.tasks.find(task => String(task.id) === String(id));
  const findSubtask = (task, id) => (Array.isArray(task.subtasks) ? task.subtasks : [])
    .find(item => String(item.id) === String(id));

  function updateParentCompletion(task) {
    const items = Array.isArray(task.subtasks) ? task.subtasks : [];
    const completed = items.filter(item => item.done === true).length;
    const total = items.length;
    const autoManaged = !!(task.subtasksAutoInProgress || task.subtasksAutoCompleted);

    // Si no quedan casillas marcadas, devuelve la actividad al estado que tenía antes
    // de que el checklist empezara a controlar su estado.
    if (completed === 0) {
      if (autoManaged) {
        task.status = task.subtasksPreviousStatus || 'pending';
        delete task.subtasksAutoInProgress;
        delete task.subtasksAutoCompleted;
        delete task.subtasksPreviousStatus;
        return 'Actividad devuelta a su estado anterior.';
      }
      return '';
    }

    // Todas las subactividades marcadas: completar la actividad principal.
    if (completed === total) {
      if (task.status !== 'done' || task.subtasksAutoInProgress) {
        if (!autoManaged) task.subtasksPreviousStatus = task.status || 'pending';
        task.status = 'done';
        task.subtasksAutoCompleted = true;
        delete task.subtasksAutoInProgress;
        return 'Actividad completada automáticamente: todas las subactividades están listas.';
      }
      return '';
    }

    // Al marcar al menos una casilla, pero no todas, la actividad pasa a ejecución.
    if (task.status !== 'progress') {
      if (!autoManaged) task.subtasksPreviousStatus = task.status || 'pending';
      task.status = 'progress';
      task.subtasksAutoInProgress = true;
      delete task.subtasksAutoCompleted;
      return 'Actividad en ejecución: comenzaste a completar sus subactividades.';
    }

    // Mantiene el control automático aunque la actividad ya estuviera en ejecución.
    if (!autoManaged) {
      task.subtasksPreviousStatus = task.status;
      task.subtasksAutoInProgress = true;
    }
    delete task.subtasksAutoCompleted;
    return '';
  }

  function save(task, message) {
    if (typeof log === 'function') log(task, message);
    persist();
  }

  const originalTaskCard = taskCard;
  taskCard = function(task) {
    const html = originalTaskCard(task);
    const items = Array.isArray(task.subtasks) ? task.subtasks : [];
    const completed = items.filter(item => item.done).length;
    const total = items.length;
    const percent = total ? Math.round(completed / total * 100) : 0;
    const open = expanded.has(String(task.id));
    const rows = items.map(item => {
      const subId = escapeHtml(item.id);
      return '<div class="subtask-row">' +
        '<label class="subtask-check ' + (item.done ? 'is-done' : '') + '">' +
          '<input type="checkbox" data-subtask-action="check" data-task-id="' + escapeHtml(task.id) +
          '" data-subtask-id="' + subId + '"' + (item.done ? ' checked' : '') + '>' +
          '<span>' + escapeHtml(item.title) + '</span>' +
        '</label>' +
        '<button type="button" class="subtask-delete" title="Eliminar subactividad" aria-label="Eliminar subactividad" data-subtask-action="delete" data-task-id="' +
          escapeHtml(task.id) + '" data-subtask-id="' + subId + '">×</button>' +
      '</div>';
    }).join('');

    const panel = '<div class="subtasks-block">' +
      '<div class="subtasks-heading">' +
        '<button type="button" class="subtasks-toggle" data-subtask-action="toggle" data-task-id="' + escapeHtml(task.id) +
          '" aria-expanded="' + String(open) + '">' +
          '<span>☷ Subactividades</span><span class="subtasks-count">' + completed + '/' + total + ' · ' + percent + '%</span>' +
          '<span class="subtasks-chevron">' + (open ? '−' : '+') + '</span>' +
        '</button>' +
        (total ? '<div class="subtasks-progress"><span style="width:' + percent + '%"></span></div>' : '') +
      '</div>' +
      '<div class="subtasks-content"' + (open ? '' : ' hidden') + '>' +
        (total ? '<div class="subtasks-list">' + rows + '</div>' : '<p class="subtasks-empty">Aún no hay subactividades. Agrega el primer paso.</p>') +
        '<form class="subtasks-form" data-task-id="' + escapeHtml(task.id) + '">' +
          '<input type="text" name="subtaskTitle" maxlength="160" placeholder="Nueva subactividad…" aria-label="Nueva subactividad" required>' +
          '<button type="submit" class="subtasks-add">Agregar</button>' +
        '</form>' +
      '</div>' +
    '</div>';
    return html.replace(/<\/article>\s*$/, panel + '</article>');
  };

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-subtask-action]');
    if (!button) return;
    const action = button.dataset.subtaskAction;
    const task = findTask(button.dataset.taskId);
    if (!task) return;

    if (action === 'toggle') {
      const key = String(task.id);
      if (expanded.has(key)) expanded.delete(key); else expanded.add(key);
      renderAll();
      return;
    }

    if (action === 'delete') {
      if (!Array.isArray(task.subtasks)) return;
      const index = task.subtasks.findIndex(item => String(item.id) === String(button.dataset.subtaskId));
      if (index < 0) return;
      const [removed] = task.subtasks.splice(index, 1);
      const statusMessage = updateParentCompletion(task);
      save(task, 'Subactividad eliminada: ' + removed.title + (statusMessage ? '. ' + statusMessage : ''));
      if (!task.subtasks.length) expanded.add(String(task.id));
      if (typeof toast === 'function') toast(statusMessage ? 'Actividad actualizada' : 'Subactividad eliminada');
    }
  });

  document.addEventListener('submit', event => {
    const form = event.target.closest('.subtasks-form');
    if (!form) return;
    event.preventDefault();
    const task = findTask(form.dataset.taskId);
    const input = form.querySelector('input[name="subtaskTitle"]');
    const title = input ? input.value.trim() : '';
    if (!task || !title) return;
    if (!Array.isArray(task.subtasks)) task.subtasks = [];
    const subtaskId = typeof id === 'function'
      ? id()
      : 'sub-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    task.subtasks.push({ id: subtaskId, title, done: false });
    expanded.add(String(task.id));
    const statusMessage = updateParentCompletion(task);
    save(task, 'Subactividad agregada: ' + title + (statusMessage ? '. ' + statusMessage : ''));
    if (typeof toast === 'function') toast(statusMessage ? 'Actividad reabierta' : 'Subactividad agregada');
  });

  document.addEventListener('change', event => {
    const input = event.target.closest('input[data-subtask-action="check"]');
    if (!input) return;
    const task = findTask(input.dataset.taskId);
    if (!task) return;
    const subtask = findSubtask(task, input.dataset.subtaskId);
    if (!subtask) return;
    subtask.done = input.checked;
    expanded.add(String(task.id));
    const statusMessage = updateParentCompletion(task);
    const actionMessage = (subtask.done ? 'Subactividad completada: ' : 'Subactividad reabierta: ') + subtask.title;
    save(task, actionMessage + (statusMessage ? '. ' + statusMessage : ''));
    if (typeof toast === 'function') {
      toast(statusMessage ? (task.status === 'done' ? 'Actividad completada' : 'Actividad reabierta') :
        (subtask.done ? 'Subactividad completada' : 'Subactividad reabierta'));
    }
  });

  const style = document.createElement('style');
  style.textContent = `
    .subtasks-block{grid-column:2/-1;min-width:0;margin:0 0 2px;padding:9px 10px;border:1px solid var(--line);border-radius:9px;background:var(--bg)}
    .subtasks-heading{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
    .subtasks-toggle{display:flex;align-items:center;gap:8px;border:0;background:transparent;color:var(--ink);font-weight:700;font-size:11px;padding:2px 0}
    .subtasks-count{font-size:10px;color:var(--muted);font-weight:650}
    .subtasks-chevron{color:var(--muted);font-size:14px}
    .subtasks-progress{height:4px;background:var(--line);border-radius:10px;overflow:hidden;flex:1;min-width:65px}
    .subtasks-progress span{display:block;height:100%;background:var(--green);border-radius:10px;transition:width .2s}
    .subtasks-content{padding-top:8px}
    .subtasks-content[hidden]{display:none}
    .subtasks-list{display:grid;gap:5px;margin-bottom:8px}
    .subtask-row{display:flex;align-items:center;gap:8px;min-width:0}
    .subtask-check{display:flex;align-items:center;gap:8px;min-width:0;flex:1;color:var(--ink);font-size:11px;cursor:pointer}
    .subtask-check input{width:15px;height:15px;flex:none;accent-color:var(--green)}
    .subtask-check span{overflow-wrap:anywhere}
    .subtask-check.is-done span{text-decoration:line-through;color:var(--muted)}
    .subtask-delete{border:0;background:transparent;color:var(--muted);font-size:17px;line-height:1;padding:2px 6px;border-radius:5px}
    .subtask-delete:hover{background:var(--line);color:var(--ink)}
    .subtasks-empty{font-size:10px;color:var(--muted);margin:1px 0 8px}
    .subtasks-form{display:flex;gap:7px;min-width:0}
    .subtasks-form input{min-width:0;flex:1;border:1px solid var(--line);border-radius:7px;padding:7px 9px;background:var(--surface);color:var(--ink);font:inherit;font-size:11px}
    .subtasks-add{border:1px solid var(--line);border-radius:7px;background:var(--surface);color:var(--ink);padding:6px 10px;font-size:10px;font-weight:700}
    .subtasks-add:hover{border-color:var(--blue)}
    @media(max-width:760px){.subtasks-block{grid-column:2/-1}.subtasks-form input{font-size:16px}}
  `;
  document.head.appendChild(style);
})();
