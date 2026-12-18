
const KEY='centroGestionPersonal_v2', ST={radar:'En el radar',pending:'Pendiente',progress:'En desarrollo',done:'Completada'},COL={radar:'#7964b4',pending:'#b78027',progress:'#4777c7',done:'#268568'},PR={high:'Alta',medium:'Media',low:'Baja'};
let db=loadDB(),editing=null,editingProject=null,view='dashboard',calDate=new Date(),weekOffset=0;
const SUPABASE_URL='https://edpnftqmrzeskzctracy.supabase.co';
const SUPABASE_KEY='sb_publishable_mDYikiaN6WntQIwbITojYw_uiJ4PcV2';
const sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
let currentUser=null,authMode='login',saveQueue=Promise.resolve(),remoteReady=false;
function loadDB(){try{let x=JSON.parse(localStorage.getItem(KEY)||'{}');return {tasks:Array.isArray(x.tasks)?x.tasks:[],projects:Array.isArray(x.projects)?x.projects:[],history:Array.isArray(x.history)?x.history:[],templates:Array.isArray(x.templates)?x.templates:[],savedFilters:Array.isArray(x.savedFilters)?x.savedFilters:[]}}catch(e){return {tasks:[],projects:[],history:[],templates:[],savedFilters:[]}}}
function persist(){
  if(window.AppCore) window.AppCore.run('beforePersist');
  let snapshotText=null;
  try{
    snapshotText=JSON.stringify(db);
    localStorage.setItem(KEY,snapshotText);
  }catch(error){
    console.error('No fue posible guardar localmente',error);
    try{toast('No fue posible guardar una copia local. Revisa el espacio disponible.')}catch(_){}
  }

  // Los errores visuales no deben interrumpir el guardado ni la sincronización.
  try{renderAll();}catch(error){
    console.error('Error de renderizado después del guardado',error);
    try{toast('Los datos se guardaron, pero una vista no pudo actualizarse.')}catch(_){}
  }

  if(currentUser&&remoteReady){
    let snapshot;
    try{snapshot=JSON.parse(snapshotText||JSON.stringify(db));}
    catch(error){
      console.error('No fue posible preparar los datos para Supabase',error);
      try{toast('No fue posible preparar la sincronización.')}catch(_){}
      return;
    }
    saveQueue=saveQueue.then(async()=>{
      const {error}=await sb.from('user_workspace').upsert(
        {user_id:currentUser.id,data:snapshot,updated_at:new Date().toISOString()},
        {onConflict:'user_id'}
      );
      if(error)throw error;
      setSyncLabel('Sincronizado');
    }).catch(error=>{
      console.error('Error de sincronización',error);
      try{toast('No se pudo sincronizar. Revisa tu conexión.')}catch(_){}
      setSyncLabel('Error de conexión');
    });
    setSyncLabel('Guardando…');
  }
  if(window.AppCore) window.AppCore.run('afterPersist');
}
function setSyncLabel(s){const el=document.getElementById('accountEmail');if(el)el.textContent=(currentUser?.email||'')+' · '+s}
function showAuthError(s){document.getElementById('authError').textContent=s||''}
function setAuthMode(mode){authMode=mode;document.getElementById('authTitle').textContent=mode==='login'?'Inicia sesión':'Crea tu cuenta';document.getElementById('authDescription').textContent=mode==='login'?'Accede a tus actividades y sincroniza tus datos entre dispositivos.':'Crea tu acceso personal. Usa el mismo correo y contraseña en tus dispositivos.';document.getElementById('authSubmit').textContent=mode==='login'?'Iniciar sesión':'Crear cuenta';document.getElementById('authToggle').textContent=mode==='login'?'¿No tienes cuenta? Crear una':'Ya tienes cuenta? Iniciar sesión';document.getElementById('authPassword').autocomplete=mode==='login'?'current-password':'new-password';showAuthError('')}
async function enterWorkspace(user){currentUser=user;document.getElementById('authScreen').style.display='none';document.getElementById('accountChip').hidden=false;setSyncLabel('Conectando…');try{const {data,error}=await sb.from('user_workspace').select('data').eq('user_id',user.id).maybeSingle();if(error)throw error;if(data?.data&&Array.isArray(data.data.tasks)&&Array.isArray(data.data.projects)){db={tasks:data.data.tasks,projects:data.data.projects,history:Array.isArray(data.data.history)?data.data.history:[],templates:Array.isArray(data.data.templates)?data.data.templates:[],savedFilters:Array.isArray(data.data.savedFilters)?data.data.savedFilters:[]};try{localStorage.setItem(KEY,JSON.stringify(db))}catch(cacheError){console.warn('Los datos se cargaron desde Supabase, pero no se pudo actualizar la copia local.',cacheError)}}else{const local=loadDB();db=local;const {error:upErr}=await sb.from('user_workspace').upsert({user_id:user.id,data:db,updated_at:new Date().toISOString()},{onConflict:'user_id'});if(upErr)throw upErr}remoteReady=true;renderAll();setSyncLabel('Sincronizado')}catch(e){console.error(e);remoteReady=false;toast('No fue posible cargar la nube: '+(e.message||'verifica la tabla y las políticas RLS'));setSyncLabel('Error de conexión')}}
document.getElementById('authToggle').onclick=()=>setAuthMode(authMode==='login'?'signup':'login');
document.getElementById('authForm').onsubmit=async e=>{e.preventDefault();const email=document.getElementById('authEmail').value.trim(),password=document.getElementById('authPassword').value;const btn=document.getElementById('authSubmit');btn.disabled=true;btn.textContent='Procesando…';showAuthError('');try{if(authMode==='login'){const {data,error}=await sb.auth.signInWithPassword({email,password});if(error)throw error;if(data.user)await enterWorkspace(data.user)}else{const {data,error}=await sb.auth.signUp({email,password});if(error)throw error;if(data.session&&data.user)await enterWorkspace(data.user);else showAuthError('Cuenta creada. Revisa tu correo para confirmar la dirección y luego inicia sesión.')}}catch(err){showAuthError(err.message||'No fue posible autenticarte.')}finally{btn.disabled=false;btn.textContent=authMode==='login'?'Iniciar sesión':'Crear cuenta'}};
document.getElementById('signOut').onclick=async()=>{await sb.auth.signOut();currentUser=null;remoteReady=false;document.getElementById('accountChip').hidden=true;document.getElementById('authScreen').style.display='grid';setAuthMode('login')};
async function startApp(){const {data:{session},error}=await sb.auth.getSession();if(error){showAuthError(error.message);return}if(session?.user)await enterWorkspace(session.user);else{document.getElementById('authScreen').style.display='grid';document.getElementById('accountChip').hidden=true}}
sb.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'){currentUser=null;remoteReady=false;document.getElementById('authScreen').style.display='grid';document.getElementById('accountChip').hidden=true}else if(event==='SIGNED_IN'&&session?.user&&!currentUser){enterWorkspace(session.user)}});
function id(){return 'x'+Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function dt(s){return s?new Date(s+'T12:00:00'):null}function iso(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function fmt(s){return s?dt(s).toLocaleDateString('es-CO',{day:'2-digit',month:'short',year:'numeric'}):'Sin fecha'}
function diff(s){if(!s)return null;let a=new Date();a.setHours(0,0,0,0);let b=dt(s);b.setHours(0,0,0,0);return Math.round((b-a)/86400000)}
function toast(s){
  const element=document.getElementById('toast');
  if(!element){console.warn('Mensaje de la aplicación:',s);return;}
  element.textContent=String(s??'');
  element.classList.add('show');
  setTimeout(()=>element.classList.remove('show'),2100);
}
function log(t,msg){db.history.unshift({id:id(),taskId:t.id,title:t.title,msg,date:new Date().toISOString()});db.history=db.history.slice(0,100)}
function projectName(pid){return db.projects.find(p=>p.id===pid)?.name||''}
function taskCard(t){let d=diff(t.due),due=t.due?(d<0?`Vencida ${Math.abs(d)} día(s)`:d===0?'Vence hoy':d===1?'Vence mañana':`Vence en ${d} días`):'Sin fecha límite';const markup = `<article class="task"><div class="stripe" style="background:${COL[t.status]}"></div><div class="task-main"><div class="task-title">${esc(t.title)} <span class="pill s-${t.status}">${ST[t.status]}</span>${t.type==='commitment'||t.type==='meeting'?'<span class="pill" style="background:#edf1f6;color:#536177">Compromiso</span>':''}</div><div class="task-desc">${esc(t.desc||t.next||t.notes||'Sin descripción')}</div><div class="meta"><span>▣ ${esc(t.area||'Sin área')}</span>${t.projectId?`<span>▦ ${esc(projectName(t.projectId)||'Proyecto eliminado')}</span>`:''}<span>◷ ${fmt(t.due)} · <span class="${d!==null&&d<0&&t.status!=='done'?'overdue':''}">${due}</span></span><span class="p-${t.priority}">● ${PR[t.priority]}</span>${t.owner?`<span>♙ ${esc(t.owner)}</span>`:''}</div></div><div class="task-actions"><button class="iconbtn" title="Editar" onclick="editTask('${t.id}')">✎</button><button class="iconbtn" title="Avanzar estado" onclick="advanceTask('${t.id}')">↻</button></div></article>`;return window.AppCore?window.AppCore.decorateTaskCard(t,markup):markup}
function empty(msg){return `<div class="empty"><b>${esc(msg)}</b>No hay registros para mostrar.</div>`}
function sorted(a){return [...a].sort((x,y)=>(diff(x.due)??99999)-(diff(y.due)??99999)||({high:0,medium:1,low:2}[x.priority]-{high:0,medium:1,low:2}[y.priority]))}
function renderDashboard(){let count=s=>db.tasks.filter(t=>t.status===s).length;document.getElementById('mTotal').textContent=db.tasks.length;document.getElementById('mRadar').textContent=count('radar');document.getElementById('mPending').textContent=count('pending');document.getElementById('mProgress').textContent=count('progress');document.getElementById('mDone').textContent=count('done');document.getElementById('nActivities').textContent=db.tasks.length;document.getElementById('nProjects').textContent=db.projects.length;document.getElementById('nCommitments').textContent=db.tasks.filter(t=>['commitment','meeting','deliverable'].includes(t.type)).length;
let total=db.tasks.length||1;document.getElementById('statusBars').innerHTML=Object.keys(ST).map(s=>`<div class="bar-row"><span>${ST[s]}</span><div class="track"><div class="fill" style="width:${count(s)/total*100}%;background:${COL[s]}"></div></div><b>${count(s)}</b></div>`).join('');
let upcoming=sorted(db.tasks.filter(t=>t.due&&t.status!=='done')).slice(0,5);document.getElementById('upcoming').innerHTML=upcoming.length?upcoming.map(t=>{let d=dt(t.due);return `<div class="due-item"><div class="datebox"><b>${d.getDate()}</b><small>${d.toLocaleDateString('es-CO',{month:'short'})}</small></div><div class="due-info"><b>${esc(t.title)}</b><small class="${diff(t.due)<0?'overdue':''}">${fmt(t.due)} · ${ST[t.status]}</small></div></div>`}).join(''):empty('No tienes vencimientos registrados.');
let focus=sorted(db.tasks.filter(t=>t.status!=='done')).slice(0,6);document.getElementById('focusTasks').innerHTML=focus.length?focus.map(taskCard).join(''):empty('No tienes actividades activas.');}
function renderFilters(){let areas=[...new Set(db.tasks.map(t=>t.area).filter(Boolean))].sort();let sel=document.getElementById('fArea'),old=sel.value;sel.innerHTML='<option value="">Todas las áreas</option>'+areas.map(a=>`<option>${esc(a)}</option>`).join('');sel.value=areas.includes(old)?old:'';let p=document.getElementById('fProject'),v=p.value;p.innerHTML='<option value="">Sin proyecto asociado</option>'+db.projects.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join('');p.value=db.projects.some(x=>x.id===v)?v:''}
function renderActivities(){let q=document.getElementById('search').value.toLowerCase(),s=document.getElementById('fStatus').value,a=document.getElementById('fArea').value,p=document.getElementById('fPriority').value,sort=document.getElementById('fSort').value;let arr=db.tasks.filter(t=>(!q||[t.title,t.area,t.desc,t.next,t.notes,projectName(t.projectId)].join(' ').toLowerCase().includes(q))&&(!s||t.status===s)&&(!a||t.area===a)&&(!p||t.priority===p));if(sort==='new')arr.sort((x,y)=>y.created-x.created);else if(sort==='priority')arr.sort((x,y)=>({high:0,medium:1,low:2}[x.priority]-{high:0,medium:1,low:2}[y.priority]));else arr=sorted(arr);document.getElementById('activityList').innerHTML=arr.length?arr.map(taskCard).join(''):empty('No se encontraron actividades.')}
function renderCalendar(){let y=calDate.getFullYear(),m=calDate.getMonth(),first=new Date(y,m,1),start=new Date(y,m,1);start.setDate(1-((first.getDay()+6)%7));document.getElementById('monthName').textContent=calDate.toLocaleDateString('es-CO',{month:'long',year:'numeric'});let out=['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(x=>`<div class="dow">${x}</div>`).join('');let today=iso(new Date());for(let i=0;i<42;i++){let d=new Date(start);d.setDate(start.getDate()+i);let key=iso(d),items=db.tasks.filter(t=>t.due===key);out+=`<div class="day ${d.getMonth()!==m?'out':''} ${key===today?'today':''}"><div class="daynum">${d.getDate()}</div>${items.slice(0,3).map(t=>`<div class="event" title="${esc(t.title)}" style="background:${COL[t.status]}18;color:${COL[t.status]}" onclick="editTask('${t.id}')">${esc(t.title)}</div>`).join('')}${items.length>3?`<div class="muted" style="font-size:9px;margin-top:3px">+${items.length-3} más</div>`:''}</div>`}document.getElementById('calendar').innerHTML=out}
function renderWeek(){let now=new Date(),mon=new Date(now);mon.setDate(now.getDate()-((now.getDay()+6)%7)+weekOffset*7);mon.setHours(0,0,0,0);let days=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'],today=iso(now),out='';for(let i=0;i<7;i++){let d=new Date(mon);d.setDate(mon.getDate()+i);let key=iso(d),items=db.tasks.filter(t=>t.due===key);out+=`<div class="week-day ${key===today?'today':''}"><h3>${days[i]}</h3><small>${d.toLocaleDateString('es-CO',{day:'numeric',month:'short'})}</small>${items.map(t=>`<div class="week-task" style="border-color:${COL[t.status]}" onclick="editTask('${t.id}')"><b>${esc(t.title)}</b>${ST[t.status]}</div>`).join('')||'<div class="muted" style="font-size:9px;margin-top:12px">Sin actividades</div>'}</div>`}let end=new Date(mon);end.setDate(mon.getDate()+6);document.getElementById('weekLabel').textContent=`${mon.toLocaleDateString('es-CO',{day:'numeric',month:'short'})} – ${end.toLocaleDateString('es-CO',{day:'numeric',month:'short',year:'numeric'})}`;document.getElementById('weekGrid').innerHTML=out;let no=sorted(db.tasks.filter(t=>!t.due&&t.status!=='done'));document.getElementById('unscheduled').innerHTML=no.length?no.map(taskCard).join(''):empty('Todas las actividades activas tienen fecha asignada.')}
function renderProjects(){let g=document.getElementById('projectGrid');g.innerHTML=db.projects.length?db.projects.map(p=>{let a=db.tasks.filter(t=>t.projectId===p.id),done=a.filter(t=>t.status==='done').length,pct=a.length?Math.round(done/a.length*100):0;return `<div class="project-card"><h3>${esc(p.name)}</h3><p>${esc(p.desc||'Sin descripción')}</p><div class="project-stats"><span>${a.length} actividades</span><b>${pct}%</b></div><div class="project-progress"><div style="width:${pct}%"></div></div><div class="project-foot"><small class="muted">${p.end?'Objetivo: '+fmt(p.end):'Sin fecha objetivo'}</small><button class="btn sm" onclick="editProject('${p.id}')">Editar</button></div><button class="btn sm" style="margin-top:9px;width:100%" onclick="filterProject('${p.id}')">Ver actividades</button></div>`}).join(''):empty('Aún no has creado proyectos.')}
function renderCommitments(){let q=document.getElementById('commitSearch').value.toLowerCase(),s=document.getElementById('commitStatus').value;let a=sorted(db.tasks.filter(t=>['commitment','meeting','deliverable'].includes(t.type)&&( !q||[t.title,t.area,t.desc,t.owner].join(' ').toLowerCase().includes(q))&&(!s||t.status===s)));document.getElementById('commitList').innerHTML=a.length?a.map(taskCard).join(''):empty('No hay compromisos registrados.')}
function renderReports(){let active=db.tasks.filter(t=>t.status!=='done'),over=active.filter(t=>diff(t.due)!==null&&diff(t.due)<0).length,week=active.filter(t=>diff(t.due)!==null&&diff(t.due)>=0&&diff(t.due)<=7).length,done=db.tasks.filter(t=>t.status==='done').length;document.getElementById('rOverdue').textContent=over;document.getElementById('rWeek').textContent=week;document.getElementById('rRate').textContent=(db.tasks.length?Math.round(done/db.tasks.length*100):0)+'%';let areas=[...new Set(db.tasks.map(t=>t.area||'Sin área'))].sort();document.getElementById('areaReport').innerHTML=areas.length?areas.map(a=>{let t=db.tasks.filter(x=>(x.area||'Sin área')===a);return `<div class="report-box"><h3>${esc(a)}</h3>${Object.keys(ST).map(s=>`<div class="report-line"><span>${ST[s]}</span><b>${t.filter(x=>x.status===s).length}</b></div>`).join('')}<div class="report-line"><b>Total</b><b>${t.length}</b></div></div>`}).join(''):empty('No hay datos suficientes para generar el resumen.');document.getElementById('historyList').innerHTML=db.history.length?db.history.slice(0,15).map(h=>`<div class="task" style="grid-template-columns:1fr"><div class="task-main"><div class="task-title">${esc(h.title)}</div><div class="task-desc">${esc(h.msg)}</div><div class="meta">${new Date(h.date).toLocaleString('es-CO')}</div></div></div>`).join(''):empty('Todavía no hay movimientos registrados.')}
function renderAll(){
  if(window.AppCore) window.AppCore.run('beforeRender');
  const renderers=[
    ['dashboard',renderDashboard],
    ['filtros',renderFilters],
    ['actividades',renderActivities],
    ['calendario',renderCalendar],
    ['semana',renderWeek],
    ['proyectos',renderProjects],
    ['compromisos',renderCommitments],
    ['informes',renderReports]
  ];
  for(const [name,renderer] of renderers){
    try{renderer();}
    catch(error){console.error('Error al actualizar la vista de '+name,error);}
  }
  if(window.AppCore) window.AppCore.run('afterRender');
}
function show(v){view=v;document.querySelectorAll('.view').forEach(e=>e.classList.toggle('active',e.id==='view-'+v));document.querySelectorAll('#nav button').forEach(e=>e.classList.toggle('active',e.dataset.view===v))}
function openTask(t=null,type=null){editing=t?.id||null;document.getElementById('modalTitle').textContent=t?'Editar registro':'Nueva actividad';let map={fTitle:t?.title||'',fType:type||t?.type||'task',fState:t?.status||'pending',fPriority:t?.priority||'medium',fArea:t?.area||'',fProject:t?.projectId||'',fOwner:t?.owner||'',fStart:t?.start||'',fDue:t?.due||'',fDesc:t?.desc||'',fNext:t?.next||'',fNotes:t?.notes||''};Object.entries(map).forEach(([k,v])=>document.getElementById(k).value=v);document.getElementById('deleteActivity').style.display=t?'block':'none';document.getElementById('modalBg').classList.add('open');document.getElementById('fTitle').focus();if(window.AppCore)window.AppCore.run('afterOpenTask',t,type)}
function closeTask(){document.getElementById('modalBg').classList.remove('open')}
function editTask(i){let t=db.tasks.find(x=>x.id===i);if(t)openTask(t)}
function advanceTask(i){let t=db.tasks.find(x=>x.id===i);if(!t)return;let old=t.status,order=['radar','pending','progress','done'];t.status=order[(order.indexOf(old)+1)%4];log(t,`Estado: ${ST[old]} → ${ST[t.status]}`);persist();toast('Estado actualizado')}
function editProject(i){let p=db.projects.find(x=>x.id===i);if(!p)return;editingProject=p.id;document.getElementById('projectModalTitle').textContent='Editar proyecto';document.getElementById('pName').value=p.name;document.getElementById('pDesc').value=p.desc||'';document.getElementById('pStart').value=p.start||'';document.getElementById('pEnd').value=p.end||'';document.getElementById('deleteProject').style.display='block';document.getElementById('projectBg').classList.add('open')}
function filterProject(i){show('activities');document.getElementById('search').value=projectName(i);renderActivities()}
function openProject(){editingProject=null;document.getElementById('projectModalTitle').textContent='Nuevo proyecto';['pName','pDesc','pStart','pEnd'].forEach(x=>document.getElementById(x).value='');document.getElementById('deleteProject').style.display='none';document.getElementById('projectBg').classList.add('open')}
document.getElementById('activityForm').onsubmit=e=>{e.preventDefault();let t={title:fTitle.value.trim(),type:fType.value,status:fState.value,priority:fPriority.value,area:fArea.value.trim(),projectId:fProject.value,owner:fOwner.value.trim(),start:fStart.value,due:fDue.value,desc:fDesc.value.trim(),next:fNext.value.trim(),notes:fNotes.value.trim()};if(editing){let old=db.tasks.find(x=>x.id===editing),before=old.status;Object.assign(old,t);if(before!==t.status)log(old,`Estado: ${ST[before]} → ${ST[t.status]}`);else log(old,'Actividad actualizada')}else{t.id=id();t.created=Date.now();db.tasks.push(t);log(t,'Actividad creada')}closeTask();persist();toast('Registro guardado')};
document.getElementById('deleteActivity').onclick=()=>{if(editing&&confirm('¿Eliminar este registro?')){let t=db.tasks.find(x=>x.id===editing);db.tasks=db.tasks.filter(x=>x.id!==editing);log(t,'Actividad eliminada');closeTask();persist();toast('Registro eliminado')}};
document.getElementById('projectForm').onsubmit=e=>{e.preventDefault();let p={name:pName.value.trim(),desc:pDesc.value.trim(),start:pStart.value,end:pEnd.value};if(editingProject)Object.assign(db.projects.find(x=>x.id===editingProject),p);else db.projects.push({...p,id:id()});document.getElementById('projectBg').classList.remove('open');persist();toast('Proyecto guardado')};
document.getElementById('deleteProject').onclick=()=>{if(editingProject&&confirm('¿Eliminar proyecto? Las actividades asociadas se conservarán sin proyecto.')){db.tasks.forEach(t=>{if(t.projectId===editingProject)t.projectId='' });db.projects=db.projects.filter(p=>p.id!==editingProject);document.getElementById('projectBg').classList.remove('open');persist()}};
document.getElementById('nav').onclick=e=>{let b=e.target.closest('[data-view]');if(b)show(b.dataset.view)};document.querySelectorAll('[data-goto]').forEach(b=>b.onclick=()=>show(b.dataset.goto));
['addTop','addActivities','addCalendar'].forEach(x=>document.getElementById(x).onclick=()=>openTask());document.getElementById('addCommitment').onclick=()=>openTask(null,'commitment');document.getElementById('addProject').onclick=openProject;
['closeModal','cancelModal'].forEach(x=>document.getElementById(x).onclick=closeTask);['closeProject','cancelProject'].forEach(x=>document.getElementById(x).onclick=()=>document.getElementById('projectBg').classList.remove('open'));
document.getElementById('modalBg').onclick=e=>{if(e.target.id==='modalBg')closeTask()};document.getElementById('projectBg').onclick=e=>{if(e.target.id==='projectBg')e.target.classList.remove('open')};
['search','fStatus','fArea','fPriority','fSort'].forEach(x=>document.getElementById(x).addEventListener(x==='search'?'input':'change',renderActivities));['commitSearch','commitStatus'].forEach(x=>document.getElementById(x).addEventListener(x==='commitSearch'?'input':'change',renderCommitments));
document.getElementById('prevMonth').onclick=()=>{calDate.setMonth(calDate.getMonth()-1);renderCalendar()};document.getElementById('nextMonth').onclick=()=>{calDate.setMonth(calDate.getMonth()+1);renderCalendar()};document.getElementById('todayMonth').onclick=()=>{calDate=new Date();renderCalendar()};document.getElementById('prevWeek').onclick=()=>{weekOffset--;renderWeek()};document.getElementById('nextWeek').onclick=()=>{weekOffset++;renderWeek()};
function backup(){let blob=new Blob([JSON.stringify(db,null,2)],{type:'application/json'}),u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='respaldo-centro-gestion.json';a.click();URL.revokeObjectURL(u);toast('Respaldo descargado')}
document.getElementById('export').onclick=backup;document.getElementById('import').onclick=()=>fileInput.click();fileInput.onchange=async e=>{let f=e.target.files[0];if(!f)return;try{let x=JSON.parse(await f.text());if(!Array.isArray(x.tasks)||!Array.isArray(x.projects))throw 0;if(confirm('La importación reemplazará los datos actuales. ¿Continuar?')){db={tasks:x.tasks,projects:x.projects,history:Array.isArray(x.history)?x.history:[],templates:Array.isArray(x.templates)?x.templates:[]};persist();toast('Respaldo importado')}}catch(err){alert('El archivo no es un respaldo compatible.')}e.target.value=''};
document.getElementById('exportReport').onclick=()=>{let rows=[['Actividad','Tipo','Estado','Prioridad','Área','Proyecto','Responsable','Inicio','Fecha límite','Siguiente paso'],...db.tasks.map(t=>[t.title,t.type,ST[t.status],PR[t.priority],t.area,projectName(t.projectId),t.owner,t.start,t.due,t.next])];let csv=rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(';')).join('\r\n');let blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}),u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='informe-actividades.csv';a.click();URL.revokeObjectURL(u)};
document.getElementById('today').textContent=new Date().toLocaleDateString('es-CO',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).toUpperCase();
document.getElementById('authScreen').style.display='grid';
startApp();
