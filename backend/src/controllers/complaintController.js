const Complaint = require('../models/Complaint');
const Assignment = require('../models/Assignment');
const StatusHistory = require('../models/StatusHistory');
const Notification = require('../models/Notification');
const cloudinary = require('../config/cloudinary');
const { DEPARTMENTS } = require('../constants/departments');
const { validateResolutionCaptures } = require('../utils/validateResolutionCaptures');
const { recomputeComplaintStatus } = require('../utils/recomputeComplaintStatus');

const attachAssignments = async (complaints, user) => {
  const ids = complaints.map((c) => c._id);
  const all = await Assignment.find({ complaintId: { $in: ids }, status: { $ne: 'Cancelled' } })
    .populate('engineerId', 'name email department phone');
  const byComplaint = new Map();
  all.forEach((a) => {
    const key = a.complaintId.toString();
    if (!byComplaint.has(key)) byComplaint.set(key, []);
    byComplaint.get(key).push(a);
  });
  return complaints.map((c) => {
    const obj = c.toObject ? c.toObject() : { ...c };
    const list = (byComplaint.get(c._id.toString()) || []).map((a) => (a.toObject ? a.toObject() : a));
    obj.assignments = list;
    obj.progress = { resolved: list.filter((a) => a.status === 'Resolved').length, total: list.length };
    if (user && user.role === 'engineer') {
      obj.myAssignment = list.find((a) => a.engineerId?._id?.toString() === user._id.toString() || a.engineerId?.toString() === user._id.toString()) || null;
    }
    return obj;
  });
};

const uploadImages = (files = []) => Promise.all(files.map((file) => new Promise((resolve) => {
  const hasCloudinary = process.env.CLOUDINARY_CLOUD_NAME && 
                        process.env.CLOUDINARY_CLOUD_NAME !== 'your_cloud_name' &&
                        process.env.CLOUDINARY_API_KEY;

  if (!hasCloudinary) {
    const base64 = file.buffer.toString('base64');
    return resolve(`data:${file.mimetype || 'image/jpeg'};base64,${base64}`);
  }

  cloudinary.uploader.upload_stream(
    { folder: 'uiip/complaints', resource_type: 'image' },
    (error, result) => {
      if (error || !result?.secure_url) {
        console.warn('Cloudinary upload warning, falling back to base64 data URI:', error?.message);
        const base64 = file.buffer.toString('base64');
        return resolve(`data:${file.mimetype || 'image/jpeg'};base64,${base64}`);
      }
      resolve(result.secure_url);
    }
  ).end(file.buffer);
})));

const createComplaint = async (req, res, next) => {
  try {
    const { description, locationName, latitude, longitude, aiDetection } = req.body;
    let parsedAiDetection = undefined;
    if (aiDetection) {
      try {
        parsedAiDetection = typeof aiDetection === 'string' ? JSON.parse(aiDetection) : aiDetection;
      } catch (e) {
        console.warn('Could not parse aiDetection:', e.message);
      }
    }

    let images = await uploadImages(req.files);
    if ((!images || images.length === 0) && req.body.imageBase64) {
      const b64 = req.body.imageBase64;
      images = Array.isArray(b64) ? b64 : [b64];
    } else if ((!images || images.length === 0) && req.body.images) {
      const bImgs = req.body.images;
      images = Array.isArray(bImgs) ? bImgs : [bImgs];
    }

    const count = await Complaint.countDocuments();
    const currentYear = new Date().getFullYear();
    const complaintId = 'UIIP-' + currentYear + '-' + String(count + 1).padStart(6, '0');

    const complaint = await Complaint.create({
      complaintId,
      citizenId: req.user._id,
      description,
      images,
      aiDetection: parsedAiDetection,
      location: {
        latitude: latitude ? Number(latitude) : undefined,
        longitude: longitude ? Number(longitude) : undefined,
        address: locationName || undefined
      },
      status: 'Submitted'
    });

    await StatusHistory.create({
      complaintId: complaint._id,
      newStatus: 'Submitted',
      changedBy: req.user._id,
      comment: 'Complaint created'
    });

    res.status(201).json({ success: true, message: 'Complaint created successfully', data: complaint });
  } catch (error) { next(error); }
};

const getComplaints = async (req, res, next) => {
  try {
    let query = {};
    if (req.user.role === 'citizen') {
      query.citizenId = req.user._id;
    } else if (req.user.role === 'engineer') {
      const ids = await Assignment.find({ engineerId: req.user._id, status: { $ne: 'Cancelled' } }).distinct('complaintId');
      query._id = { $in: ids };
    }
    const complaints = await Complaint.find(query)
      .populate('citizenId', 'name email')
      .sort({ createdAt: -1 });

    const withAssignments = await attachAssignments(complaints, req.user);
    res.json({ success: true, data: withAssignments });
  } catch (error) { next(error); }
};

const getComplaintById = async (req, res, next) => {
  try {
    const complaint = await Complaint.findById(req.params.id)
      .populate('citizenId', 'name email phone')
      .populate('verifiedBy', 'name email department');
    if (!complaint) {
      res.status(404);
      throw new Error('Complaint not found');
    }
    if (req.user.role === 'citizen' && complaint.citizenId?._id?.toString() !== req.user._id.toString() && complaint.citizenId?.toString() !== req.user._id.toString()) {
      res.status(403);
      throw new Error('Not authorized to view this complaint');
    }

    if (req.user.role === 'engineer') {
      const activeAssignment = await Assignment.findOne({
        complaintId: complaint._id,
        engineerId: req.user._id,
        status: { $ne: 'Cancelled' }
      });
      if (!activeAssignment) {
        res.status(403);
        throw new Error('Not assigned to this complaint');
      }
    }

    const [attached] = await attachAssignments([complaint], req.user);
    attached.history = await StatusHistory.find({ complaintId: complaint._id }).sort({ createdAt: 1 });
    res.json({ success: true, data: attached });
  } catch (error) { next(error); }
};

