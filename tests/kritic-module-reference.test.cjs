const test = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
const Module = require('node:module');

const filename = require.resolve('../lib/kritic-module-reference.ts');
const loaded = new Module(filename);
loaded._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);
const { resolveKriticModule, getKriticModuleReference } = loaded.exports;

test('CHEM101 and CHE101 produce the same chemistry cues', () => {
  const a = getKriticModuleReference('CHEM 101 limiting reagent');
  assert.equal(a.module, 'CHE101');
  assert.deepEqual(a, getKriticModuleReference('CHE101 limiting reagent'));
});

test('Unsupported, missing or conflicting modules fall back', () => {
  assert.equal(resolveKriticModule('PHY112 and CHE101'), undefined);
  assert.equal(getKriticModuleReference('MAT111 collision'), undefined);
  assert.equal(getKriticModuleReference('BIO111 viscosity'), undefined);
  assert.equal(getKriticModuleReference('What is osmosis?'), undefined);
});

test('References require a matching topic and cap the extra context', () => {
  assert.equal(getKriticModuleReference('PHY112 momentum and vectors and energy').cues.length, 2);
  assert.equal(getKriticModuleReference('BIO111 meiosis').module, 'BIO111');
});

test('MAT111 cues are topic-specific and aligned with the indexed course materials', () => {
  assert.equal(resolveKriticModule('My friend is struggling with MAT 111'), 'MAT111');
  assert.equal(getKriticModuleReference('MAT111'), undefined);
  assert.equal(getKriticModuleReference('MAT111 complex numbers').module, 'MAT111');
  assert.match(getKriticModuleReference('MAT111 logarithmic functions').cues[0], /domain restrictions/i);
  assert.match(getKriticModuleReference('MAT111 Cartesian plane').cues[0], /coordinate-plane/i);
});
