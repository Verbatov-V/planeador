(() => {
'use strict';
if(window.__dashboardRedesignInstalled)return;
if(typeof db==='undefined'||!db||!Array.isArray(db.tasks)||typeof renderDashboard!=='function')return;
window.__dashboardRedesignInstalled=true;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
function parse(v){if(!v||!/^\d{4}-\d{2}-\d{2}$/.test(String(v)))return null;const [y,m,d]=String(v).split('-').map(Number);return new Date(y,m-1,d,12);}
function add(d,n){const x=new Date(d);x.setDate(x.getDate()+n);return x;}
function rank(t){return ({high:0,medium:1,low:2}[t.priority]??3);}
function isBlocked(t){return Array.isArray(t.dependsOn)&&t.dependsOn.some(id=>{const p=db.tasks.find(x=>String(x.id)===String(id));return p&&p.status!=='done';});}
function status(t){return (typeof ST!=='undefined'&&ST[t.status])||t.status||'Sin estado';}
function when(t,today){if(!t.due)return 'Sin fecha';const d=parse(t.due);if(!d)return 'Fecha por revisar';if(t.due<today)return 'Vencida · '+d.toLocaleDateString('es-CO',{day:'numeric',month:'short'});if(t.due===today)return 'Hoy'+(t.eventTime?' · '+t.eventTime:'');return d.toLocaleDateString('es-CO',{weekday:'short',day:'numeric',month:'short'})+(t.eventTime?' · '+t.eventTime:'');}
function priorityCard(t,today){
 const blocked=isBlocked(t),subs=Array.isArray(t.subtasks)?t.subtasks:[],done=subs.filter(x=>x.done).length,tags=[];
 if(subs.length)tags.push('<span class="dash-tag">☷ '+done+'/'+subs.length+'</span>');
 if(t.recurrenceFrequency)tags.push('<span class="dash-tag">↻ Recurrente</span>');
 if(t.reminderLeadMinutes||t.reminderAt)tags.push('<span class="dash-tag">◷ Aviso</span>');
 if(blocked)tags.push('<span class="dash-tag dash-tag-blocked">Bloqueada</span>');
 return '<article class="dash-priority-item"><div class="dash-priority-marker '+(blocked?'blocked':esc(t.priority||'medium'))+'"></div><div class="dash-priority-content"><div class="dash-priority-title-row"><strong>'+esc(t.title||'Actividad sin título')+'</strong><span class="dash-status status-'+esc(t.status)+'">'+esc(status(t))+'</span></div><div class="dash-priority-meta"><span>'+esc(t.area||'Sin área')+'</span>'+(t.otherLocation||t.municipality?'<span>· ⌖ '+esc(t.otherLocation||t.municipality)+'</span>':'')+(t.isVirtual?'<span>· Virtual</span>':'')+'<span>·</span><span class="'+(t.due&&t.due<today?'overdue':'')+'">'+esc(when(t,today))+'</span>'+(t.owner?'<span>· '+esc(t.owner)+'</span>':'')+'</div>'+(tags.length?'<div class="dash-tags">'+tags.join('')+'</div>':'')+'</div><button type="button" class="dash-edit-btn" data-dash-edit="'+esc(t.id)+'">Editar</button></article>';
}
function shift(v,f,anchor){const d=parse(v);if(!d)return '';const [y,m,day]=v.split('-').map(Number);if(f==='daily')d.setDate(d.getDate()+1);else if(f==='weekly')d.setDate(d.getDate()+7);else if(f==='monthly'){d.setDate(1);d.setMonth(d.getMonth()+1);d.setDate(Math.min(Number(anchor)||day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));}else if(f==='yearly'){const ty=y+1;d.setFullYear(ty,m-1,Math.min(Number(anchor)||day,new Date(ty,m,0).getDate()));}else return '';return key(d);}
const series=t=>String(t.recurrenceSeriesId||t.id);
function agendaItems(today,end){
 const start=key(today),last=key(end),items=db.tasks.filter(t=>t.status!=='done'&&t.due&&t.due>=start&&t.due<=last).map(t=>({...t,_sourceId:t.id,_projected:false}));
 const latest=new Map();
 db.tasks.forEach(t=>{if(!t.due||!t.recurrenceFrequency)return;const k=series(t),p=latest.get(k);if(!p||String(t.due)>String(p.due))latest.set(k,t);});
 latest.forEach((base,k)=>{let next=String(base.due),anchor=base.recurrenceAnchorDay||Number(next.slice(-2));for(let i=0;i<520;i++){next=shift(next,base.recurrenceFrequency,anchor);if(!next||next>last)break;if(next<start)continue;if(db.tasks.some(t=>series(t)===k&&String(t.due)===next))continue;items.push({...base,due:next,status:'pending',_sourceId:base.id,_projected:true});}});
 const unique=new Map();items.forEach(t=>{const k=String(t._sourceId)+'|'+String(t.due);if(!unique.has(k))unique.set(k,t);});
 return [...unique.values()].sort((a,b)=>String(a.due).localeCompare(String(b.due))||String(a.eventTime||'').localeCompare(String(b.eventTime||''))||String(a.title||'').localeCompare(String(b.title||''),'es'));
}
function renderMetrics(host,today,todayKey,end){
 const active=db.tasks.filter(t=>t.status!=='done');
 const upcomingItems=agendaItems(today,end);
 const items=[
  ['Vencidas',active.filter(t=>t.due&&t.due<todayKey).length,'Requieren atención','!','red'],
  ['Para hoy',upcomingItems.filter(t=>t.due===todayKey).length,'Con fecha de hoy','◷','amber'],
  ['Próximos 7 días',upcomingItems.length,'Incluye hoy','▦','blue'],
  ['Bloqueadas',active.filter(isBlocked).length,'Dependencias pendientes','↗','violet']
 ];
 host.innerHTML=items.map(x=>'<div class="dash-metric"><div class="dash-metric-top"><span>'+x[0]+'</span><i class="'+x[4]+'">'+x[3]+'</i></div><strong>'+x[1]+'</strong><small>'+x[2]+'</small></div>').join('');
}
function renderPriorities(host,today){
 const active=db.tasks.filter(t=>t.status!=='done');
 active.sort((a,b)=>{const ab=isBlocked(a),bb=isBlocked(b);if(ab!==bb)return ab?-1:1;const ao=a.due&&a.due<today,bo=b.due&&b.due<today;if(ao!==bo)return ao?-1:1;if(a.due&&b.due&&a.due!==b.due)return a.due.localeCompare(b.due);if(a.due&&!b.due)return -1;if(!a.due&&b.due)return 1;return rank(a)-rank(b);});
 host.innerHTML=active.length?active.slice(0,5).map(t=>priorityCard(t,today)).join('')+(active.length>5?'<div class="dash-more">+'+(active.length-5)+' actividades más <button type="button" data-dash-view="activities">Ver todas</button></div>':''):'<div class="dash-empty">No tienes actividades pendientes. ¡Buen trabajo!</div>';
}
function renderAgenda(host,today,end){
 const items=agendaItems(today,end);if(!items.length){host.innerHTML='<div class="dash-empty">No hay actividades ni compromisos programados para los próximos siete días.</div>';return;}
 const groups=new Map();items.forEach(t=>{if(!groups.has(t.due))groups.set(t.due,[]);groups.get(t.due).push(t);});
 let html='';groups.forEach((list,k)=>{const d=parse(k),label=k===key(today)?'Hoy':d.toLocaleDateString('es-CO',{weekday:'long'});html+='<div class="dash-agenda-day"><div class="dash-agenda-date"><strong>'+d.toLocaleDateString('es-CO',{day:'2-digit'})+'</strong><small>'+d.toLocaleDateString('es-CO',{month:'short'})+'</small></div><div class="dash-agenda-events"><div class="dash-agenda-dayname">'+esc(label)+'</div>'+list.slice(0,4).map(t=>'<button type="button" class="dash-agenda-event" data-dash-edit="'+esc(t._sourceId)+'"><span class="dash-agenda-time">'+esc(t.eventTime||'Todo el día')+'</span><span class="dash-agenda-name">'+(t._projected?'↻ ':'')+esc(t.title||'Actividad sin título')+'</span>'+(t.otherLocation||t.municipality?'<span class="dash-agenda-place">⌖ '+esc(t.otherLocation||t.municipality)+'</span>':'')+(t.isVirtual?'<span class="dash-agenda-virtual">Virtual</span>':'')+(t.recurrenceFrequency?'<span class="dash-agenda-repeat">↻</span>':'')+'</button>').join('')+(list.length>4?'<small class="dash-agenda-overflow">+'+(list.length-4)+' más</small>':'')+'</div></div>';});
 host.innerHTML=html;
}
function layout(){
 const dashboard=document.getElementById('view-dashboard');if(!dashboard)return false;
 const metrics=dashboard.querySelector('.cards'),columns=dashboard.querySelector('.grid2'),old=document.getElementById('focusTasks');
 if(!metrics||!columns)return false;
 metrics.id='dashboardMetrics';metrics.classList.add('dash-metrics');
 columns.id='dashboardColumns';columns.classList.add('dash-columns');
 columns.innerHTML='<section class="panel dash-panel"><div class="panel-head"><div><h2>Prioridades inmediatas</h2><p>Hasta cinco actividades que requieren atención</p></div><button type="button" class="btn sm" data-dash-view="activities">Ver actividades →</button></div><div class="dash-priority-list" id="dashboardPriorityList"></div></section><section class="panel dash-panel"><div class="panel-head"><div><h2>Agenda próxima</h2><p>Compromisos y vencimientos de los próximos siete días</p></div><button type="button" class="btn sm" data-dash-view="calendar">Calendario →</button></div><div class="dash-agenda-list" id="dashboardAgendaList"></div></section>';
 const legacy=old&&old.closest('.section-panel');if(legacy)legacy.hidden=true;return true;
}
function render(){
 if(!layout())return;
 const today=new Date(),todayKey=key(today),end=new Date(today.getFullYear(),today.getMonth(),today.getDate(),12);end.setDate(end.getDate()+6);
 renderMetrics(document.getElementById('dashboardMetrics'),today,todayKey,end);
 renderPriorities(document.getElementById('dashboardPriorityList'),todayKey);
 renderAgenda(document.getElementById('dashboardAgendaList'),today,end);
}
const css=[
'#dashboardMetrics.dash-metrics{grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:16px}',
'.dash-metric{min-width:0;padding:13px 15px;background:var(--surface);border:1px solid var(--line);border-radius:12px;box-shadow:var(--shadow)}',
'.dash-metric-top{display:flex;justify-content:space-between;align-items:center;gap:8px;color:var(--muted);font-size:11px;font-weight:700}',
'.dash-metric-top i{width:26px;height:26px;border-radius:8px;display:grid;place-items:center;font-style:normal;font-weight:800;background:var(--bg)}',
'.dash-metric-top i.red{color:#c15b55}.dash-metric-top i.amber{color:#b78027}.dash-metric-top i.blue{color:#4777c7}.dash-metric-top i.violet{color:#8067b6}',
'.dash-metric strong{display:block;margin-top:4px;font-size:26px;line-height:1.15;letter-spacing:-.7px;color:var(--ink)}.dash-metric small{display:block;margin-top:3px;font-size:10px;color:var(--muted)}',
'#dashboardColumns.dash-columns{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(320px,.85fr);gap:14px;align-items:start;margin-bottom:18px}',
'.dash-panel{min-width:0;min-height:100%}.dash-panel .panel-head{padding:14px 16px}.dash-priority-list,.dash-agenda-list{padding:2px 15px 8px}',
'.dash-priority-item{display:grid;grid-template-columns:4px minmax(0,1fr) auto;gap:10px;align-items:center;padding:12px 1px;border-bottom:1px solid var(--line);min-width:0}.dash-priority-item:last-child{border-bottom:0}',
'.dash-priority-marker{width:4px;height:34px;border-radius:5px;background:#8b98a9}.dash-priority-marker.high{background:#bf5a55}.dash-priority-marker.medium{background:#b78027}.dash-priority-marker.low{background:#6e91b9}.dash-priority-marker.blocked{background:#c56b48}',
'.dash-priority-content{min-width:0}.dash-priority-title-row{display:flex;align-items:center;gap:7px;min-width:0;flex-wrap:wrap}.dash-priority-title-row strong{font-size:11px;line-height:1.35;overflow-wrap:anywhere}',
'.dash-status{font-size:9px;padding:3px 7px;border-radius:20px;background:var(--bg);color:var(--muted);white-space:nowrap}.dash-status.status-pending{color:#b78027;background:#b7802719}.dash-status.status-progress{color:#4777c7;background:#4777c719}.dash-status.status-done{color:#268568;background:#26856819}',
'.dash-priority-meta{display:flex;gap:5px;flex-wrap:wrap;margin-top:4px;color:var(--muted);font-size:9px}.dash-tags{display:flex;gap:5px;flex-wrap:wrap;margin-top:5px}.dash-tag{font-size:8px;padding:2px 6px;border-radius:20px;background:var(--bg);color:var(--muted)}.dash-tag-blocked{background:#c56b481b;color:#c56b48}',
'.dash-edit-btn{border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:7px;padding:6px 8px;font-size:9px;font-weight:700;white-space:nowrap}.dash-more{display:flex;justify-content:space-between;align-items:center;padding:10px 2px 3px;border-top:1px solid var(--line);font-size:10px;color:var(--muted)}.dash-more button{border:0;background:none;color:var(--red);font:inherit;font-weight:750;cursor:pointer}',
'.dash-agenda-day{display:grid;grid-template-columns:42px minmax(0,1fr);gap:10px;padding:11px 0;border-bottom:1px solid var(--line)}.dash-agenda-day:last-child{border-bottom:0}.dash-agenda-date{width:38px;height:42px;border-radius:8px;background:var(--bg);display:flex;flex-direction:column;align-items:center;justify-content:center}.dash-agenda-date strong{font-size:15px;line-height:1.1;color:var(--ink)}.dash-agenda-date small{font-size:8px;color:var(--muted);text-transform:uppercase}',
'.dash-agenda-events{min-width:0}.dash-agenda-dayname{font-size:10px;font-weight:800;color:var(--muted);text-transform:capitalize;margin:0 0 4px}.dash-agenda-event{width:100%;display:flex;align-items:center;gap:8px;text-align:left;padding:5px 0;border:0;border-radius:5px;background:transparent;color:var(--ink);cursor:pointer;min-width:0}.dash-agenda-time{flex:none;width:58px;font-size:9px;color:var(--muted)}.dash-agenda-name{font-size:10px;font-weight:650;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}.dash-agenda-repeat{font-size:9px;color:var(--red);flex:none}.dash-agenda-place,.dash-agenda-virtual{font-size:8px;color:var(--muted);flex:none}.dash-agenda-overflow{display:block;padding-top:3px;color:var(--muted);font-size:9px}',
'.dash-empty{padding:22px 10px;text-align:center;color:var(--muted);font-size:11px}#view-dashboard>.section-panel[hidden]{display:none!important}',
'@media(max-width:980px){#dashboardColumns.dash-columns{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}',
'@media(max-width:760px){#dashboardMetrics.dash-metrics{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.dash-metric{padding:11px 12px}.dash-metric strong{font-size:23px}#dashboardColumns.dash-columns{grid-template-columns:minmax(0,1fr);gap:12px}.dash-panel .panel-head{padding:12px}.dash-priority-list,.dash-agenda-list{padding:0 11px 7px}.dash-priority-item{gap:8px;padding:11px 0}.dash-priority-title-row strong{font-size:11px}.dash-edit-btn{padding:6px 7px}}'
].join('');
const style=document.createElement('style');style.textContent=css;document.head.appendChild(style);
renderDashboard=function(...args){
 const activityCount=document.getElementById('nActivities');
 const projectCount=document.getElementById('nProjects');
 const commitmentCount=document.getElementById('nCommitments');
 if(activityCount)activityCount.textContent=db.tasks.length;
 if(projectCount)projectCount.textContent=db.projects.length;
 if(commitmentCount)commitmentCount.textContent=db.tasks.filter(t=>['commitment','meeting','deliverable'].includes(t.type)).length;
 render();
};
document.addEventListener('click',event=>{const edit=event.target.closest('[data-dash-edit]');if(edit){if(typeof editTask==='function')editTask(edit.dataset.dashEdit);return;}const view=event.target.closest('[data-dash-view]');if(view&&typeof show==='function')show(view.dataset.dashView);});
render();
})();