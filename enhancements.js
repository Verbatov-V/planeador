(async()=>{
  try {
    const r=await fetch('./enhancements-data.gz.b64?v=1',{cache:'no-store'});
    if(!r.ok) throw new Error('No se pudo cargar el catálogo de actividades');
    const raw=atob((await r.text()).trim());
    const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const source=await new Response(stream).text();
    const base=document.createElement('script');
    base.textContent=source;
    document.body.appendChild(base);

    // Core shared hooks are loaded before modules that register extensions.
    await loadScript('./app-core.js?v=1');

    const loadScript=src=>new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=src;
      script.onload=resolve;
      script.onerror=()=>reject(new Error('No se pudo cargar '+src));
      document.body.appendChild(script);
    });

    // Orden secuencial: ambos módulos pueden envolver taskCard, por eso deben cargarse uno después del otro.
    await loadScript('./completion-check.js?v=6');
    await loadScript('./startup-alerts.js?v=10');
    await loadScript('./mobile-nav.js?v=1');
    await loadScript('./subtasks.js?v=4');
    await loadScript('./task-tools.js?v=8');
    await loadScript('./productivity.js?v=3');
    await loadScript('./workflow-stage2.js?v=3');
    await loadScript('./recurrence-reminders.js?v=4');
    await loadScript('./dashboard-redesign.js?v=4');
    await loadScript('./activity-location.js?v=3');
  } catch(e) {
    console.error('No fue posible cargar las mejoras del organizador',e);
  }
})();
