(() => {
'use strict';
if (window.__liveHomeAlerts) return;
window.__liveHomeAlerts = true;
const one = (obj, keys) => { for (const k of keys) if (obj && obj[k] != null && obj[k] !== '') return obj[k]; return null; };
const tasks = () => {
  // La aplicación declara "db" como binding global léxico; no siempre vive en window.db.
  let root = null;
  try { if (typeof db !== 'undefined') root = db; } catch (_) {}
  if (!root) root = window.db || window.state || {};
  const collections = ['tasks','activities','commitments','events','appointments'];
  const all = [];
  for (const key of collections) {
    const value = root && root[key];
    if (Array.isArray(value)) all.push(...value);
  }
  const seen = new Set();
  return all.filter(item => {
    if (!item || typeof item !== 'object') return false;
    const key = item.id != null ? String(item.id) : item;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};
const done = t => ['done','completed','complete','completada','completado'].includes(String(one(t,['status','state'])||'').toLowerCase());
const due = t => one(t,['due','dueDate','due_date','deadline','deliveryDate','delivery_date','fechaLimite','fecha_limite','fechaEntrega','fecha_entrega','date','startDate','start_date','scheduledAt','datetime','dateTime','fecha','fechaHora','fecha_hora']);
const clock = t => one(t,['time','hour','startTime','start_time','deliveryTime','delivery_time','hora','horaEntrega','hora_entrega','horaInicio','hora_inicio']);
const kind = t => String(one(t,['type','kind','category'])||'').toLowerCase();
const priority = t => String(one(t,['priority','prioridad'])||'').toLowerCase();
const title = t => one(t,['title','name','titulo']) || 'Actividad sin título';
function parseDate(t) {
  const raw = due(t); if (!raw) return null;
  const s = String(raw);
  let d;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y,m,day] = s.split('-').map(Number);
    const [h,min] = String(clock(t)||'23:59').split(':').map(Number);
    d = new Date(y,m-1,day,h||0,min||0);
  } else if (/^\d{1,2}\s*\/\s*\d{1,2}\s*\/\s*\d{4}$/.test(s)) {
    const [day,month,year] = s.split('/').map(v=>Number(v.trim()));
    const [h,min] = String(clock(t)||'23:59').replace(/\s*(a\.?\s*m\.?|p\.?\s*m\.?)$/i,'').split(':').map(Number);
    d = new Date(year,month-1,day,h||0,min||0);
  } else d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}
function fmt(d) { return d.toLocaleString('es-CO',{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}); }
function collect() {
  const now = new Date(), limit = new Date(now.getTime()+86400000);
  return tasks().filter(t=>!done(t)).map(t=>{
    const date=parseDate(t);
    const reasons=[];
    if(date && date>=now && date<=limit) reasons.push('Próximas 24 horas');
    if(/high|alta|urgent|urgente/.test(priority(t))) reasons.push('Prioridad alta');
    return {t,date,reasons};
  }).filter(x=>x.reasons.length).sort((a,b)=>(a.date?.getTime()??Infinity)-(b.date?.getTime()??Infinity));
}
function homeNode() {
  const candidates=['#dashboard','#view-dashboard','#dashboardView','[data-panel="dashboard"]','.dashboard-view','.dashboard-content'];
  for(const s of candidates){const n=document.querySelector(s);if(n)return n;}
  const btn=[...document.querySelectorAll('[data-view],button')].find(n=>/dashboard|inicio|home/i.test(n.textContent||''));
  if(btn) {
    const view=btn.getAttribute('data-view');
    if(view){const n=document.querySelector('#'+CSS.escape(view)+', [data-view-panel="'+view+'"]');if(n)return n;}
  }
  return document.querySelector('main .view.active, main .view:not([hidden]), main') || document.querySelector('main');
}
function ensurePanel() {
  let panel=document.getElementById('liveHomeAlerts');
  const host=homeNode();
  if(!host)return null;
  if(!panel){
    panel=document.createElement('section');panel.id='liveHomeAlerts';panel.className='live-home-alerts';
    host.prepend(panel);
  } else if(!host.contains(panel)) host.prepend(panel);
  return panel;
}
function render() {
  const panel=ensurePanel(); if(!panel)return;
  const items=collect();
  const imminent=items.filter(x=>x.reasons.includes('Próximas 24 horas')).length;
  const high=items.filter(x=>x.reasons.includes('Prioridad alta')).length;
  panel.innerHTML='<div class="lha-head"><div><span class="lha-kicker">SEGUIMIENTO EN TIEMPO REAL</span><h3>Alertas y próximos compromisos</h3><p>Se actualiza automáticamente con tus actividades.</p></div><span class="lha-live"><i></i> Actualizado</span></div>'+
  '<div class="lha-stats"><div><b>'+imminent+'</b><span>Próximas 24 h</span></div><div><b>'+high+'</b><span>Prioridad alta</span></div></div>'+
  (items.length?'<div class="lha-list">'+items.map(x=>{
    const allTasks=tasks();
    const isBlocked=Array.isArray(x.t.dependsOn)&&x.t.dependsOn.some(id=>{
      const dep=allTasks.find(item=>String(item.id)===String(id));
      return dep&&!done(dep);
    });
    const taskId=escapeHtml(x.t.id);
    return '<article class="lha-item"><div class="lha-item-copy"><strong>'+escapeHtml(title(x.t))+'</strong><small>'+(x.date?escapeHtml(fmt(x.date)):'Sin fecha')+' · '+escapeHtml(one(x.t,['area','project','proyecto'])||'Sin área')+(x.t.otherLocation||x.t.municipality?' · ⌖ '+escapeHtml(x.t.otherLocation||x.t.municipality):'')+(x.t.isVirtual?' · Virtual':'')+'</small><span>'+x.reasons.map(r=>'<i class="'+(r==='Prioridad alta'?'high':'soon')+'">'+escapeHtml(r)+'</i>').join('')+'</span></div><button type="button" class="lha-complete" data-lha-complete="'+taskId+'" onclick="return window.completeAlertTask(this)" '+(isBlocked?'disabled title="Primero completa las actividades de las que depende"':'title="Marcar como completada"')+'><span aria-hidden="true">✓</span><span>Completar</span></button></article>';
  }).join('')+'</div>':'<div class="lha-empty">No tienes compromisos en las próximas 24 horas ni actividades de prioridad alta pendientes.</div>');
}
const actionStyle=document.createElement('style');
actionStyle.textContent=`
.lha-item{display:flex;align-items:center;justify-content:space-between;gap:12px}
.lha-item-copy{flex:1;min-width:0}
.lha-complete{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid #3b826c;border-radius:8px;padding:8px 10px;background:#183d37;color:#a9e8d1;font:inherit;font-size:10px;font-weight:750;cursor:pointer;white-space:nowrap;transition:background .15s,border-color .15s}
.lha-complete:hover:not(:disabled){background:#205044;border-color:#5ec69a}
.lha-complete:disabled{opacity:.45;cursor:not-allowed}
@media(max-width:600px){.lha-item{align-items:flex-start;flex-wrap:wrap}.lha-complete{margin-left:auto;padding:7px 9px}}
`;
document.head.appendChild(actionStyle);
function escapeHtml(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
window.completeAlertTask = function(button) {
  if (!button || button.disabled) return false;
  const id = String(button.dataset.lhaComplete || '');
  let root = null;
  try { if (typeof db !== 'undefined') root = db; } catch (_) {}
  if (!root || !Array.isArray(root.tasks)) {
    if (typeof toast === 'function') toast('No fue posible acceder a las actividades.');
    return false;
  }
  const task = root.tasks.find(item => String(item.id) === id);
  if (!task) {
    if (typeof toast === 'function') toast('No se encontró la actividad. Actualiza las alertas.');
    schedule();
    return false;
  }
  if (done(task)) { schedule(); return false; }

  const blockers = Array.isArray(task.dependsOn) ? task.dependsOn
    .map(depId => root.tasks.find(item => String(item.id) === String(depId)))
    .filter(item => item && !done(item)) : [];
  if (blockers.length) {
    if (typeof toast === 'function') toast('No puedes completar esta actividad: primero resuelve sus dependencias.');
    schedule();
    return false;
  }

  const previous = String(task.status || 'pending');
  button.disabled = true;
  const buttonLabel = button.querySelectorAll('span')[1];
  if (buttonLabel) buttonLabel.textContent = 'Guardando…';
  task.status = 'done';
  if (typeof log === 'function') {
    const previousLabel = (typeof ST !== 'undefined' && ST[previous]) || previous;
    const nextLabel = (typeof ST !== 'undefined' && ST.done) || 'Completada';
    log(task, 'Estado: ' + previousLabel + ' → ' + nextLabel);
  }

  try {
    if (typeof persist !== 'function') throw new Error('No está disponible el guardado');
    persist();
    if (!done(task)) throw new Error('El estado fue revertido por una dependencia pendiente');
    if (typeof toast === 'function') toast('Actividad completada');
    schedule();
    return false;
  } catch (error) {
    task.status = previous;
    button.disabled = false;
    if (buttonLabel) buttonLabel.textContent = 'Completar';
    if (typeof toast === 'function') toast('No se pudo completar: ' + (error && error.message ? error.message : 'error de guardado'));
    schedule();
    return false;
  }
};

let queued=false;
function schedule(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;render();});}
const observer=new MutationObserver(schedule);
observer.observe(document.body,{childList:true,subtree:true});
document.addEventListener('click',()=>setTimeout(schedule,80),true);
document.addEventListener('change',schedule,true);
document.addEventListener('input',schedule,true);
window.addEventListener('focus',schedule);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
setInterval(schedule,15000);
schedule();
})();