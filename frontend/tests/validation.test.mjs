import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.window = {}; // the API client reads window.APP_CONFIG when it loads
const { severitiesOf, summaryOf } = await import('../js/validation.js');

const finding = (severity, ...ids) => ({ severity, component_ids: ids, message: '' });

test('a component takes the worst severity of the findings that name it', () => {
  const result = severitiesOf([finding('error', 'a', 'b'), finding('warning', 'b', 'c')]);

  assert.deepEqual([...result], [['a', 'error'], ['b', 'error'], ['c', 'warning']]);
});

test('the summary reports errors before warnings', () => {
  assert.equal(summaryOf([]), 'Rules: passed (example)');
  assert.equal(summaryOf([finding('warning')]), 'Rules: 1 warning (example)');
  assert.equal(summaryOf([finding('error'), finding('error'), finding('warning')]), 'Rules: 2 errors (example)');
});
