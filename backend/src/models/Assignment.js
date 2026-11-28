const mongoose = require('mongoose');

const assignmentSchema = new mongoose.Schema({
  complaintId: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', required: true, index: true },
  engineerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  department: { type: String, required: true },
  assignedAt: { type: Date, default: Date.now },
  eta: { type: Date },
  status: {
    type: String,
    enum: ['Assigned', 'In Progress', 'Resolved', 'Cancelled'],
    default: 'Assigned'
  },
  // Per-department resolution (moved from Complaint)
  resolutionDetails: { type: String },
  resolutionImages: [{ type: String }],
  resolutionCaptures: [{
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    accuracy: { type: Number, required: true },
    distanceFromIssueM: { type: Number },
    capturedAt: { type: Date, required: true },
    source: { type: String, enum: ['live', 'device'], default: 'live' }
  }],
  resolutionLocationCheck: { type: String },
  resolutionSubmittedAt: { type: Date },
  resolvedAt: { type: Date }
}, { timestamps: true });

// One ACTIVE assignment per department per complaint
assignmentSchema.index(
  { complaintId: 1, department: 1 },
  { unique: true, partialFilterExpression: { status: { $ne: 'Cancelled' } } }
);

module.exports = mongoose.model('Assignment', assignmentSchema);
