#!/usr/bin/env node
/**
 * Functional regression tests. Browser APIs, localStorage, and Supabase are simulated;
 * this suite never connects to or writes to a real user workspace.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInNewContext } from 'node:vm';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(join(dirname(fileURLToPath(import.meta.url)), '..'));
const read = path => readFileSync(join(root, path), 'utf8');
const appCoreSource = read('app-core.js');
const persistenceSource = read('src/modules/01-state-persistence.js');
const taskToolsSource = read('task-tools.js');
const workflowSource = read('workflow-stage2.js');

function fakeDocument() {
  const listeners = new Map();
  const accountEmail = { textContent: '' };
  return {
    listeners,
    head: { appendChild() {} },
    hidden: false,
    addEventListener(type, handler) {
      const list = listeners.get(type) || [];
      list.push(handler);
      listeners.set(type, list);
    },
    createElement(tag) {
      return { tagName: String(tag).toUpperCase(), style: {}, dataset: {},
        addEventListener() {}, querySelector() { return null; } };
    },
    getElementById(id) { return id === 'accountEmail' ? accountEmail : null; },
    querySelector() { return null; }
  };
}

function pluginHarness(initialTasks) {
  const document = fakeDocument();
  const notices = [];
  const state = { db: { tasks: initialTasks, projects: [], history: [], templates: [], savedFilters: [] },
    persistCalls: 0, advanceCalls: 0 };
  const window = { addEventListener() {}, confirm() { return true; }, prompt() { return 'Plantilla de prueba'; }, focus() {} };
  const context = createContext({
    window, document, console: { error() {}, warn() {}, log() {} }, Date, Math, JSON, Map, Set,
    Promise, Number, String, Array, Object, RegExp, Intl,
    setInterval() { return 1; }, clearInterval() {}, setTimeout() { return 1; }, clearTimeout() {},
    ST: { radar: 'En el radar', pending: 'Pendiente', progress: 'En desarrollo', done: 'Completada' },
    COL: { radar: '#7964b4', pending: '#b78027', progress: '#4777c7', done: '#268568' },
    PR: { high: 'Alta', medium: 'Media', low: 'Baja' },
    db: state.db,
    toast(message) { notices.push(String(message)); },
    id() { return 'generated-' + (state.db.tasks.length + 1); },
    log() {},
    taskCard() { return '<article class="task"></article>'; },
    renderAll() {},
    persist() {
      state.persistCalls += 1;
      window.AppCore.run('beforePersist');
      window.AppCore.run('afterPersist');
    },
    advanceTask(taskId) {
      state.advanceCalls += 1;
      const task = state.db.tasks.find(item => String(item.id) === String(taskId));
      if (!task) return;
      const order = ['radar', 'pending', 'progress', 'done'];
      task.status = order[(order.indexOf(task.status) + 1) % order.length];
      this.persist();
    }
  });
  runInNewContext(appCoreSource, context, { filename: 'app-core.js' });
  runInNewContext(taskToolsSource, context, { filename: 'task-tools.js' });
  runInNewContext(workflowSource, context, { filename: 'workflow-stage2.js' });
  return { context, document, state, notices, window };
}

async function dependencyClick(harness, action, taskId, dependencyId, selectedId) {
  const card = { querySelector(selector) {
    return selector === 'select[data-dep-select]' ? { value: selectedId || '' } : null;
  }};
  const button = {
    dataset: { depAction: action, taskId: String(taskId), depId: dependencyId == null ? '' : String(dependencyId) },
    closest(selector) { return selector === 'article.task' ? card : null; }
  };
  const event = { target: { closest(selector) { return selector === '[data-dep-action]' ? button : null; } } };
  for (const handler of harness.document.listeners.get('click') || []) await handler(event);
  return harness.state.db.tasks.find(task => String(task.id) === String(taskId));
}

async function testPersistenceAndSync() {
  const local = new Map(), writes = [], upserts = [];
  let failCloud = false;
  const mockSupabase = { createClient() { return { from(table) { return {
    upsert(payload, options) {
      upserts.push({ table, payload: JSON.parse(JSON.stringify(payload)), options });
      return Promise.resolve({ error: failCloud ? { message: 'simulated offline' } : null });
    }
  }; } }; } };
  const document = fakeDocument();
  const context = createContext({
    window: { supabase: mockSupabase }, document,
    localStorage: {
      getItem(key) { return local.get(key) || null; },
      setItem(key, value) { writes.push({ key, value }); local.set(key, value); }
    },
    console: { error() {}, warn() {}, log() {} }, toast() {},
    renderAll() { throw new Error('simulated view rendering failure'); },
    Date, JSON, Promise, Array, Object, String, Number, Math
  });
  runInNewContext(appCoreSource, context, { filename: 'app-core.js' });
  const expose = persistenceSource + '\n' +
    'globalThis.__persistenceTest = {' +
    'get db() { return db; }, set db(value) { db = value; },' +
    'get saveQueue() { return saveQueue; }, persist,' +
    'setSession(user, ready) { currentUser = user; remoteReady = ready; }' +
    '};';
  runInNewContext(expose, context, { filename: 'state-persistence.js' });
  const api = context.__persistenceTest;
  api.db = { tasks: [{ id: 'persist-1', title: 'Informe', status: 'pending', notes: 'original' }],
    projects: [], history: [], templates: [], savedFilters: [] };
  api.setSession({ id: 'simulated-user', email: 'test@example.com' }, true);

  const normalize = context.window.AppCore.register('beforePersist', 10, () => {
    api.db.tasks[0].notes = 'normalizado por hook';
  });
  api.persist();
  await api.saveQueue;
  assert.equal(JSON.parse(local.get('centroGestionPersonal_v2')).tasks[0].notes, 'normalizado por hook',
    'El snapshot local debe incluir transformaciones beforePersist.');
  assert.equal(upserts.length, 1, 'Debe enviarse una escritura a Supabase simulado.');
  assert.equal(upserts[0].table, 'user_workspace');
  assert.equal(upserts[0].payload.user_id, 'simulated-user');
  assert.equal(upserts[0].payload.data.tasks[0].notes, 'normalizado por hook',
    'La nube debe recibir el mismo snapshot que el almacenamiento local.');
  assert.equal(document.getElementById('accountEmail').textContent, 'test@example.com · Sincronizado');
  assert.equal(writes.length, 1, 'El guardado local debe sobrevivir a un fallo de renderizado.');
  normalize();

  const beforeWrites = writes.length, beforeCloud = upserts.length;
  const rejectSave = context.window.AppCore.register('beforePersist', 1, () => {
    throw new Error('simulated validation rejection');
  });
  assert.throws(() => api.persist(), /simulated validation rejection/);
  assert.equal(writes.length, beforeWrites, 'beforePersist fallido no debe escribir localmente.');
  assert.equal(upserts.length, beforeCloud, 'beforePersist fallido no debe sincronizar.');
  rejectSave();

  failCloud = true;
  api.db.tasks[0].notes = 'guardado aunque nube falle';
  api.persist();
  await api.saveQueue;
  assert.equal(JSON.parse(local.get('centroGestionPersonal_v2')).tasks[0].notes, 'guardado aunque nube falle',
    'Un fallo remoto no debe perder la copia local.');
  assert.equal(document.getElementById('accountEmail').textContent, 'test@example.com · Error de conexión');
  assert.equal(upserts.length, 2);
}

function testRecurrence() {
  const task = {
    id: 'recurring-1', title: 'Cierre mensual', status: 'progress', priority: 'high',
    due: '2026-01-31', start: '2026-01-30', recurrenceFrequency: 'monthly',
    recurrenceSeriesId: 'series-1', recurrenceAnchorDay: 31, eventTime: '09:00',
    reminderLeadMinutes: 60, reminderAt: '2026-01-31T08:00:00.000Z',
    reminderSentAt: '2026-01-31T08:00:00.000Z', subtasksAutoCompleted: true,
    subtasks: [{ id: 'sub-1', title: 'Revisar soportes', done: true }]
  };
  const harness = pluginHarness([task]);
  harness.context.advanceTask('recurring-1');
  assert.equal(task.status, 'done');
  assert.equal(harness.state.db.tasks.length, 2, 'Debe crearse una única siguiente ocurrencia.');
  assert.equal(task.recurrenceGenerated, true);
  const next = harness.state.db.tasks.find(item => item.id !== 'recurring-1');
  assert.ok(next);
  assert.equal(next.due, '2026-02-28', 'El ancla 31 debe ajustarse al último día de febrero.');
  assert.equal(next.status, 'pending');
  assert.equal(next.recurrenceSeriesId, 'series-1');
  assert.equal(next.recurrenceAnchorDay, 31);
  assert.equal(next.subtasks[0].done, false, 'Las subactividades deben reiniciarse.');
  assert.equal(next.subtasksAutoCompleted, undefined);
  assert.equal(next.reminderSentAt, undefined);
  const expectedReminderMs = new Date(next.due + 'T' + next.eventTime + ':00').getTime() - 60 * 60000;
  assert.equal(new Date(next.reminderAt).getTime(), expectedReminderMs,
    'El recordatorio debe recalcularse una hora antes en la zona horaria local.');
  harness.context.persist();
  assert.equal(harness.state.db.tasks.length, 2, 'Un guardado posterior no debe duplicar la ocurrencia.');
}

async function testDependencies() {
  const blocker = { id: 'blocker', title: 'Aprobación', status: 'pending' };
  const dependent = { id: 'dependent', title: 'Publicación', status: 'progress' };
  const harness = pluginHarness([blocker, dependent]);

  await dependencyClick(harness, 'add', 'dependent', null, 'blocker');
  assert.equal(dependent.dependsOn.length, 1);
  assert.equal(dependent.dependsOn[0], 'blocker', 'Debe agregarse una dependencia válida.');

  await dependencyClick(harness, 'add', 'blocker', null, 'dependent');
  assert.equal(blocker.dependsOn, undefined, 'Debe rechazarse una dependencia circular.');
  assert.ok(harness.notices.some(message => message.includes('produciría un ciclo')));

  await dependencyClick(harness, 'remove', 'dependent', 'blocker', '');
  assert.equal(dependent.dependsOn, undefined, 'Debe poder quitarse una dependencia.');

  dependent.dependsOn = ['blocker'];
  const previousPersistCount = harness.state.persistCalls;
  harness.context.advanceTask('dependent');
  assert.equal(dependent.status, 'progress', 'Una actividad bloqueada no puede completarse.');
  assert.equal(harness.state.persistCalls, previousPersistCount, 'Un intento bloqueado no debe persistirse.');

  dependent.status = 'done';
  harness.context.window.AppCore.run('beforePersist');
  assert.equal(dependent.status, 'progress',
    'beforePersist debe revertir un cambio a completado que eluda la interfaz.');

  blocker.status = 'done';
  harness.context.advanceTask('dependent');
  assert.equal(dependent.status, 'done', 'Al resolver la dependencia debe permitirse completar la actividad.');
}

await testPersistenceAndSync();
testRecurrence();
await testDependencies();

console.log([
  'Pruebas funcionales correctas:',
  '- Persistencia local, snapshot común local/nube, fallo de render, bloqueo beforePersist y error remoto.',
  '- Recurrencia mensual al cierre de mes, reinicio de subactividades, recálculo de recordatorio y no duplicación.',
  '- Gestión de dependencias, rechazo de ciclos, bloqueo de finalización y guardado fail-safe.'
].join('\n'));
