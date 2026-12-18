#!/usr/bin/env node
/**
 * Fast, dependency-free regression checks for the readable application source.
 * Run with: node scripts/check-app.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = resolve(join(fileURLToPath(new URL('.', import.meta.url)), '..'));
const read = (path) => readFileSync(join(root, path), 'utf8');

const moduleFiles = [
  'src/modules/01-state-persistence.js',
  'src/modules/02-authentication.js',
  'src/modules/03-domain-and-views.js',
  'src/modules/04-activities-and-projects.js',
  'src/modules/05-backup-export-startup.js'
];

const fragments = moduleFiles.map((path) => read(path));
assert.ok(fragments.every((source) => source.length > 0), 'No puede haber módulos fuente vacíos.');
const appScript = fragments.join('');

// Each fragment must stand on its own syntactically, and the concatenated classic
// script must also compile in the same form used by the production HTML bundle.
for (const [index, source] of fragments.entries()) {
  assert.doesNotThrow(() => new Function(source), `Error de sintaxis en ${moduleFiles[index]}.`);
}
assert.doesNotThrow(() => new Function(appScript), 'El JavaScript principal ensamblado no compila.');

const template = read('src/index.html');
const styles = read('src/styles.css');
for (const marker of ['<!-- INLINE_STYLES -->', '<!-- INLINE_APP_SCRIPT -->']) {
  assert.equal(template.split(marker).length - 1, 1, `El marcador ${marker} debe aparecer exactamente una vez.`);
}
const html = template
  .replace('<!-- INLINE_STYLES -->', `<style>${styles}</style>`)
  .replace('<!-- INLINE_APP_SCRIPT -->', `<script>${appScript}</script>`);
assert.ok(html.includes('<style>') && html.includes('<script>'), 'No se ensamblaron los bloques HTML principales.');

// Syntax-check the standalone browser modules and the shared extension core.
const rootScripts = readdirSync(root).filter((name) => name.endsWith('.js'));
for (const name of rootScripts) {
  const source = read(name);
  assert.doesNotThrow(() => new Function(source), `Error de sintaxis en ${name}.`);
}

const coreSource = read('app-core.js');
const errors = [];
const notices = [];
const sandbox = {
  window: {},
  console: { error: (...args) => errors.push(args), warn: () => {}, log: () => {} },
  toast: (message) => notices.push(message)
};
runInNewContext(coreSource, sandbox);
const core = sandbox.window.AppCore;
assert.ok(core && core.version === 1, 'AppCore no quedó inicializado.');

const order = [];
core.register('afterRender', 20, () => order.push('late'));
core.register('afterRender', 10, () => { throw new Error('render extension failure'); });
core.register('afterRender', 15, () => order.push('middle'));
core.run('afterRender');
assert.deepEqual(order, ['middle', 'late'], 'Los hooks deben ejecutarse por prioridad y aislar fallos.');
assert.ok(errors.length >= 1 && notices.length >= 1, 'Los fallos aislados deben quedar registrados.');

core.register('taskCard', 10, () => { throw new Error('card extension failure'); });
core.register('taskCard', 20, (_task, markup) => markup + '|decorated');
assert.equal(core.decorateTaskCard({}, 'base'), 'base|decorated', 'Un decorador fallido no debe cancelar los siguientes.');

core.register('beforePersist', 10, () => { throw new Error('validation failure'); });
assert.throws(() => core.run('beforePersist'), /validation failure/, 'beforePersist debe fallar de forma cerrada.');

assert.throws(() => core.register('unknownSlot', 1, () => {}), /extensión desconocida/, 'AppCore debe rechazar slots desconocidos.');

console.log([
  'Validación correcta:',
  `- ${moduleFiles.length} módulos fuente comprobados individualmente y en conjunto.`,
  `- ${rootScripts.length} módulos JavaScript de raíz comprobados.`,
  '- Plantilla HTML y marcadores de ensamblado correctos.',
  '- AppCore: prioridades, aislamiento de errores, decoradores y fail-closed.'
].join('\\n'));
