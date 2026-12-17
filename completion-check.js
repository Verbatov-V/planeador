(() => {
  'use strict';
  // Integra el check con los mismos datos y la misma persistencia de la aplicación.
  if (typeof taskCard !== 'function' || typeof db === 'undefined' || typeof persist !== 'function') {
    console.error('No se encontró el núcleo de actividades; no se instaló el check.');
    return;
  }
  window.toggleTaskComplete = function(id) {
    const task = db.tasks.find(item => item.id === id);
    if (!task) return;
    const previous = task.status;
    task.status = previous === 'done' ? 'pending' : 'done';
    log(task, 'Estado: ' + ST[previous] + ' → ' + ST[task.status]);
    persist();
    toast(task.status === 'done' ? 'Actividad completada' : 'Actividad reabierta');
  };
  const originalTaskCard = taskCard;
  taskCard = function(task) {
    const html = originalTaskCard(task);
    const done = task.status === 'done';
    const control = '<button type="button" class="iconbtn task-complete-toggle ' + (done ? 'is-done' : '') +
      '" title="' + (done ? 'Reabrir actividad' : 'Marcar como completada') +
      '" aria-label="' + (done ? 'Reabrir actividad' : 'Marcar como completada') +
      '" aria-pressed="' + done + '" onclick="toggleTaskComplete(\'' + String(task.id).replace(/\\/g, '\\\\').replace(/'/g, "\\'") +
      '\')">' + (done ? '✓' : '○') + '</button>';
    return html.replace('<div class="task-actions">', '<div class="task-actions">' + control);
  };
  if (typeof renderAll === 'function') renderAll();
})();