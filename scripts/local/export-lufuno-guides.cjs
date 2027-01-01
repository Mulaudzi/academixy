// The deployed API reads the generated JSON, so Node is only needed when guides change.
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const ts = require('typescript');

const root = join(__dirname, '../..');
function loadGuideFile(name, imports) {
  const source = readFileSync(join(root, 'src/lib', name), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  const requireGuide = (id) => {
    if (!Object.hasOwn(imports, id)) throw new Error('Unrecognized guide dependency: ' + id);
    return imports[id];
  };
  new Function('exports', 'require', compiled.outputText)(exports, requireGuide);
  return exports;
}

const workflow = loadGuideFile('workflowTutorials.ts', {});
const { tutorials } = loadGuideFile('tutorials.ts', {
  '@/lib/schoolProfile': {},
  '@/lib/workflowTutorials': workflow,
});
const guides = tutorials.map(({ title, description, roles, steps }) => ({
  title, description, roles,
  steps: steps.map(({ title, content, path }) => ({ title, content, path })),
}));
const destination = join(root, 'api/services/lufuno-guides.json');
const json = JSON.stringify(guides, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (readFileSync(destination, 'utf8').replace(/\r\n/g, '\n') !== json) {
    throw new Error('Lufuno guide catalogue is out of date');
  }
} else {
  writeFileSync(destination, json);
}
