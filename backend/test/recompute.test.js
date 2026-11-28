const { test } = require('node:test');
const assert = require('node:assert/strict');
const { deriveStatus } = require('../src/utils/recomputeComplaintStatus');

test('deriveStatus: returns null for empty active assignments', () => {
  assert.equal(deriveStatus([]), null);
  assert.equal(deriveStatus(null), null);
});

test('deriveStatus: all Assigned returns Assigned', () => {
  const assignments = [
    { department: 'Roads & Infrastructure', status: 'Assigned' },
    { department: 'Sanitation & Waste', status: 'Assigned' }
  ];
  assert.equal(deriveStatus(assignments), 'Assigned');
});

test('deriveStatus: at least one In Progress and none Resolved returns In Progress', () => {
  const assignments = [
    { department: 'Roads & Infrastructure', status: 'In Progress' },
    { department: 'Sanitation & Waste', status: 'Assigned' }
  ];
  assert.equal(deriveStatus(assignments), 'In Progress');
});

test('deriveStatus: 1 of 2 Resolved returns Partially Resolved', () => {
  const assignments = [
    { department: 'Roads & Infrastructure', status: 'Resolved' },
    { department: 'Sanitation & Waste', status: 'Assigned' }
  ];
  assert.equal(deriveStatus(assignments), 'Partially Resolved');

  const assignments2 = [
    { department: 'Roads & Infrastructure', status: 'Resolved' },
    { department: 'Sanitation & Waste', status: 'In Progress' }
  ];
  assert.equal(deriveStatus(assignments2), 'Partially Resolved');
});

test('deriveStatus: all Resolved returns Resolved', () => {
  const assignments = [
    { department: 'Roads & Infrastructure', status: 'Resolved' },
    { department: 'Sanitation & Waste', status: 'Resolved' }
  ];
  assert.equal(deriveStatus(assignments), 'Resolved');
});

test('deriveStatus: single assignment transitions correctly', () => {
  assert.equal(deriveStatus([{ status: 'Assigned' }]), 'Assigned');
  assert.equal(deriveStatus([{ status: 'In Progress' }]), 'In Progress');
  assert.equal(deriveStatus([{ status: 'Resolved' }]), 'Resolved');
});
