(() => {
  'use strict';
  // Integra el check con los mismos datos y la misma persistencia de la aplicación.
  if (typeof taskCard !== 'function' || typeof db === 'undefined' || typeof persist !== 'function') {
    console.error('No se encontró el núcleo de actividades; no se instaló el check.');
    return;
  }
  window.toggleTaskComplete = function(id) {
    const task = db.tasks.find(item => String(item.id) === String(id));
    if (!task) return;
    const previous = task.status || 'pending';
    task.status = previous === 'done' ? 'pending' : 'done';
    if (typeof log === 'function') {
      const previousLabel = (typeof ST !== 'undefined' && ST[previous]) || previous;
      const nextLabel = (typeof ST !== 'undefined' && ST[task.status]) || task.status;
      log(task, 'Estado: ' + previousLabel + ' → ' + nextLabel);
    }
    persist();
    if (typeof toast === 'function') toast(task.status === 'done' ? 'Actividad completada' : 'Actividad reabierta');
  };
  // Delegated handler survives re-rendered cards and normalizes string/numeric IDs.
  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-task-complete="1"]');
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    if (typeof window.toggleTaskComplete === 'function') {
      window.toggleTaskComplete(button.dataset.taskId);
    }
  });

  const originalTaskCard = taskCard;
  taskCard = function(task) {
    const html = originalTaskCard(task);
    const done = task.status === 'done';
    const control = '<button type="button" class="iconbtn task-complete-toggle ' + (done ? 'is-done' : '') +
      '" title="' + (done ? 'Reabrir actividad' : 'Marcar como completada') +
      '" aria-label="' + (done ? 'Reabrir actividad' : 'Marcar como completada') +
      '" aria-pressed="' + done + '" data-task-complete="1" data-task-id="' +
      String(task.id).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;') +
      '">' + (done ? '✓' : '○') + '</button>';
    return html.replace('<div class="task-actions">', '<div class="task-actions">' + control);
  };
  if (typeof renderAll === 'function') renderAll();
})();