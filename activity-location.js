(() => {
  'use strict';
  if (window.__activityLocationFieldsInstalled) return;
  if (typeof db === 'undefined' || !db || !Array.isArray(db.tasks) ||
      typeof taskCard !== 'function' || typeof persist !== 'function') {
    console.error('No se pudieron instalar los campos de municipio y modalidad.');
    return;
  }
  window.__activityLocationFieldsInstalled = true;

  const municipalities = [
    {group:'Tramo Sur',items:['La Dorada','Sonsón','Puerto Triunfo','Puerto Nare','Puerto Berrío']},
    {group:'Tramo Centro',items:['Cimitarra','Puerto Parra','Simacota','Barrancabermeja','Puerto Wilches','Rionegro','Sabana de Torres','La Esperanza']},
    {group:'Tramo Norte',items:['San Alberto','San Martín','Aguachica','Río de Oro','Gamarra','La Gloria','Pelaya','Pailitas','Tamalameque','Curumaní','Chiriguaná','Chimichagua']}
  ];

  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g,c=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));

  function installFields() {
    const areaInput = document.getElementById('fArea');
    const form = document.getElementById('activityForm');
    if (!areaInput || !form || document.getElementById('fMunicipality')) return;
    const anchor = areaInput.closest('.field');
    if (!anchor) return;

    const groups = municipalities.map(group =>
      '<optgroup label="' + escapeHtml(group.group) + '">' +
      group.items.map(name => '<option value="' + escapeHtml(name) + '">' + escapeHtml(name) + '</option>').join('') +
      '</optgroup>'
    ).join('');

    anchor.insertAdjacentHTML('afterend',
      '<div class="field full activity-location-field">' +
        '<label for="fMunicipality">Municipio / lugar</label>' +
        '<select id="fMunicipality" name="municipality">' +
          '<option value="">Sin especificar</option>' + groups +
          '<option value="__other__">Otro municipio / lugar</option>' +
        '</select>' +
        '<input type="text" id="fOtherLocation" name="otherLocation" maxlength="120" ' +
          'placeholder="Escribe el municipio o lugar" style="display:none;margin-top:7px" disabled>' +
      '</div>' +
      '<div class="field full activity-modality-field">' +
        '<label class="activity-virtual-label" for="fIsVirtual">' +
          '<input type="checkbox" id="fIsVirtual" name="isVirtual">' +
          '<span>Evento virtual</span>' +
        '</label>' +
        '<small class="activity-field-help">Marca esta opción para reuniones o actividades virtuales. También puedes indicar un municipio si es un evento híbrido.</small>' +
      '</div>'
    );
    const select = document.getElementById('fMunicipality');
    if (select) select.addEventListener('change', updateOtherLocationVisibility);
    updateOtherLocationVisibility();
  }

  function updateOtherLocationVisibility() {
    const select = document.getElementById('fMunicipality');
    const other = document.getElementById('fOtherLocation');
    if (!select || !other) return;
    const visible = select.value === '__other__';
    other.style.display = visible ? 'block' : 'none';
    other.disabled = !visible;
    other.required = visible;
    if (!visible) other.value = '';
  }

  function fillFields(task) {
    installFields();
    const select = document.getElementById('fMunicipality');
    const other = document.getElementById('fOtherLocation');
    const virtual = document.getElementById('fIsVirtual');
    if (!select || !other || !virtual) return;

    const municipality = String(task && task.municipality || '');
    const customPlace = String(task && task.otherLocation || '');
    if (customPlace || (municipality && !municipalities.some(group => group.items.includes(municipality)))) {
      select.value = '__other__';
      other.value = customPlace || municipality;
    } else {
      select.value = municipality;
      other.value = '';
    }
    virtual.checked = !!(task && task.isVirtual);
    updateOtherLocationVisibility();

    const form = document.getElementById('activityForm');
    if (form) form.dataset.locationEditingId = task && task.id != null ? String(task.id) : '';
  }

  if (typeof openTask === 'function') {
    const originalOpenTask = openTask;
    openTask = function(task = null, type = null) {
      const result = originalOpenTask.apply(this, arguments);
      fillFields(task);
      return result;
    };
  }
  installFields();

  let pendingLocationSettings = null;
  const originalPersist = persist;
  persist = function(...args) {
    if (pendingLocationSettings) {
      const pending = pendingLocationSettings;
      pendingLocationSettings = null;
      const target = pending.editingId
        ? db.tasks.find(task => String(task.id) === pending.editingId)
        : db.tasks.find(task => !pending.beforeIds.has(String(task.id)));
      if (target) {
        target.municipality = pending.municipality;
        if (pending.otherLocation) target.otherLocation = pending.otherLocation;
        else delete target.otherLocation;
        target.isVirtual = pending.isVirtual;
      }
    }
    return originalPersist.apply(this, args);
  };

  const form = document.getElementById('activityForm');
  if (form && typeof form.onsubmit === 'function' && !form.dataset.locationSubmitWrapped) {
    const originalSubmit = form.onsubmit;
    form.onsubmit = function(event) {
      installFields();
      const select = document.getElementById('fMunicipality');
      const other = document.getElementById('fOtherLocation');
      const virtual = document.getElementById('fIsVirtual');
      if (!select || !other || !virtual) return originalSubmit.call(this, event);

      const isOther = select.value === '__other__';
      const otherLocation = isOther ? String(other.value || '').trim() : '';
      if (isOther && !otherLocation) {
        event.preventDefault();
        if (typeof toast === 'function') toast('Escribe el municipio o lugar para continuar.');
        other.focus();
        return false;
      }

      pendingLocationSettings = {
        beforeIds: new Set(db.tasks.map(task => String(task.id))),
        editingId: this.dataset.locationEditingId || '',
        municipality: isOther ? 'Otro' : select.value,
        otherLocation,
        isVirtual: !!virtual.checked
      };
      try {
        return originalSubmit.call(this, event);
      } finally {
        pendingLocationSettings = null;
      }
    };
    form.dataset.locationSubmitWrapped = '1';
  }

  const originalTaskCard = taskCard;
  taskCard = function(task) {
    let html = originalTaskCard(task);
    const place = task.otherLocation || task.municipality || '';
    const tags = [];
    if (place) tags.push('<span class="activity-place-meta">⌖ ' + escapeHtml(place) + '</span>');
    if (task.isVirtual) tags.push('<span class="activity-virtual-meta">▣ Virtual</span>');
    if (!tags.length) return html;
    return html.replace(/(<div class="meta">[\s\S]*?)(<\/div>)/, '$1' + tags.join('') + '$2');
  };

  const style = document.createElement('style');
  style.textContent = [
    '.activity-location-field select,.activity-location-field input{width:100%;box-sizing:border-box}',
    '.activity-modality-field{display:flex;flex-direction:column;justify-content:center;gap:5px}',
    '.activity-virtual-label{display:inline-flex;align-items:center;gap:9px;font-weight:650;cursor:pointer}',
    '.activity-virtual-label input{width:16px;height:16px;accent-color:var(--red)}',
    '.activity-field-help{font-size:10px;color:var(--muted);line-height:1.4}',
    '.activity-place-meta,.activity-virtual-meta{display:inline-flex;align-items:center;gap:3px}',
    '.activity-virtual-meta{color:#86b9e8;font-weight:700}'
  ].join('\n');
  document.head.appendChild(style);
})();