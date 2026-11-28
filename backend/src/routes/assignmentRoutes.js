const express = require('express');
const router = express.Router();
const { createAssignments, cancelAssignment } = require('../controllers/assignmentController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.post('/', protect, authorize('admin'), createAssignments);
router.delete('/:id', protect, authorize('admin'), cancelAssignment);

module.exports = router;
