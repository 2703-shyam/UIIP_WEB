require('dotenv').config();
const mongoose = require('mongoose');
const Complaint = require('./src/models/Complaint');
const Assignment = require('./src/models/Assignment');
const User = require('./src/models/User');
const { LEGACY_DEPARTMENT_MAP, DEPARTMENTS } = require('./src/constants/departments');

const normalizeDept = (dept) => {
  if (!dept) return DEPARTMENTS[0];
  return LEGACY_DEPARTMENT_MAP[dept] || dept;
};

const mapStatus = (complaintStatus) => {
  if (complaintStatus === 'Resolved') return 'Resolved';
  if (complaintStatus === 'In Progress') return 'In Progress';
  return 'Assigned';
};

async function migrate() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI not found in environment');
    process.exit(1);
  }

  await mongoose.connect(uri);
  console.log('Connected to MongoDB for migration');

  let updatedCount = 0;
  let createdCount = 0;
  let skippedCount = 0;

  // 1. Convert legacy assignments with status 'Active' or missing department
  const legacyAssignments = await Assignment.find({
    $or: [
      { status: 'Active' },
      { department: { $exists: false } },
      { department: null }
    ]
  });

  for (const assignment of legacyAssignments) {
    const complaint = await Complaint.findById(assignment.complaintId);
    const engineer = await User.findById(assignment.engineerId);

    const dept = normalizeDept(complaint?.department || engineer?.department);
    const newStatus = complaint ? mapStatus(complaint.status) : 'Assigned';

    assignment.department = dept;
    assignment.status = newStatus;

    if (newStatus === 'Resolved' && complaint && complaint.status === 'Resolved') {
      assignment.resolutionDetails = assignment.resolutionDetails || complaint.resolutionDetails;
      assignment.resolutionImages = assignment.resolutionImages?.length ? assignment.resolutionImages : (complaint.resolutionImages || []);
      assignment.resolutionCaptures = assignment.resolutionCaptures?.length ? assignment.resolutionCaptures : (complaint.resolutionCaptures || []);
      assignment.resolutionLocationCheck = assignment.resolutionLocationCheck || complaint.resolutionLocationCheck;
      assignment.resolutionSubmittedAt = assignment.resolutionSubmittedAt || complaint.resolutionSubmittedAt;
      assignment.resolvedAt = assignment.resolvedAt || complaint.resolvedAt;
    }

    await assignment.save();
    updatedCount++;
  }

  // 2. Complaints with assignedEngineerId but no assignment doc
  const complaintsWithEngineer = await Complaint.find({
    assignedEngineerId: { $exists: true, $ne: null }
  });

  for (const complaint of complaintsWithEngineer) {
    const existing = await Assignment.findOne({
      complaintId: complaint._id,
      engineerId: complaint.assignedEngineerId,
      status: { $ne: 'Cancelled' }
    });

    const engineer = await User.findById(complaint.assignedEngineerId);
    const dept = normalizeDept(complaint.department || engineer?.department);

    if (!existing) {
      const assignedStatus = mapStatus(complaint.status);
      const isResolved = assignedStatus === 'Resolved';

      await Assignment.create({
        complaintId: complaint._id,
        engineerId: complaint.assignedEngineerId,
        assignedBy: complaint.verifiedBy || complaint.citizenId,
        department: dept,
        status: assignedStatus,
        assignedAt: complaint.createdAt,
        eta: complaint.eta,
        resolutionDetails: isResolved ? complaint.resolutionDetails : undefined,
        resolutionImages: isResolved ? (complaint.resolutionImages || []) : [],
        resolutionCaptures: isResolved ? (complaint.resolutionCaptures || []) : [],
        resolutionLocationCheck: isResolved ? complaint.resolutionLocationCheck : undefined,
        resolutionSubmittedAt: isResolved ? complaint.resolutionSubmittedAt : undefined,
        resolvedAt: isResolved ? complaint.resolvedAt : undefined
      });
      createdCount++;
    } else {
      skippedCount++;
    }

    // Set complaint.departments if empty
    if (!complaint.departments || complaint.departments.length === 0) {
      complaint.departments = [dept];
      await complaint.save();
    }
  }

  console.log(`Migration complete: ${createdCount} created, ${updatedCount} updated, ${skippedCount} skipped.`);
  await mongoose.disconnect();
}

if (require.main === module) {
  migrate().catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
}

module.exports = { migrate };
