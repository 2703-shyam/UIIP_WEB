const Complaint = require('../models/Complaint');
const Assignment = require('../models/Assignment');
const StatusHistory = require('../models/StatusHistory');

const DERIVABLE = ['Verified', 'Assigned', 'In Progress', 'Partially Resolved', 'Resolved'];

const deriveStatus = (active) => {
  if (!active || !active.length) return null;
  const resolved = active.filter((a) => a.status === 'Resolved').length;
  if (resolved === active.length) return 'Resolved';
  if (resolved > 0) return 'Partially Resolved';
  if (active.some((a) => a.status === 'In Progress')) return 'In Progress';
  return 'Assigned';
};

/**
 * Recompute and persist complaint.status from its assignments.
 * @returns {{ complaint, changed: boolean, previousStatus, progress: {resolved, total} }}
 */
const recomputeComplaintStatus = async (complaintId, changedBy, comment) => {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint) throw new Error('Complaint not found');

  const assignments = await Assignment.find({ complaintId, status: { $ne: 'Cancelled' } });
  const progress = {
    resolved: assignments.filter((a) => a.status === 'Resolved').length,
    total: assignments.length
  };

  const previousStatus = complaint.status;
  const next = deriveStatus(assignments);
  complaint.departments = [...new Set(assignments.map((a) => a.department).filter(Boolean))];

  if (!next || !DERIVABLE.includes(previousStatus) || next === previousStatus) {
    await complaint.save();
    return { complaint, changed: false, previousStatus, progress };
  }

  complaint.status = next;
  if (next === 'Resolved') complaint.resolvedAt = Date.now();
  await complaint.save();

  await StatusHistory.create({
    complaintId: complaint._id,
    previousStatus,
    newStatus: next,
    changedBy,
    comment: comment || `Status changed to ${next}`
  });

  return { complaint, changed: true, previousStatus, progress };
};

module.exports = { recomputeComplaintStatus, deriveStatus };
