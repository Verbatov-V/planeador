(() => {
  'use strict';
  if (window.__workAlertsInstalled) return;
  window.__workAlertsInstalled = true;
  let shownForSession = false;

  const escHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));

  function dueDateTime(task) {
    if (!task.due) return null;
    const [y,m,d] = task.due.split('-').map(Number);
    const [hh,mm] = (task.time || '23:59').split(':').map(Number);
    return new Date(y, m - 1, d, hh || 0, mm || 0, 0, 0);
  }

  function collectAlerts() {
    const now = new Date();
    const limit = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const grouped = new Map();
    const active = (window.db?.tasks || db.tasks).filter(t => t.status !== 'done');

    active.forEach(task => {
      const reasons = [];
      const deadline = dueDateTime(task);
      const isCommitment = ['commitment','meeting','deliverable'].includes(task.type);
      if (isCommitment && deadline && deadline >= now && deadline <= limit) {
        reasons.push('Compromiso en las próximas 24 horas');
      }
      if (task.priority === 'high') reasons.push('Prioridad alta');
      if (reasons.length) grouped.set(task.id, {task, reasons, deadline});
    });

    return [...grouped.values()].sort((a,b) => {
      const ad = a.deadline?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const bd = b.deadline?.getTime() ?? Number.MAX_SAFE_INTEGER;
      return ad - bd || String(a.task.title).localeCompare(String(b.task.title), 'es');
    });
  }

  function fmtDeadline(task, date) {
    if (!date) return 'Sin fecha límite';
    const dateText = date.toLocaleDateString('es-CO', {weekday:'short', day:'numeric', month:'short'});
    return task.time ? dateText + ' · ' + task.time : dateText + ' · durante el día';
  }

  function renderAlerts() {
    const entries = collectAlerts();
    if (!entries.length) return;
    const commitmentCount = entries.filter(x => x.reasons.includes('Compromiso en las próximas 24 horas')).length;
    const highCount = entries.filter(x => x.reasons.includes('Prioridad alta')).length;
    const backdrop = document.createElement('div');
    backdrop.className = 'work-alert-backdrop';
    backdrop.id = 'workAlerts';
    backdrop.innerHTML = `
      <section class="work-alert-modal" role="dialog" aria-modal="true" aria-labelledby="workAlertTitle">
        <header class="work-alert-head">
          <div>
            <div class="work-alert-eyebrow">CENTRO DE GESTIÓN · RESUMEN DE HOY</div>
            <h2 id="workAlertTitle">Asuntos que requieren tu atención</h2>
            <p>${entries.length} actividad(es) para revisar al iniciar.</p>
          </div>
          <button class="work-alert-close" type="button" aria-label="Cerrar notificaciones">×</button>
        </header>
        <div class="work-alert-counts">
          <div><b>${commitmentCount}</b><span>En las próximas 24 h</span></div>
          <div><b>${highCount}</b><span>Prioridad alta</span></div>
        </div>
        <div class="work-alert-list">
          ${entries.map(({task,reasons,deadline}) => `
            <button class="work-alert-item" type="button" data-task-id="${escHtml(task.id)}">
              <span class="work-alert-item-main">
                <strong>${escHtml(task.title)}</strong>
                <small>${escHtml(task.type === 'meeting' ? 'Reunión' : task.type === 'deliverable' ? 'Entregable' : task.type === 'commitment' ? 'Compromiso' : 'Actividad')} · ${escHtml(task.area || 'Sin área')} · ${escHtml(fmtDeadline(task, deadline))}</small>
                <span class="work-alert-tags">${reasons.map(reason => `<i class="${reason === 'Prioridad alta' ? 'high' : 'soon'}">${escHtml(reason)}</i>`).join('')}</span>
              </span>
              <span class="work-alert-arrow" aria-hidden="true">›</span>
            </button>
          `).join('')}
        </div>
        <footer class="work-alert-foot">
          <span>Las actividades completadas no aparecen en este resumen.</span>
          <button class="work-alert-dismiss" type="button">Entendido</button>
        </footer>
      </section>`;
    document.body.appendChild(backdrop);

    const close = () => backdrop.remove();
    backdrop.querySelector('.work-alert-close').addEventListener('click', close);
    backdrop.querySelector('.work-alert-dismiss').addEventListener('click', close);
    backdrop.addEventListener('click', event => { if (event.target === backdrop) close(); });
    backdrop.addEventListener('click', event => {
      const item = event.target.closest('[data-task-id]');
      if (!item) return;
      const taskId = item.getAttribute('data-task-id');
      close();
      if (typeof show === 'function') show('activities');
      if (typeof editTask === 'function') editTask(taskId);
    });
    document.addEventListener('keydown', function onKey(event) {
      if (event.key === 'Escape' && document.getElementById('workAlerts')) {
        close();
        document.removeEventListener('keydown', onKey);
      }
    });
    const firstClose = backdrop.querySelector('.work-alert-close');
    if (firstClose) firstClose.focus();
  }

  function showOnceAfterSync() {
    if (shownForSession || !remoteReady || !currentUser) return;
    shownForSession = true;
    window.setTimeout(renderAlerts, 180);
  }

  const originalEnterWorkspace = enterWorkspace;
  enterWorkspace = async function(user) {
    await originalEnterWorkspace(user);
    showOnceAfterSync();
  };

  if (remoteReady && currentUser) showOnceAfterSync();
  else {
    let attempts = 0;
    const readyCheck = window.setInterval(() => {
      attempts += 1;
      if (remoteReady && currentUser) {
        window.clearInterval(readyCheck);
        showOnceAfterSync();
      } else if (attempts >= 80) {
        window.clearInterval(readyCheck);
      }
    }, 250);
  }
})();