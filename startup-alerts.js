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
  (items.length?'<div class="lha-list">'+items.map(x=>'<article class="lha-item"><div class="lha-item-copy"><strong>'+escapeHtml(title(x.t))+'</strong><small>'+(x.date?escapeHtml(fmt(x.date)):'Sin fecha')+' · '+escapeHtml(one(x.t,['area','project','proyecto'])||'Sin área')+'</small><span>'+x.reasons.map(r=>'<i class="'+(r==='Prioridad alta'?'high':'soon')+'">'+r+'</i>').join('')+'</span></div></article>').join('')+'</div>':'<div class="lha-empty">No tienes compromisos en las próximas 24 horas ni actividades de prioridad alta pendientes.</div>');
}
function escapeHtml(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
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