const verifyComplaint = async (req, res, next) => {
  try {
    const { severity, priority, department, departments } = req.body;
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) {
      res.status(404);
      throw new Error('Complaint not found');
    }

    let deptList = [];
    if (Array.isArray(departments)) {
      deptList = departments;
    } else if (departments) {
      deptList = [departments];
    } else if (department) {
      deptList = [department];
    }

    for (const d of deptList) {
      if (!DEPARTMENTS.includes(d)) {
        res.status(400);
        throw new Error(`Department must be one of: ${DEPARTMENTS.join(', ')}`);
      }
    }

    complaint.severity = severity || complaint.severity;
    complaint.priority = priority || complaint.priority;
    if (deptList.length > 0) {
      complaint.departments = deptList;
      complaint.department = deptList[0];
    }
    complaint.verifiedBy = req.user._id;
    complaint.verifiedAt = Date.now();

    // Only transition status to Verified if current status is Submitted
    if (complaint.status === 'Submitted') {
      complaint.status = 'Verified';
      await StatusHistory.create({
        complaintId: complaint._id,
        previousStatus: 'Submitted',
        newStatus: 'Verified',
        changedBy: req.user._id,
        comment: 'Complaint verified by admin'
      });
    }

    await complaint.save();
    const [attached] = await attachAssignments([complaint], req.user);
    res.json({ success: true, message: 'Complaint verified', data: attached });
  } catch (error) { next(error); }
};

const updateStatus = async (req, res, next) => {
  try {
    const { status, comment } = req.body;
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) {
      res.status(404);
      throw new Error('Complaint not found');
    }

    const assignment = await Assignment.findOne({
      complaintId: req.params.id,
      engineerId: req.user._id,
      status: { $in: ['Assigned', 'In Progress'] }
    });

    if (!assignment) {
      res.status(403);
      throw new Error('Not assigned to this complaint');
    }

    if (status !== 'In Progress') {
      res.status(400);
      throw new Error('Unsupported status update');
    }

    assignment.status = 'In Progress';
    await assignment.save();

    await StatusHistory.create({
      complaintId: complaint._id,
      department: assignment.department,
      previousStatus: complaint.status,
      newStatus: 'In Progress',
      changedBy: req.user._id,
      comment: comment || `Work started by ${assignment.department} engineer`
    });

    await recomputeComplaintStatus(req.params.id, req.user._id);

    const updatedComplaint = await Complaint.findById(req.params.id);
    const [attached] = await attachAssignments([updatedComplaint], req.user);
    res.json({ success: true, message: 'Status updated', data: attached });
  } catch (error) { next(error); }
};

const resolveComplaint = async (req, res, next) => {
  try {
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) {
      res.status(404);
      throw new Error('Complaint not found');
    }

    const assignment = await Assignment.findOne({
      complaintId: req.params.id,
      engineerId: req.user._id,
      status: { $in: ['Assigned', 'In Progress'] }
    });

    if (!assignment) {
      res.status(403);
      throw new Error('Not assigned to this complaint or already resolved');
    }

    if (!Array.isArray(req.files) || req.files.length < 1) {
      res.status(400);
      throw new Error('At least one live resolution photo is required.');
    }

    const captureValidation = validateResolutionCaptures({
      captureMeta: req.body.captureMeta,
      fileCount: req.files.length,
      issueLocation: complaint.location
    });

    if (captureValidation.error) {
      res.status(captureValidation.status || 400);
      throw new Error(captureValidation.error);
    }

    const resolutionImages = await uploadImages(req.files);

    assignment.resolutionDetails = req.body.resolutionDetails;
    assignment.resolutionImages = resolutionImages;
    assignment.resolutionCaptures = captureValidation.captures;
    assignment.resolutionLocationCheck = captureValidation.locationCheck;
    assignment.resolutionSubmittedAt = Date.now();
    assignment.resolvedAt = Date.now();
    assignment.status = 'Resolved';
    await assignment.save();

    await StatusHistory.create({
      complaintId: complaint._id,
      department: assignment.department,
      previousStatus: complaint.status,
      newStatus: 'Resolved',
      changedBy: req.user._id,
      comment: req.body.resolutionDetails || `${assignment.department} resolved`
    });

    const { complaint: updatedComplaint, progress } = await recomputeComplaintStatus(
      complaint._id,
      req.user._id,
      `${assignment.department} resolved`
    );

    if (updatedComplaint.status === 'Resolved') {
      await Notification.create({
        recipientId: complaint.citizenId,
        type: 'complaint_resolved',
        title: 'Complaint resolved',
        message: `Your complaint ${complaint.complaintId} has been fully resolved.`,
        complaintId: complaint._id
      });
    } else {
      await Notification.create({
        recipientId: complaint.citizenId,
        type: 'complaint_partially_resolved',
        title: 'Complaint partially resolved',
        message: `${assignment.department} has completed its work on ${complaint.complaintId} (${progress.resolved} of ${progress.total} departments done).`,
        complaintId: complaint._id
      });
    }

    const [attached] = await attachAssignments([updatedComplaint], req.user);
    res.json({ success: true, message: 'Complaint resolved', data: attached });
  } catch (error) { next(error); }
};

module.exports = {
  createComplaint,
  getComplaints,
  getComplaintById,
  verifyComplaint,
  updateStatus,
  resolveComplaint,
  attachAssignments
};
