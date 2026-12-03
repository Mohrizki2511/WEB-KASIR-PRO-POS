import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeCode128Modules } from './barcodeGenerator';

test('encodeCode128Modules surrounds barcode with quiet zones and valid Code128 structure', () => {
  const quiet = 10;
  const modules = encodeCode128Modules('8990001001', quiet);

  // Leading and trailing quiet zones are all false (spaces)
  assert.equal(modules.slice(0, quiet).every((m) => m === false), true);
  assert.equal(modules.slice(-quiet).every((m) => m === false), true);

  // Inside the barcode body, Code128 starts and ends with solid bars
  const body = modules.slice(quiet, modules.length - quiet);
  assert.ok(body.length >= 35);
  assert.equal(body[0], true);
  assert.equal(body[body.length - 1], true);
});

test('encodeCode128Modules handles alphanumeric SKUs and blank fallback safely', () => {
  const alphaModules = encodeCode128Modules('SKU-AB-12', 6);
  const blankModules = encodeCode128Modules('   ', 4);

  assert.ok(alphaModules.length > 50);
  assert.ok(blankModules.length > 30);
  assert.equal(blankModules.slice(0, 4).every((m) => m === false), true);
  assert.equal(blankModules[4], true);
});
