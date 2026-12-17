(() => {
  'use strict';
  const DONE = '.pill.s-done';
  const isDone = task => !!task.querySelector(DONE) || [...task.querySelectorAll('.pill')].some(el => /completad[oa]s?/i.test(el.textContent));
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  function addChecks() {
    document.querySelectorAll('.task').forEach(task => {
      const actions = task.querySelector('.task-actions');
      if (!actions || actions.querySelector('.complete-check')) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'iconbtn complete-check';
      button.setAttribute('aria-label', 'Marcar actividad como completada');
      button.title = 'Marcar como completada';
      button.innerHTML = '<span aria-hidden="true">✓</span>';
      if (isDone(task)) {
        button.classList.add('is-complete');
        button.setAttribute('aria-label', 'Actividad completada');
        button.title = 'Actividad completada';
      }
      button.addEventListener('click', async () => {
        if (button.disabled || isDone(task)) return;
        const cycle = actions.querySelectorAll('.iconbtn:not(.complete-check)');
        const statusControl = cycle[cycle.length - 1];
        if (!statusControl) return;
        button.disabled = true;
        button.textContent = '…';
        for (let i = 0; i < 4; i++) {
          if (isDone(task)) break;
          statusControl.click();
          await wait(140);
        }
        const done = isDone(task);
        if (!done) {
          button.textContent = '✓';
          button.disabled = false;
          button.title = 'No se pudo confirmar el cambio de estado. Usa el control de estado habitual.';
          return;
        }
        button.textContent = '✓';
        button.classList.add('is-complete');
        button.setAttribute('aria-label', 'Actividad completada');
        button.title = 'Actividad completada';
        button.disabled = false;
      });
      actions.insertBefore(button, actions.firstChild);
    });
  }
  addChecks();
  const observer = new MutationObserver(addChecks);
  observer.observe(document.body, {childList:true,subtree:true});
})();