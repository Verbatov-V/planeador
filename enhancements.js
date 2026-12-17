(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const style = document.createElement('style');
  style.textContent = `
    .personal-brand{font-size:10px;color:#9fb4d3;letter-spacing:.02em;margin-top:3px}
    #fTemplate{width:100%;background:#172840;color:#e7effb;border:1px solid #405a7d;border-radius:9px;padding:10px}
    .quick-help{display:block;color:#91a3bc;font-size:10px;line-height:1.4;margin-top:5px}
    #fOwnerMode,#fOwnerOther,#fTime{width:100%;background:#0e192a;color:#e5edf8;border:1px solid #354965;border-radius:9px;padding:10px 11px;min-width:0;color-scheme:dark}
    #fOwnerOther{margin-top:7px;display:none}
    @media(max-width:760px){#fTemplate,#fOwnerMode,#fOwnerOther,#fTime{font-size:16px}.quick-help{font-size:11px}}
  `;
  document.head.appendChild(style);
  document.title='Centro de Gestión Personal | Andrés Ospina';
  document.querySelectorAll('.brand b').forEach(el=>el.textContent='CENTRO DE GESTIÓN');
  document.querySelectorAll('.brand small').forEach(el=>el.textContent='Andrés Ospina · Espacio personal');
  document.querySelectorAll('.brand .mark').forEach(el=>el.textContent='AO');

  const form=$('activityForm'),ownerInput=$('fOwner');
  if(!form||!ownerInput)return;
  ownerInput.type='hidden';
  const ownerField=ownerInput.closest('.field');
  ownerField.querySelector('label').textContent='Responsable';
  const ownerMode=document.createElement('select');
  ownerMode.id='fOwnerMode';
  ownerMode.innerHTML='<option value="self">Andrés Ospina (principal)</option><option value="other">Otra persona</option>';
  const otherInput=document.createElement('input');
  otherInput.id='fOwnerOther';otherInput.placeholder='Escribe el nombre de la persona responsable';otherInput.autocomplete='off';
  ownerField.insertBefore(ownerMode,ownerInput);ownerField.insertBefore(otherInput,ownerInput);
  ownerMode.addEventListener('change',()=>{
    const other=ownerMode.value==='other';otherInput.style.display=other?'block':'none';
    if(!other){ownerInput.value='Andrés Ospina';otherInput.value=''}else otherInput.focus();
  });
  otherInput.addEventListener('input',()=>ownerInput.value=otherInput.value.trim());

  const titleField=$('fTitle').closest('.field'),templateField=document.createElement('div');
  templateField.className='field full';
  templateField.innerHTML=`<label for="fTemplate">Plantilla rápida</label><select id="fTemplate">
    <option value="">Crear desde cero…</option><option value="socializacion">Socialización comunitaria</option>
    <option value="reunion">Reunión institucional</option><option value="acta">Elaboración / seguimiento de acta</option>
    <option value="pqrs">Seguimiento de PQRS</option><option value="informe">Informe mensual o periódico</option>
    <option value="boletin">Boletín / pieza de comunicación</option><option value="redes">Contenido para redes sociales</option>
    <option value="convocatoria">Convocatoria / invitación</option><option value="capacitacion">Capacitación / jornada comunitaria</option>
    <option value="seguimiento">Seguimiento contractual</option><option value="campo">Actividad de campo</option>
    <option value="entregable">Entrega de documento o producto</option>
  </select><small class="quick-help">Completa tipo, área, prioridad y un título sugerido. Puedes editar todos los datos.</small>`;
  titleField.parentElement.insertBefore(templateField,titleField);

  const dueField=$('fDue').closest('.field'),timeField=document.createElement('div');
  timeField.className='field';timeField.id='enhancedTimeField';
  timeField.innerHTML='<label id="fTimeLabel" for="fTime">Hora (opcional)</label><input id="fTime" type="time"><small class="quick-help">Para reuniones, compromisos y entregables con hora definida.</small>';
  dueField.insertAdjacentElement('afterend',timeField);

  const templates={
    socializacion:['Socialización de actividades del proyecto','meeting','Gestión social','high'],
    reunion:['Reunión de coordinación institucional','meeting','Relaciones institucionales','medium'],
    acta:['Elaboración y seguimiento de acta','deliverable','Gestión documental e informes','medium'],
    pqrs:['Seguimiento y respuesta a PQRS','commitment','Gestión social','high'],
    informe:['Elaboración de informe periódico','deliverable','Gestión documental e informes','high'],
    boletin:['Elaboración de boletín informativo','deliverable','Comunicaciones','medium'],
    redes:['Producción y publicación de contenido para redes','task','Comunicaciones','medium'],
    convocatoria:['Preparación y envío de convocatoria','deliverable','Gestión social','medium'],
    capacitacion:['Organización de capacitación o jornada comunitaria','meeting','Gestión social','medium'],
    seguimiento:['Seguimiento a compromisos contractuales','commitment','Seguimiento contractual','high'],
    campo:['Jornada / visita de campo','meeting','Gestión social','medium'],
    entregable:['Preparación y entrega de producto','deliverable','Gestión documental e informes','high']
  };
  const updateTimeLabel=()=>{
    const type=$('fType').value;
    $('fTimeLabel').textContent=type==='meeting'?'Hora de la reunión (opcional)':type==='deliverable'?'Hora de entrega (opcional)':type==='commitment'?'Hora del compromiso (opcional)':'Hora (opcional)';
  };
  $('fType').addEventListener('change',updateTimeLabel);
  $('fTemplate').addEventListener('change',e=>{
    const t=templates[e.target.value];if(!t)return;
    $('fTitle').value=t[0];$('fType').value=t[1];$('fArea').value=t[2];$('fPriority').value=t[3];
    updateTimeLabel();$('fTitle').focus();
  });

  const originalOpenTask=window.openTask;
  window.openTask=function(task=null,type=null){
    originalOpenTask(task,type);
    const owner=task?.owner||'Andrés Ospina',other=owner!=='Andrés Ospina';
    ownerMode.value=other?'other':'self';otherInput.value=other?owner:'';
    otherInput.style.display=other?'block':'none';ownerInput.value=owner;
    $('fTime').value=task?.time||'';$('fTemplate').value='';updateTimeLabel();
  };

  form.onsubmit=e=>{
    e.preventDefault();
    const owner=ownerMode.value==='other'?otherInput.value.trim():'Andrés Ospina';
    if(!owner){otherInput.focus();if(typeof toast==='function')toast('Escribe el nombre de la otra persona responsable');return}
    const t={
      title:$('fTitle').value.trim(),type:$('fType').value,status:$('fState').value,
      priority:$('fPriority').value,area:$('fArea').value.trim(),projectId:$('fProject').value,
      owner,start:$('fStart').value,due:$('fDue').value,time:$('fTime').value,
      desc:$('fDesc').value.trim(),next:$('fNext').value.trim(),notes:$('fNotes').value.trim()
    };
    if(editing){
      const old=db.tasks.find(x=>x.id===editing),before=old.status;Object.assign(old,t);
      if(before!==t.status)log(old,`Estado: ${ST[before]} → ${ST[t.status]}`);else log(old,'Actividad actualizada');
    }else{t.id=id();t.created=Date.now();db.tasks.push(t);log(t,'Actividad creada')}
    closeTask();persist();toast('Registro guardado');
  };

  const originalTaskCard=window.taskCard;
  window.taskCard=function(t){
    let html=originalTaskCard(t);
    if(t.time)html=html.replace(`${fmt(t.due)} ·`,`${fmt(t.due)} · ${esc(t.time)} ·`);
    return html;
  };
  const decorate=()=>{
    document.querySelectorAll('.event,.week-task').forEach(el=>{
      const m=(el.getAttribute('onclick')||'').match(/editTask\('([^']+)'\)/);if(!m)return;
      const task=db.tasks.find(t=>t.id===m[1]);
      if(task?.time&&!el.dataset.timeAdded){el.textContent+=` · ${task.time}`;el.dataset.timeAdded='1'}
    });
  };
  ['renderCalendar','renderWeek'].forEach(name=>{
    const original=window[name];
    if(typeof original==='function')window[name]=function(...args){const result=original.apply(this,args);decorate();return result};
  });
  new MutationObserver(decorate).observe(document.body,{subtree:true,childList:true});
  updateTimeLabel();
})();