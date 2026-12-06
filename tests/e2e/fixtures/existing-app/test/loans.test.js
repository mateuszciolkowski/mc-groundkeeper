'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { dueDate } = require('../src/loans');

test('due date is 14 days after borrowing', () => {
  assert.strictEqual(dueDate('2026-01-01T00:00:00Z').toISOString(), '2026-01-15T00:00:00.000Z');
});
