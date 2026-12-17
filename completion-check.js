(() => {
  'use strict';
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const statusText = task => [...task.querySelectorAll('.pill')].map(el => el.textContent.trim()).join(' ');
  const isDone = task => /completad[oa]s?/i.test(statusText(task));
  const statusButton = task => {
    const actions = task.querySelector('.task-actions');
    if (!actions) return null;
    const buttons = [...actions.querySelectorAll('button.iconbtn')].filter(b => !b.classList.contains('complete-check'));
    return buttons.length ? buttons[buttons.length - 1] : null;
  };
  function addChecks() {
    document.querySelectorAll('.task').forEach(task => {
      const actions = task.querySelector('.task-actions');
      if (!actions || actions.querySelector('.complete-check')) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'iconbtn complete-check';
      button.innerHTML = '<span aria-hidden="true">✓</span>';
      const paint = () => {
        const done = isDone(task);
        button.classList.toggle('is-complete', done);
        button.setAttribute('aria-label', done ? 'Actividad completada' : 'Marcar actividad como completada');
        button.title = done ? 'Actividad completada' : 'Marcar como completada';
      };
      paint();
      button.addEventListener('click', async () => {
        if (button.disabled || isDone(task)) return;
        button.disabled = true;
        button.innerHTML = '<span aria-hidden="true">…</span>';
        let reached = false;
        // El control existente avanza un estado por pulsación. Se comprueba
        // el estado después de cada pulsación para detenerse al llegar a Completada.
        for (let step = 0; step < 4; step++) {
          const currentTask = button.closest('.task');
          if (!currentTask) break;
          if (isDone(currentTask)) { reached = true; break; }
          const control = statusButton(currentTask);
          if (!control) break;
          control.click();
          await wait(180);
          if (isDone(currentTask)) { reached = true; break; }
        }
        const currentTask = button.closest('.task');
        reached = reached || !!currentTask && isDone(currentTask);
        button.disabled = false;
        button.innerHTML = '<span aria-hidden="true">✓</span>';
        if (reached) {
          button.classList.add('is-complete');
          button.title = 'Actividad completada';
          button.setAttribute('aria-label', 'Actividad completada');
        } else {
          paint();
          button.title = 'No se confirmó el estado Completada. Usa el control de estado habitual.';
        }
      });
      actions.insertBefore(button, actions.firstChild);
    });
  }
  addChecks();
  new MutationObserver(addChecks).observe(document.body, {childList:true,subtree:true});
})();