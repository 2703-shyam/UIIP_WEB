const mongoose = require('mongoose');

const complaintSchema = new mongoose.Schema({
  complaintId: { type: String, required: true, unique: true },
  citizenId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  description: { type: String, required: true },
  images: [{ type: String }],
  location: {
    latitude: { type: Number },
    longitude: { type: Number },
    address: { type: String }
  },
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
  resolvedAt: { type: Date },
  severity: { type: String },
  priority: { type: String },
  department: { type: String },
  departments: [{ type: String }],
  aiDetection: {
    object: { type: String },
    primaryClass: { type: String },
    confidence: { type: Number },
    issues: [{
      model: { type: String },
      issue_type: { type: String },
      department: { type: String },
      confidence: { type: Number },
      priority: { type: String },
      review_conf: { type: Number },
      score: { type: Number },
      detection_count: { type: Number }
    }],
    detections: [{
      class_name: { type: String },
      confidence: { type: Number },
      bbox: {
        x1: { type: Number }, y1: { type: Number },
        x2: { type: Number }, y2: { type: Number }
      },
      bbox_normalized: {
        x1: { type: Number }, y1: { type: Number },
        x2: { type: Number }, y2: { type: Number }
      }
    }],
    imageSize: {
      width: { type: Number },
      height: { type: Number }
    },
    thresholdUsed: { type: Number },
    suggestedDepartment: { type: String },
    priority: { type: String },
    severity: { type: String },
    needsManualReview: { type: Boolean },
    isLiveCaptured: { type: Boolean, default: true },
    capturedAt: { type: Date }
  },
  status: { 
    type: String, 
    enum: ['Submitted', 'Verified', 'Assigned', 'In Progress', 'Partially Resolved', 'Resolved', 'Rejected'],
    default: 'Submitted'
  },
  assignedEngineerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  eta: { type: Date },
  verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  verifiedAt: { type: Date }
}, {
  timestamps: true
});

module.exports = mongoose.model('Complaint', complaintSchema);
