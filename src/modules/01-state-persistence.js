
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
