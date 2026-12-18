(() => {
  'use strict';
  if (window.__recurrenceRemindersInstalled) return;
  if (typeof db === 'undefined' || !db || !Array.isArray(db.tasks)) return;
  window.__recurrenceRemindersInstalled = true;

  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[c]));

  function installEditorFields() {
    const dueInput = document.getElementById('fDue');
    const form = document.getElementById('activityForm');
    if (!dueInput || !form || document.getElementById('fEventTime')) return;
    const dueField = dueInput.closest('.field');
    if (!dueField) return;
    dueField.insertAdjacentHTML('afterend',
      '<div class="field"><label for="fEventTime">Hora del evento</label>' +
      '<input id="fEventTime" type="time" aria-describedby="eventTimeHelp">' +
      '<small class="field-help" id="eventTimeHelp">Necesaria para calcular un aviso antes de la reunión o evento.</small></div>' +
      '<div class="field"><label for="fReminderLead">Recordatorio</label>' +
      '<select id="fReminderLead">' +
      '<option value="0">Sin recordatorio</option>' +
      '<option value="5">5 minutos antes</option>' +
      '<option value="15">15 minutos antes</option>' +
      '<option value="30">30 minutos antes</option>' +
      '<option value="60">1 hora antes</option>' +
      '<option value="120">2 horas antes</option>' +
      '<option value="720">12 horas antes</option>' +
      '<option value="1440">24 horas antes</option>' +
      '</select></div>' +
      '<div class="field full reminder-editor-note">En las actividades recurrentes, el recordatorio se recalcula para cada fecha de repetición.</div>');
  }

  function fillEditorFields(task) {
    installEditorFields();
    const time = document.getElementById('fEventTime');
    const lead = document.getElementById('fReminderLead');
    if (time) time.value = task && task.eventTime ? task.eventTime : '';
    if (lead) lead.value = String(task && Number(task.reminderLeadMinutes) > 0
      ? Number(task.reminderLeadMinutes) : 0);
    const form = document.getElementById('activityForm');
    if (form) form.dataset.reminderEditingId = task && task.id != null ? String(task.id) : '';
  }

  if (typeof openTask === 'function') {
    const originalOpenTask = openTask;
    openTask = function(task = null, type = null) {
      const result = originalOpenTask.apply(this, arguments);
      fillEditorFields(task);
      return result;
    };
  }
  installEditorFields();

  let pendingEditorSettings = null;
  if (typeof persist === 'function') {
    const originalPersistWithEditor = persist;
    persist = function(...args) {
      if (pendingEditorSettings) {
        const pending = pendingEditorSettings;
        pendingEditorSettings = null;
        const target = pending.editingId
          ? db.tasks.find(task => String(task.id) === pending.editingId)
          : db.tasks.find(task => !pending.beforeIds.has(String(task.id)));
        if (target) {
          if (pending.eventTime) target.eventTime = pending.eventTime;
          else delete target.eventTime;
          if (pending.lead > 0) {
            target.reminderLeadMinutes = pending.lead;
            const eventAt = new Date(target.due + 'T' + pending.eventTime + ':00');
            target.reminderAt = new Date(eventAt.getTime() - pending.lead * 60000).toISOString();
            delete target.reminderSentAt;
            if ('Notification' in window && window.Notification.permission === 'default') {
              try { window.Notification.requestPermission(); } catch (_) {}
            }
          } else {
            delete target.reminderLeadMinutes;
            delete target.reminderAt;
            delete target.reminderSentAt;
          }
          if (target.recurrenceFrequency) {
            target.recurrenceSeriesId = target.recurrenceSeriesId || target.id;
            target.recurrenceAnchorDay = target.recurrenceAnchorDay || Number(String(target.due || '').slice(-2));
          }
        }
      }
      return originalPersistWithEditor.apply(this, args);
    };
  }

  const activityForm = document.getElementById('activityForm');
  if (activityForm && typeof activityForm.onsubmit === 'function' && !activityForm.dataset.reminderSubmitWrapped) {
    const originalSubmit = activityForm.onsubmit;
    activityForm.onsubmit = function(event) {
      const timeInput = document.getElementById('fEventTime');
      const leadInput = document.getElementById('fReminderLead');
      const dueInput = document.getElementById('fDue');
      const eventTime = timeInput ? timeInput.value : '';
      const lead = leadInput ? Number(leadInput.value) : 0;
      if (lead > 0 && (!dueInput || !dueInput.value || !eventTime)) {
        event.preventDefault();
        if (typeof toast === 'function') toast('Para programar el recordatorio, indica la fecha y la hora del evento.');
        if (!dueInput || !dueInput.value) dueInput && dueInput.focus();
        else timeInput && timeInput.focus();
        return false;
      }
      pendingEditorSettings = {
        beforeIds:new Set(db.tasks.map(task => String(task.id))),
        editingId:this.dataset.reminderEditingId || '',
        eventTime,
        lead
      };
      const result = originalSubmit.call(this, event);
      pendingEditorSettings = null;
      return result;
    };
    activityForm.dataset.reminderSubmitWrapped = '1';
  }
  const style = document.createElement('style');
  style.textContent = `
    .workflow-reminder{display:none!important}
    .workflow-card-tools{grid-template-columns:1fr}
    .reminder-editor-note{font-size:10px;color:var(--muted);margin-top:-2px}
    #fEventTime,#fReminderLead{width:100%;box-sizing:border-box}
    .field-help{display:block;font-size:10px;color:var(--muted);margin-top:4px}
    .calendar-event-time{display:block;font-size:8px;line-height:1.2;opacity:.8}
  `;
  document.head.appendChild(style);

  const dateKey = date => date.getFullYear() + '-' +
    String(date.getMonth() + 1).padStart(2, '0') + '-' +
    String(date.getDate()).padStart(2, '0');

  function shiftDateKey(value, frequency, anchorDay) {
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
    return dateKey(date);
  }

  const seriesKey = task => String(task.recurrenceSeriesId || task.id);

  function tasksForCalendar(startDate, endDate) {
    const start = dateKey(startDate);
    const end = dateKey(endDate);
    const items = db.tasks.filter(task => task.due && task.due >= start && task.due <= end);
    const latestBySeries = new Map();
    db.tasks.forEach(task => {
      if (!task.due || !task.recurrenceFrequency) return;
      const key = seriesKey(task);
      const previous = latestBySeries.get(key);
      if (!previous || String(task.due) > String(previous.due)) latestBySeries.set(key, task);
    });
    latestBySeries.forEach((base, key) => {
      let nextDate = String(base.due);
      const anchor = base.recurrenceAnchorDay || Number(nextDate.slice(-2));
      for (let index = 0; index < 520; index++) {
        nextDate = shiftDateKey(nextDate, base.recurrenceFrequency, anchor);
        if (!nextDate || nextDate > end) break;
        if (nextDate < start) continue;
        const alreadyExists = db.tasks.some(task => seriesKey(task) === key && String(task.due) === nextDate);
        if (alreadyExists) continue;
        items.push({...base, id:base.id, due:nextDate, status:'pending',
          recurrenceProjected:true, recurrenceMasterId:base.id, reminderSentAt:''});
      }
    });
    return items;
  }

  function checkProjectedRecurrenceReminders() {
    const now = Date.now();
    const groups = new Map();
    db.tasks.forEach(task => {
      if (!task.due || !task.recurrenceFrequency) return;
      const key = seriesKey(task);
      const group = groups.get(key) || { first:task, latest:task };
      if (String(task.due) < String(group.first.due)) group.first = task;
      if (String(task.due) > String(group.latest.due)) group.latest = task;
      groups.set(key, group);
    });

    let changed = false;
    groups.forEach(({first, latest}, key) => {
      const lead = Number(latest.reminderLeadMinutes);
      const eventTime = latest.eventTime;
      if (!(lead > 0) || !eventTime) return;

      let occurrenceDate = String(first.due);
      const anchor = latest.recurrenceAnchorDay || Number(occurrenceDate.slice(-2));
      for (let index = 0; index < 10000; index++) {
        occurrenceDate = shiftDateKey(occurrenceDate, latest.recurrenceFrequency, anchor);
        if (!occurrenceDate) break;

        const exists = db.tasks.some(task =>
          seriesKey(task) === key && String(task.due) === occurrenceDate);
        if (exists) continue; // The stored occurrence is handled by the standard reminder monitor.

        const eventAt = new Date(occurrenceDate + 'T' + eventTime + ':00');
        const eventMs = eventAt.getTime();
        if (!Number.isFinite(eventMs)) break;
        if (eventMs <= now) continue;

        const triggerAt = eventMs - lead * 60000;
        if (triggerAt > now) break; // Later occurrences are even further in the future.

        if (!Array.isArray(latest.reminderSentOccurrences)) latest.reminderSentOccurrences = [];
        if (latest.reminderSentOccurrences.includes(occurrenceDate)) continue;

        latest.reminderSentOccurrences.push(occurrenceDate);
        const dateLabel = eventAt.toLocaleString('es-CO', {dateStyle:'medium', timeStyle:'short'});
        const body = 'Próxima repetición: ' + dateLabel + '.';
        if ('Notification' in window && window.Notification.permission === 'granted') {
          try {
            const notification = new window.Notification(latest.title || 'Recordatorio de actividad', {
              body, tag:'task-' + latest.id + '-' + occurrenceDate
            });
            notification.onclick = () => {
              window.focus();
              if (typeof editTask === 'function') editTask(latest.id);
            };
          } catch (_) {
            if (typeof toast === 'function') toast('Recordatorio: ' + (latest.title || 'Actividad') + ' · ' + dateLabel);
          }
        } else if (typeof toast === 'function') {
          toast('Recordatorio: ' + (latest.title || 'Actividad') + ' · ' + dateLabel);
        }
        changed = true;
      }
    });
    if (changed && typeof persist === 'function') persist();
  }

  setInterval(checkProjectedRecurrenceReminders, 15000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkProjectedRecurrenceReminders();
  });
  window.addEventListener('focus', checkProjectedRecurrenceReminders);

  function renderCalendarWithRecurrence() {
    if (typeof calDate === 'undefined') return;
    const month = calDate.getMonth();
    const first = new Date(calDate.getFullYear(), month, 1);
    const start = new Date(calDate.getFullYear(), month, 1, 12);
    start.setDate(1 - ((first.getDay() + 6) % 7));
    const end = new Date(start);
    end.setDate(start.getDate() + 41);
    const monthName = document.getElementById('monthName');
    if (monthName) monthName.textContent = calDate.toLocaleDateString('es-CO', {month:'long', year:'numeric'});
    const host = document.getElementById('calendar');
    if (!host) return;
    const weekdays = ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
    let out = weekdays.map(day => '<div class="dow">' + day + '</div>').join('');
    const today = dateKey(new Date());
    const items = tasksForCalendar(start, end);
    for (let index = 0; index < 42; index++) {
      const day = new Date(start);
      day.setDate(start.getDate() + index);
      const key = dateKey(day);
      const dayItems = items.filter(task => task.due === key)
        .sort((a, b) => String(a.eventTime || '').localeCompare(String(b.eventTime || '')) ||
          String(a.title || '').localeCompare(String(b.title || ''), 'es'));
      out += '<div class="day ' + (day.getMonth() !== month ? 'out ' : '') +
        (key === today ? 'today' : '') + '">' +
        '<div class="daynum">' + day.getDate() + '</div>' +
        dayItems.slice(0, 3).map(task => {
          const color = (typeof COL !== 'undefined' && COL[task.status]) || '#64748b';
          const marker = task.recurrenceFrequency ? '↻ ' : '';
          const time = task.eventTime ? ' · ' + escapeHtml(task.eventTime) : '';
          return '<div class="event" title="' + escapeHtml(task.title) + time +
            '" style="background:' + color + '30;color:' + color + ';border:1px solid ' + color + '80"' +
            ' onclick="editTask(\'' + escapeHtml(task.id) + '\')">' +
            marker + escapeHtml(task.title) + (task.eventTime ? '<small class="calendar-event-time">' +
              escapeHtml(task.eventTime) + '</small>' : '') + '</div>';
        }).join('') +
        (dayItems.length > 3 ? '<div class="muted" style="font-size:9px;margin-top:3px">+' +
          (dayItems.length - 3) + ' más</div>' : '') + '</div>';
    }
    host.innerHTML = out;
  }

  function renderWeekWithRecurrence() {
    if (typeof weekOffset === 'undefined') return;
    const now = new Date();
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + weekOffset * 7);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const days = ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
    const today = dateKey(now);
    const items = tasksForCalendar(monday, sunday);
    let out = '';
    for (let index = 0; index < 7; index++) {
      const day = new Date(monday);
      day.setDate(monday.getDate() + index);
      const key = dateKey(day);
      const dayItems = items.filter(task => task.due === key)
        .sort((a, b) => String(a.eventTime || '').localeCompare(String(b.eventTime || '')) ||
          String(a.title || '').localeCompare(String(b.title || ''), 'es'));
      out += '<div class="week-day ' + (key === today ? 'today' : '') + '">' +
        '<h3>' + days[index] + '</h3><small>' +
        day.toLocaleDateString('es-CO', {day:'numeric', month:'short'}) + '</small>' +
        (dayItems.map(task => '<div class="week-task" style="border-color:' +
          ((typeof COL !== 'undefined' && COL[task.status]) || '#64748b') +
          '" onclick="editTask(\'' + escapeHtml(task.id) + '\')"><b>' +
          (task.recurrenceFrequency ? '↻ ' : '') + escapeHtml(task.title) + '</b>' +
          (task.eventTime ? '<small>' + escapeHtml(task.eventTime) + '</small>' : '') +
          ((typeof ST !== 'undefined' && ST[task.status]) || '') + '</div>').join('') ||
          '<div class="muted" style="font-size:9px;margin-top:12px">Sin actividades</div>') +
        '</div>';
    }
    const weekLabel = document.getElementById('weekLabel');
    if (weekLabel) weekLabel.textContent =
      monday.toLocaleDateString('es-CO', {day:'numeric', month:'short'}) + ' – ' +
      sunday.toLocaleDateString('es-CO', {day:'numeric', month:'short', year:'numeric'});
    const weekGrid = document.getElementById('weekGrid');
    if (weekGrid) weekGrid.innerHTML = out;
    const noDate = document.getElementById('unscheduled');
    if (noDate) {
      const unscheduled = db.tasks.filter(task => !task.due && task.status !== 'done');
      noDate.innerHTML = unscheduled.length ? unscheduled.map(taskCard).join('') :
        (typeof empty === 'function' ? empty('Todas las actividades activas tienen fecha asignada.') : '');
    }
  }

  if (typeof renderCalendar === 'function') renderCalendar = renderCalendarWithRecurrence;
  if (typeof renderWeek === 'function') renderWeek = renderWeekWithRecurrence;
  installEditorFields();
  if (typeof renderCalendar === 'function') renderCalendar();
  if (typeof renderWeek === 'function') renderWeek();
})();