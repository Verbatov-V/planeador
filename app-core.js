(() => {
  'use strict';

  if (window.AppCore && window.AppCore.version === 1) return;

  const slots = new Map();
  let sequence = 0;
  const validSlots = new Set([
    'beforePersist',
    'afterPersist',
    'beforeRender',
    'afterRender',
    'afterOpenTask',
    'taskCard'
  ]);

  function register(slot, priority, handler) {
    if (!validSlots.has(slot)) throw new Error('AppCore: extensión desconocida: ' + slot);
    if (typeof handler !== 'function') throw new TypeError('AppCore: el controlador debe ser una función.');
    const list = slots.get(slot) || [];
    const entry = {priority:Number(priority) || 0,sequence:sequence++,handler};
    list.push(entry);
    list.sort((a,b) => a.priority - b.priority || a.sequence - b.sequence);
    slots.set(slot,list);
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      const current = slots.get(slot) || [];
      slots.set(slot,current.filter(item => item !== entry));
    };
  }

  function run(slot, ...args) {
    const results = [];
    const list = [...(slots.get(slot) || [])];
    for (const entry of list) {
      try {
        results.push(entry.handler(...args));
      } catch (error) {
        console.error('AppCore: error en extensión ' + slot, error);
        if (typeof toast === 'function') {
          try { toast('Una función auxiliar falló (' + slot + '). Revisa la consola.'); } catch (_) {}
        }
        // La validación previa al guardado es fail-closed: no persistas datos que no superaron sus reglas.
        if (slot === 'beforePersist') throw error;
        results.push(undefined);
      }
    }
    return results;
  }

  function decorateTaskCard(task, markup) {
    let result = markup;
    const list = [...(slots.get('taskCard') || [])];
    for (const entry of list) {
      try {
        const next = entry.handler(task,result);
        if (typeof next === 'string') result = next;
      } catch (error) {
        console.error('AppCore: error al extender una tarjeta', error);
      }
    }
    return result;
  }

  window.AppCore = Object.freeze({
    version:1,
    register,
    run,
    decorateTaskCard,
    diagnostics() {
      const result = {};
      for (const [slot,list] of slots.entries()) {
        result[slot] = list.map(item => ({priority:item.priority,sequence:item.sequence}));
      }
      return result;
    }
  });
})();