const User = require('../models/User');
const Note = require('../models/Note');

async function listUsers(_req, res, next) {
  try {
    const users = await User.findAllSafe();
    return res.status(200).json(users);
  } catch (err) {
    return next(err);
  }
}

async function listAllNotes(_req, res, next) {
  try {
    const notes = await Note.findAll();
    return res.status(200).json(notes);
  } catch (err) {
    return next(err);
  }
}

async function updateUserRole(req, res, next) {
  try {
    const { role } = req.body || {};
    if (!role || !User.ALLOWED_ROLES.includes(role)) {
      return res.status(400).json({
        message: `Invalid role. Allowed roles: ${User.ALLOWED_ROLES.join(', ')}`,
      });
    }

    const updated = await User.updateRoleById(req.params.id, role);
    if (!updated) {
      return res.status(404).json({ message: 'User not found' });
    }

    return res.status(200).json({ message: 'User role updated', user: updated });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listUsers,
  listAllNotes,
  updateUserRole,
};
