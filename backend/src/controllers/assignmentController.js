const Assignment = require('../models/Assignment');
const Complaint = require('../models/Complaint');
const User = require('../models/User');
const StatusHistory = require('../models/StatusHistory');
const Notification = require('../models/Notification');
const { DEPARTMENTS, LEGACY_DEPARTMENT_MAP } = require('../constants/departments');
const { recomputeComplaintStatus } = require('../utils/recomputeComplaintStatus');

const ALLOWED_COMPLAINT_STATUSES = ['Verified', 'Assigned', 'In Progress', 'Partially Resolved'];

const normalizeDepartment = (dept) => {
  if (!dept) return dept;
  return LEGACY_DEPARTMENT_MAP[dept] || dept;
};

// Validate assignments payload without side-effects
const validateAssignmentsPayload = async (complaintId, items) => {
  if (!Array.isArray(items) || items.length === 0) {
    const error = new Error('Assignments array cannot be empty');
    error.statusCode = 400;
    throw error;
  }

  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    const error = new Error('Complaint not found');
    error.statusCode = 404;
    throw error;
  }

  if (!ALLOWED_COMPLAINT_STATUSES.includes(complaint.status)) {
    const error = new Error(`Cannot assign engineer when complaint status is '${complaint.status}'`);
    error.statusCode = 400;
    throw error;
  }

  const existingActive = await Assignment.find({
    complaintId,
    status: { $ne: 'Cancelled' }
  });
  const existingDepts = new Set(existingActive.map((a) => a.department));

  const seenInRequest = new Set();
  const validatedList = [];

  for (const item of items) {
    const { department, engineerId, eta } = item;
    if (!department || !engineerId) {
      const error = new Error('Each assignment requires department and engineerId');
      error.statusCode = 400;
      throw error;
    }

    if (!DEPARTMENTS.includes(department)) {
      const error = new Error(`Invalid department: ${department}`);
      error.statusCode = 400;
      throw error;
    }

    if (seenInRequest.has(department)) {
      const error = new Error(`Duplicate department in request: ${department}`);
      error.statusCode = 400;
      throw error;
    }
    seenInRequest.add(department);

    if (existingDepts.has(department)) {
      const error = new Error(`An active assignment already exists for department: ${department}`);
      error.statusCode = 409;
      throw error;
    }

    const engineer = await User.findById(engineerId);
    if (!engineer || engineer.role !== 'engineer' || !engineer.isActive) {
      const error = new Error(`Valid active engineer not found for ID: ${engineerId}`);
      error.statusCode = 400;
      throw error;
    }

    const engineerDept = normalizeDepartment(engineer.department);
    if (engineerDept !== department) {
      const error = new Error(`Engineer department '${engineerDept}' does not match assignment department '${department}'`);
      error.statusCode = 400;
      throw error;
    }

    validatedList.push({
      complaintId,
      department,
      engineerId,
      engineerName: engineer.name,
      eta
    });
  }

  return { complaint, validatedList };
};

const createAssignments = async (req, res, next) => {
  try {
    const { complaintId } = req.body;
    let rawItems = req.body.assignments;

    // Support legacy body { complaintId, engineerId, eta? }
    if (!rawItems && req.body.engineerId) {
      const eng = await User.findById(req.body.engineerId);
      if (!eng) {
        res.status(400);
        throw new Error('Engineer not found');
      }
      rawItems = [{
        department: normalizeDepartment(eng.department),
        engineerId: req.body.engineerId,
        eta: req.body.eta
      }];
    }

    const { complaint, validatedList } = await validateAssignmentsPayload(complaintId, rawItems);

    const createdAssignments = [];
    for (const item of validatedList) {
      const assignment = await Assignment.create({
        complaintId: item.complaintId,
        engineerId: item.engineerId,
        assignedBy: req.user._id,
        department: item.department,
        eta: item.eta,
        status: 'Assigned'
      });
      createdAssignments.push(assignment);
    }

    const recomputeResult = await recomputeComplaintStatus(complaintId, req.user._id, 'Engineer assigned');
    const statusBefore = recomputeResult.previousStatus;
    const statusAfter = recomputeResult.complaint.status;

    for (const item of validatedList) {
      await StatusHistory.create({
        complaintId,
        previousStatus: statusBefore,
        newStatus: statusAfter,
        department: item.department,
        changedBy: req.user._id,
        comment: `Assigned ${item.engineerName} (${item.department})`
      });

      await Notification.create({
        recipientId: item.engineerId,
        type: 'assignment_new',
        title: 'New assignment',
        message: `You were assigned complaint ${complaint.complaintId || complaint._id} (${item.department}).`,
        complaintId: complaint._id
      });
    }

    res.status(201).json({
      success: true,
      message: 'Assignments created successfully',
      data: createdAssignments
    });
  } catch (error) {
    if (error.statusCode) {
      res.status(error.statusCode);
    }
    next(error);
  }
};

const cancelAssignment = async (req, res, next) => {
  try {
    const assignment = await Assignment.findById(req.params.id);
    if (!assignment) {
      res.status(404);
      throw new Error('Assignment not found');
    }

    if (assignment.status === 'Resolved') {
      res.status(400);
      throw new Error('Cannot cancel a resolved assignment');
    }

    assignment.status = 'Cancelled';
    await assignment.save();

    await recomputeComplaintStatus(assignment.complaintId, req.user._id, 'Assignment cancelled');

    await StatusHistory.create({
      complaintId: assignment.complaintId,
      department: assignment.department,
      newStatus: 'Cancelled',
      changedBy: req.user._id,
      comment: `Assignment cancelled for ${assignment.department}`
    });

    res.status(200).json({
      success: true,
      message: 'Assignment cancelled',
      data: assignment
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createAssignments,
  cancelAssignment,
  validateAssignmentsPayload
};
