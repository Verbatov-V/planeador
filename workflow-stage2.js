(() => {
  'use strict';
  if (window.__workflowStage2Installed) return;
  if (typeof db === 'undefined' || !db || !Array.isArray(db.tasks) ||
      typeof taskCard !== 'function' || typeof persist !== 'function' ||
      typeof renderAll !== 'function') {
    console.error('No se pudo instalar la etapa 2: el núcleo de actividades no está disponible.');
    return;
  }
  window.__workflowStage2Installed = true;

  const escHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[c]));
  const byId = value => db.tasks.find(task => String(task.id) === String(value));
  const statusLabel = task => (typeof ST !== 'undefined' && ST[task.status]) || task.status || 'Sin estado';
  const dependenciesOf = task => Array.isArray(task.dependsOn) ? task.dependsOn.map(String) : [];
  const blockersOf = task => dependenciesOf(task).map(byId).filter(item => item && item.status !== 'done');
  const dependencyPathReaches = (fromId, targetId, visited = new Set()) => {
    const key = String(fromId);
    if (key === String(targetId)) return true;
    if (visited.has(key)) return false;
    visited.add(key);
    const task = byId(key);
    if (!task) return false;
    return dependenciesOf(task).some(depId => dependencyPathReaches(depId, targetId, visited));
  };
  const localDateTimeValue = value => {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0,16);
  };
  const dateKey = date => date.getFullYear() + '-' + String(date.getMonth()+1).padStart(2,'0') + '-' + String(date.getDate()).padStart(2,'0');
  const parseDateKey = value => {
    const parts = String(value || '').split('-').map(Number);
    if (parts.length !== 3 || !parts.every(Number.isFinite)) return null;
    return new Date(parts[0],parts[1]-1,parts[2],12,0,0,0);
  };
  const addDays = (date, days) => {
    const next = new Date(date);
    next.setDate(next.getDate()+days);
    return next;
  };
  const startOfWeek = date => {
    const result = new Date(date.getFullYear(),date.getMonth(),date.getDate(),12);
    result.setDate(result.getDate()-((result.getDay()+6)%7));
    return result;
  };

  // ---------- Activity dependencies ----------
  const originalTaskCard = taskCard;
  taskCard = function(task) {
    let html = originalTaskCard(task);
    const deps = dependenciesOf(task).map(id => byId(id)).filter(Boolean);
    const missing = dependenciesOf(task).filter(id => !byId(id));
    const blockers = blockersOf(task);
    const options = db.tasks
      .filter(item => String(item.id) !== String(task.id) && !dependenciesOf(task).includes(String(item.id)))
      .slice()
      .sort((a,b) => String(a.title||'').localeCompare(String(b.title||''),'es'))
      .map(item => '<option value="' + escHtml(item.id) + '">' +
        escHtml(item.title) + ' · ' + escHtml(statusLabel(item)) + '</option>').join('');
    const depRows = deps.map(dep => {
      const done = dep.status === 'done';
      return '<div class="workflow-dep-row ' + (done ? 'done' : 'blocked') + '">' +
        '<span>' + (done ? '✓' : '◷') + ' ' + escHtml(dep.title) + '</span>' +
        '<small>' + escHtml(statusLabel(dep)) + '</small>' +
        '<button type="button" title="Quitar dependencia" aria-label="Quitar dependencia" data-dep-action="remove" data-task-id="' +
        escHtml(task.id) + '" data-dep-id="' + escHtml(dep.id) + '">×</button></div>';
    }).join('') + missing.map(id =>
      '<div class="workflow-dep-row missing"><span>Dependencia no encontrada (' + escHtml(id) + ')</span>' +
      '<small>Revisar</small><button type="button" data-dep-action="remove" data-task-id="' +
      escHtml(task.id) + '" data-dep-id="' + escHtml(id) + '">×</button></div>'
    ).join('');
    const dependencies = '<div class="workflow-tool-block">' +
      '<div class="workflow-tool-title">⇢ Dependencias' +
        (blockers.length ? '<span class="workflow-blocked-badge">Bloqueada</span>' : '') +
      '</div>' +
      (depRows ? '<div class="workflow-dep-list">' + depRows + '</div>' :
        '<small class="workflow-muted">Esta actividad no depende de otra.</small>') +
      '<div class="workflow-add-dep">' +
        '<select aria-label="Actividad previa" data-dep-select="' + escHtml(task.id) + '">' +
          '<option value="">Seleccionar actividad previa…</option>' + options +
        '</select>' +
        '<button type="button" data-dep-action="add" data-task-id="' + escHtml(task.id) +
          '"' + (options ? '' : ' disabled') + '>Agregar</button>' +
      '</div>' +
      (blockers.length ? '<small class="workflow-blocker-help">Completa primero: ' +
        escHtml(blockers.map(item=>item.title).join(', ')) + '.</small>' : '') +
    '</div>';

    const reminderValue = task.reminderAt || '';
    const reminder = '<div class="workflow-tool-block workflow-reminder">' +
      '<div class="workflow-tool-title">◷ Recordatorio</div>' +
      '<div class="workflow-reminder-controls">' +
        '<input type="datetime-local" aria-label="Fecha y hora del recordatorio" data-reminder-input="' +
          escHtml(task.id) + '" value="' + escHtml(localDateTimeValue(reminderValue)) + '">' +
        '<button type="button" data-reminder-action="save" data-task-id="' + escHtml(task.id) + '">Guardar</button>' +
        (reminderValue ? '<button type="button" class="workflow-clear-reminder" data-reminder-action="clear" data-task-id="' +
          escHtml(task.id) + '">Quitar</button>' : '') +
      '</div>' +
      '<small class="workflow-muted">' + (reminderValue
        ? 'Programado para ' + escHtml(new Date(reminderValue).toLocaleString('es-CO',{dateStyle:'medium',timeStyle:'short'})) +
          (task.reminderSentAt ? ' · Ya notificado' : '')
        : 'Elige cuándo quieres recibir una notificación.') +
      '</small><small class="workflow-muted">Los avisos se ejecutan mientras el organizador permanezca abierto.</small></div>';

    return html.replace(/<\/article>\s*$/, '<div class="workflow-card-tools">' + dependencies + reminder + '</div></article>');
  };

  function persistWithLog(task, message) {
    if (typeof log === 'function') log(task,message);
    persist();
  }

  document.addEventListener('click', async event => {
    const depButton = event.target.closest('[data-dep-action]');
    if (depButton) {
      const task = byId(depButton.dataset.taskId);
      if (!task) return;
      const depId = String(depButton.dataset.depId || '');
      if (depButton.dataset.depAction === 'add') {
        const card = depButton.closest('article.task');
        const picker = card && card.querySelector('select[data-dep-select]');
        const selected = picker && String(picker.value || '');
        if (!selected) {
          if (typeof toast === 'function') toast('Selecciona una actividad previa.');
          return;
        }
        if (selected === String(task.id)) {
          if (typeof toast === 'function') toast('Una actividad no puede depender de sí misma.');
          return;
        }
        if (dependencyPathReaches(selected,task.id)) {
          if (typeof toast === 'function') toast('No se puede crear esta dependencia: produciría un ciclo.');
          return;
        }
        if (!Array.isArray(task.dependsOn)) task.dependsOn = [];
        if (!task.dependsOn.map(String).includes(selected)) task.dependsOn.push(selected);
        persistWithLog(task,'Dependencia agregada: ' + (byId(selected)?.title || selected));
        if (typeof toast === 'function') toast('Dependencia agregada');
      } else if (depButton.dataset.depAction === 'remove') {
        task.dependsOn = dependenciesOf(task).filter(id => id !== depId);
        if (!task.dependsOn.length) delete task.dependsOn;
        persistWithLog(task,'Dependencia eliminada');
        if (typeof toast === 'function') toast('Dependencia eliminada');
      }
      return;
    }

    const reminderButton = event.target.closest('[data-reminder-action]');
    if (reminderButton) {
      const task = byId(reminderButton.dataset.taskId);
      if (!task) return;
      if (reminderButton.dataset.reminderAction === 'clear') {
        delete task.reminderAt;
        delete task.reminderSentAt;
        persistWithLog(task,'Recordatorio eliminado');
        if (typeof toast === 'function') toast('Recordatorio eliminado');
        return;
      }
      const card = reminderButton.closest('article.task');
      const input = card && card.querySelector('input[data-reminder-input]');
      const value = input && input.value;
      if (!value) {
        if (typeof toast === 'function') toast('Selecciona la fecha y hora del recordatorio.');
        return;
      }
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) {
        if (typeof toast === 'function') toast('La fecha del recordatorio no es válida.');
        return;
      }
      if (date.getTime() <= Date.now()) {
        if (typeof toast === 'function') toast('El recordatorio debe programarse para una hora futura.');
        return;
      }
      task.reminderAt = date.toISOString();
      delete task.reminderSentAt;
      if ('Notification' in window && window.Notification.permission === 'default') {
        try { await window.Notification.requestPermission(); } catch (_) {}
      }
      persistWithLog(task,'Recordatorio programado para ' + date.toLocaleString('es-CO'));
      if (typeof toast === 'function') {
        toast(('Notification' in window && window.Notification.permission === 'granted')
          ? 'Recordatorio guardado'
          : 'Recordatorio guardado. Activa las notificaciones del navegador para recibir avisos.');
      }
      return;
    }

    if (event.target.closest('#workflowEnableNotifications')) {
      if (!('Notification' in window)) {
        if (typeof toast === 'function') toast('Este navegador no admite notificaciones.');
        return;
      }
      try {
        const permission = await window.Notification.requestPermission();
        if (typeof toast === 'function') toast(permission === 'granted'
          ? 'Notificaciones activadas'
          : 'El navegador no concedió permiso para notificaciones.');
      } catch (_) {
        if (typeof toast === 'function') toast('No fue posible activar las notificaciones.');
      }
    }
  });

  // A blocked activity cannot be completed through the status button or quick check.
  if (typeof advanceTask === 'function') {
    const originalAdvanceTask = advanceTask;
    advanceTask = function(taskId) {
      const task = byId(taskId);
      const order = ['radar','pending','progress','done'];
      const currentIndex = task ? order.indexOf(task.status) : -1;
      const nextStatus = currentIndex >= 0 ? order[(currentIndex + 1) % order.length] : null;
      if (task && nextStatus === 'done' && blockersOf(task).length) {
        if (typeof toast === 'function') toast('No puedes completar esta actividad: primero resuelve sus dependencias.');
        return;
      }
      return originalAdvanceTask.apply(this,arguments);
    };
  }
  if (typeof window.toggleTaskComplete === 'function') {
    const originalToggleComplete = window.toggleTaskComplete;
    window.toggleTaskComplete = function(taskId) {
      const task = byId(taskId);
      if (task && task.status !== 'done' && blockersOf(task).length) {
        if (typeof toast === 'function') toast('No puedes completar esta actividad: primero resuelve sus dependencias.');
        return;
      }
      return originalToggleComplete.apply(this,arguments);
    };
  }

  // This guard also covers completion triggered when all subtasks are checked.
  const previousStatuses = new Map(db.tasks.map(task=>[String(task.id),task.status]));
  const originalPersist = persist;
  persist = function(...args) {
    db.tasks.forEach(task => {
      const key = String(task.id);
      const previous = previousStatuses.get(key);
      if (task.status === 'done' && previous !== 'done' && blockersOf(task).length) {
        task.status = previous && previous !== 'done' ? previous : 'progress';
        if (typeof toast === 'function') toast('Actividad bloqueada: hay dependencias pendientes.');
      }
      previousStatuses.set(key,task.status);
    });
    return originalPersist.apply(this,args);
  };
  const originalRenderAll = renderAll;
  renderAll = function(...args) {
    const result = originalRenderAll.apply(this,args);
    db.tasks.forEach(task => previousStatuses.set(String(task.id),task.status));
    return result;
  };

  // ---------- Gantt-style timeline ----------
  let timelineOffset = 0;
  const nav = document.getElementById('nav');
  const main = document.querySelector('main');
  if (nav && main && !document.getElementById('view-timeline')) {
    const navButton = document.createElement('button');
    navButton.type = 'button';
    navButton.dataset.view = 'timeline';
    navButton.innerHTML = '▥ <span>Cronograma</span>';
    const reportsButton = nav.querySelector('[data-view="reports"]');
    nav.insertBefore(navButton,reportsButton || null);

    const section = document.createElement('section');
    section.className = 'view';
    section.id = 'view-timeline';
    section.innerHTML =
      '<div class="top"><div><div class="eyebrow">PLANIFICACIÓN Y DEPENDENCIAS</div>' +
      '<h1>Cronograma</h1><p>Vista tipo Gantt con fechas de inicio, vencimientos y relaciones entre actividades.</p></div>' +
      '<div class="actions"><button type="button" class="btn" id="workflowEnableNotifications">Activar notificaciones</button></div></div>' +
      '<div class="panel workflow-timeline-panel"><div class="toolbar">' +
      '<div class="cal-controls"><button class="btn sm" id="workflowTimelinePrev">←</button>' +
      '<strong id="workflowTimelineTitle"></strong><button class="btn sm" id="workflowTimelineNext">→</button></div>' +
      '<span class="muted">Ventana de 4 semanas · Desplázate horizontalmente para ver todos los días.</span></div>' +
      '<div class="workflow-gantt-scroll"><div id="workflowGantt"></div></div>' +
      '<div class="workflow-gantt-legend"><span><i class="workflow-legend-dot pending"></i>Pendiente</span>' +
      '<span><i class="workflow-legend-dot progress"></i>En desarrollo</span>' +
      '<span><i class="workflow-legend-dot done"></i>Completada</span>' +
      '<span><i class="workflow-legend-dot blocked"></i>Bloqueada por dependencia</span></div></div>' +
      '<div class="panel section-panel"><div class="panel-head"><div><h2>Sin fechas para el cronograma</h2>' +
      '<p>Actividades que necesitan una fecha de inicio o vencimiento.</p></div></div>' +
      '<div class="task-list" id="workflowNoDates"></div></div>';
    main.appendChild(section);
    navButton.addEventListener('click',() => setTimeout(renderTimeline,0));
    section.querySelector('#workflowTimelinePrev').addEventListener('click',()=>{timelineOffset-=28;renderTimeline();});
    section.querySelector('#workflowTimelineNext').addEventListener('click',()=>{timelineOffset+=28;renderTimeline();});
    section.querySelector('#workflowGantt').addEventListener('click',event=>{
      const row=event.target.closest('[data-gantt-task]');
      if(row && typeof editTask === 'function') editTask(row.dataset.ganttTask);
    });
  }

  function renderTimeline() {
    const host=document.getElementById('workflowGantt');
    if(!host)return;
    const today=startOfWeek(new Date());
    const rangeStart=addDays(today,timelineOffset);
    const rangeEnd=addDays(rangeStart,27);
    const title=document.getElementById('workflowTimelineTitle');
    if(title) title.textContent=rangeStart.toLocaleDateString('es-CO',{day:'numeric',month:'short'})+
      ' – '+rangeEnd.toLocaleDateString('es-CO',{day:'numeric',month:'short',year:'numeric'});

    const dated=[],undated=[];
    db.tasks.forEach(task=>{
      const start=parseDateKey(task.start) || parseDateKey(task.due);
      const end=parseDateKey(task.due) || parseDateKey(task.start);
      if(!start || !end){undated.push(task);return;}
      dated.push({task,start:start<end?start:end,end:start>end?start:end});
    });
    const gridStart=dateKey(rangeStart);
    const headers=Array.from({length:28},(_,index)=>{
      const d=addDays(rangeStart,index);
      const day=d.toLocaleDateString('es-CO',{weekday:'short'}).replace('.','');
      return '<div class="workflow-gantt-day ' + (dateKey(d)===dateKey(new Date())?'today':'') + '">' +
        '<small>' + day + '</small><b>' + d.getDate() + '</b></div>';
    }).join('');
    const rows=dated.map(item=>{
      const startIndex=Math.max(0,Math.floor((item.start-rangeStart)/86400000));
      const endIndex=Math.min(27,Math.floor((item.end-rangeStart)/86400000));
      if(endIndex<0 || startIndex>27)return '';
      const left=Math.min(startIndex,endIndex),right=Math.max(startIndex,endIndex);
      const blockers=blockersOf(item.task);
      const statusClass=blockers.length?'blocked':(item.task.status||'pending');
      const deps=dependenciesOf(item.task).map(byId).filter(Boolean);
      return '<div class="workflow-gantt-row" data-gantt-task="' + escHtml(item.task.id) + '">' +
        '<div class="workflow-gantt-label"><strong>' + escHtml(item.task.title) + '</strong>' +
          '<small>' + escHtml(statusLabel(item.task)) + (deps.length?' · '+deps.length+' dependencia(s)':'') + '</small></div>' +
        '<div class="workflow-gantt-track"><div class="workflow-gantt-bar ' + statusClass +
          '" style="grid-column:' + (left+1) + '/' + (right+2) + '" title="' +
          escHtml(item.task.title + ' · ' + item.start.toLocaleDateString('es-CO') + ' – ' + item.end.toLocaleDateString('es-CO')) +
          '"></div></div></div>';
    }).filter(Boolean).join('');
    host.innerHTML='<div class="workflow-gantt">' +
      '<div class="workflow-gantt-header"><div class="workflow-gantt-label header-label">Actividad</div>' +
      '<div class="workflow-gantt-days">' + headers + '</div></div>' +
      (rows || '<div class="empty"><b>No hay actividades en esta ventana.</b>Asigna fechas de inicio o vencimiento para verlas aquí.</div>') +
      '</div>';
    const noDate=document.getElementById('workflowNoDates');
    if(noDate) noDate.innerHTML=undated.length?undated.map(taskCard).join(''):
      (typeof empty==='function'?empty('Todas las actividades tienen fecha para el cronograma.'):'');
  }

  // ---------- Browser reminders ----------
  let reminderTimer=null;
  const remindedThisSession=new Set();
  function checkReminders() {
    if (typeof db === 'undefined' || !db || !Array.isArray(db.tasks)) return;
    const now=Date.now();
    let changed=false;
    db.tasks.forEach(task=>{
      if(!task.reminderAt || task.reminderSentAt || remindedThisSession.has(String(task.id)))return;
      const trigger=new Date(task.reminderAt).getTime();
      if(!Number.isFinite(trigger) || trigger>now)return;
      remindedThisSession.add(String(task.id));
      const body=(task.due?'Fecha límite: '+task.due+'. ':'')+(task.area||'');
      if('Notification' in window && window.Notification.permission==='granted'){
        try {
          const notification=new window.Notification(task.title||'Recordatorio de actividad',{body,tag:'task-'+task.id});
          notification.onclick=()=>{window.focus();if(typeof editTask==='function')editTask(task.id);};
        } catch (_) {
          if(typeof toast==='function')toast('Recordatorio: '+(task.title||'Actividad'));
        }
      } else if(typeof toast==='function') {
        toast('Recordatorio: '+(task.title||'Actividad'));
      }
      task.reminderSentAt=new Date().toISOString();
      changed=true;
    });
    if(changed && typeof persist==='function')persist();
  }
  reminderTimer=setInterval(checkReminders,15000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkReminders();});
  window.addEventListener('focus',checkReminders);

  const style=document.createElement('style');
  style.textContent=`
    .workflow-card-tools{grid-column:2/-1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;padding:9px 10px;margin:0 0 2px;border:1px solid var(--line);border-radius:9px;background:var(--bg);min-width:0}
    .workflow-tool-block{display:grid;gap:6px;min-width:0;align-content:start}
    .workflow-tool-title{display:flex;align-items:center;gap:8px;font-size:10px;font-weight:750;color:var(--ink)}
    .workflow-muted{font-size:9px;color:var(--muted)}
    .workflow-blocked-badge{background:#fff0e8;color:#a84622;border-radius:20px;padding:2px 6px;font-size:9px}
    .workflow-dep-list{display:grid;gap:4px}
    .workflow-dep-row{display:flex;align-items:center;gap:6px;padding:5px 7px;border-radius:6px;background:var(--surface);font-size:10px;min-width:0}
    .workflow-dep-row span{flex:1;min-width:0;overflow-wrap:anywhere}
    .workflow-dep-row small{font-size:9px;color:var(--muted);white-space:nowrap}
    .workflow-dep-row.done{color:var(--green)}
    .workflow-dep-row.blocked{color:#a84622}
    .workflow-dep-row.missing{color:var(--muted)}
    .workflow-dep-row button{border:0;background:transparent;color:var(--muted);font-size:15px;padding:0 4px}
    .workflow-add-dep,.workflow-reminder-controls{display:flex;gap:5px;min-width:0;flex-wrap:wrap}
    .workflow-add-dep select,.workflow-reminder-controls input{min-width:0;flex:1;border:1px solid var(--line);border-radius:7px;padding:6px 8px;background:var(--surface);color:var(--ink);font:inherit;font-size:10px}
    .workflow-add-dep button,.workflow-reminder-controls button{border:1px solid var(--line);border-radius:7px;padding:6px 9px;background:var(--surface);color:var(--ink);font-size:10px;font-weight:700}
    .workflow-add-dep button:disabled{opacity:.45}
    .workflow-blocker-help{font-size:9px;color:#a84622}
    .workflow-reminder-controls input{flex-basis:170px}
    .workflow-reminder-controls .workflow-clear-reminder{color:var(--muted)}
    .workflow-gantt-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}
    .workflow-gantt{min-width:1050px;padding:10px}
    .workflow-gantt-header,.workflow-gantt-row{display:grid;grid-template-columns:210px minmax(0,1fr);gap:8px;align-items:stretch}
    .workflow-gantt-header{position:sticky;top:0;background:var(--surface);z-index:2;border-bottom:1px solid var(--line)}
    .workflow-gantt-label{display:flex;flex-direction:column;justify-content:center;gap:3px;padding:6px 8px;min-width:0}
    .workflow-gantt-label strong{font-size:10px;overflow-wrap:anywhere}
    .workflow-gantt-label small{font-size:9px;color:var(--muted)}
    .workflow-gantt-days{display:grid;grid-template-columns:repeat(28,28px)}
    .workflow-gantt-day{display:grid;justify-items:center;gap:2px;padding:5px 0;border-left:1px solid var(--line);font-size:9px;color:var(--muted)}
    .workflow-gantt-day b{font-size:10px;color:var(--ink)}
    .workflow-gantt-day.today{background:#fff8e9}
    .workflow-gantt-row{min-height:42px;border-bottom:1px solid var(--line);cursor:pointer}
    .workflow-gantt-row:hover{background:var(--bg)}
    .workflow-gantt-track{display:grid;grid-template-columns:repeat(28,28px);grid-template-rows:1fr;align-items:center;background:repeating-linear-gradient(to right,transparent 0,transparent 27px,var(--line) 27px, var(--line) 28px)}
    .workflow-gantt-bar{height:13px;border-radius:5px;min-width:5px;margin:0 2px}
    .workflow-gantt-bar.pending{background:#b78027}
    .workflow-gantt-bar.progress{background:#4777c7}
    .workflow-gantt-bar.done{background:#268568}
    .workflow-gantt-bar.blocked{background:#c56b48}
    .workflow-gantt-legend{display:flex;gap:13px;flex-wrap:wrap;padding:10px 15px;color:var(--muted);font-size:10px}
    .workflow-legend-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px}
    .workflow-legend-dot.pending{background:#b78027}.workflow-legend-dot.progress{background:#4777c7}
    .workflow-legend-dot.done{background:#268568}.workflow-legend-dot.blocked{background:#c56b48}
    .global-search-launch{position:relative;z-index:1}
    @media(max-width:760px){.workflow-card-tools{grid-column:2/-1;grid-template-columns:1fr}.workflow-add-dep select,.workflow-reminder-controls input{font-size:16px}.workflow-add-dep button,.workflow-reminder-controls button{font-size:11px}.workflow-gantt{padding:6px}}
  `;
  document.head.appendChild(style);
  renderTimeline();
})();
