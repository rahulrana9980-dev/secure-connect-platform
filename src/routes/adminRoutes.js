const express = require('express');
const { listUsers, listAllNotes, updateUserRole } = require('../controllers/adminController');
const { authenticateToken, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken, authorizeRoles('admin'));

router.get('/users', listUsers);
router.get('/notes', listAllNotes);
router.patch('/users/:id/role', updateUserRole);

module.exports = router;
