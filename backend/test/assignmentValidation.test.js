const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DEPARTMENTS, LEGACY_DEPARTMENT_MAP } = require('../src/constants/departments');

// Pure-function validation logic mirroring validateAssignmentsPayload
const validateAssignments = (items, existingActiveDepts = [], complaintStatus = 'Verified', engineers = {}) => {
  const ALLOWED = ['Verified', 'Assigned', 'In Progress', 'Partially Resolved'];
  if (!ALLOWED.includes(complaintStatus)) {
    throw new Error(`Cannot assign engineer when complaint status is '${complaintStatus}'`);
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Assignments array cannot be empty');
  }

  const existingDepts = new Set(existingActiveDepts);
  const seenInRequest = new Set();
  const validated = [];

  for (const item of items) {
    const { department, engineerId } = item;
    if (!department || !engineerId) {
      throw new Error('Each assignment requires department and engineerId');
    }
    if (!DEPARTMENTS.includes(department)) {
      throw new Error(`Invalid department: ${department}`);
    }
    if (seenInRequest.has(department)) {
      throw new Error(`Duplicate department in request: ${department}`);
    }
    seenInRequest.add(department);

    if (existingDepts.has(department)) {
      throw new Error(`An active assignment already exists for department: ${department}`);
    }

    const engineer = engineers[engineerId];
    if (!engineer || engineer.role !== 'engineer' || !engineer.isActive) {
      throw new Error(`Valid active engineer not found for ID: ${engineerId}`);
    }

    const engDept = LEGACY_DEPARTMENT_MAP[engineer.department] || engineer.department;
    if (engDept !== department) {
      throw new Error(`Engineer department '${engDept}' does not match assignment department '${department}'`);
    }

    validated.push({ department, engineerId });
  }

  return validated;
};

test('validateAssignments: succeeds with valid multi-department request', () => {
  const engineers = {
    eng1: { role: 'engineer', isActive: true, department: DEPARTMENTS[0] },
    eng2: { role: 'engineer', isActive: true, department: DEPARTMENTS[1] }
  };
  const items = [
    { department: DEPARTMENTS[0], engineerId: 'eng1' },
    { department: DEPARTMENTS[1], engineerId: 'eng2' }
  ];
  const res = validateAssignments(items, [], 'Verified', engineers);
  assert.equal(res.length, 2);
});

test('validateAssignments: rejects duplicate department in same request', () => {
  const engineers = {
    eng1: { role: 'engineer', isActive: true, department: DEPARTMENTS[0] },
    eng2: { role: 'engineer', isActive: true, department: DEPARTMENTS[0] }
  };
  const items = [
    { department: DEPARTMENTS[0], engineerId: 'eng1' },
    { department: DEPARTMENTS[0], engineerId: 'eng2' }
  ];
  assert.throws(
    () => validateAssignments(items, [], 'Verified', engineers),
    /Duplicate department in request/
  );
});

test('validateAssignments: rejects department that already has active assignment', () => {
  const engineers = {
    eng1: { role: 'engineer', isActive: true, department: DEPARTMENTS[0] }
  };
  const items = [{ department: DEPARTMENTS[0], engineerId: 'eng1' }];
  assert.throws(
    () => validateAssignments(items, [DEPARTMENTS[0]], 'Verified', engineers),
    /An active assignment already exists/
  );
});

test('validateAssignments: rejects engineer whose department does not match', () => {
  const engineers = {
    eng1: { role: 'engineer', isActive: true, department: DEPARTMENTS[1] } // Water
  };
  const items = [{ department: DEPARTMENTS[0], engineerId: 'eng1' }]; // Roads
  assert.throws(
    () => validateAssignments(items, [], 'Verified', engineers),
    /does not match assignment department/
  );
});

test('validateAssignments: rejects unknown department', () => {
  const engineers = {
    eng1: { role: 'engineer', isActive: true, department: 'Parks' }
  };
  const items = [{ department: 'Unknown Dept', engineerId: 'eng1' }];
  assert.throws(
    () => validateAssignments(items, [], 'Verified', engineers),
    /Invalid department/
  );
});

test('validateAssignments: rejects assignment on Resolved or Rejected complaint', () => {
  const engineers = {
    eng1: { role: 'engineer', isActive: true, department: DEPARTMENTS[0] }
  };
  const items = [{ department: DEPARTMENTS[0], engineerId: 'eng1' }];
  assert.throws(
    () => validateAssignments(items, [], 'Resolved', engineers),
    /Cannot assign engineer when complaint status is 'Resolved'/
  );
  assert.throws(
    () => validateAssignments(items, [], 'Rejected', engineers),
    /Cannot assign engineer when complaint status is 'Rejected'/
  );
});
