const Note = require('../models/Note');
const appEvents = require('../events/appEvents');

function canAccessNote(note, user) {
  return note.owner === user.id || user.role === 'admin';
}

async function createNote(req, res, next) {
  try {
    const { title, content } = req.body || {};

    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ message: 'Note title is required' });
    }
    if (!content || typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({ message: 'Note content is required' });
    }

    const note = await Note.create({
      title: title.trim(),
      content: content.trim(),
      owner: req.user.id,
    });

    appEvents.emit('note:created', { noteId: note._id, owner: req.user.id });

    return res.status(201).json(note);
  } catch (err) {
    return next(err);
  }
}

async function getNotes(req, res, next) {
  try {
    const notes = await Note.findByOwner(req.user.id);
    return res.status(200).json(notes);
  } catch (err) {
    return next(err);
  }
}

async function getNoteById(req, res, next) {
  try {
    const note = await Note.findById(req.params.id);
    if (!note) {
      return res.status(404).json({ message: 'Note not found' });
    }
    if (!canAccessNote(note, req.user)) {
      return res.status(403).json({ message: 'Access denied' });
    }
    return res.status(200).json(note);
  } catch (err) {
    return next(err);
  }
}

async function updateNote(req, res, next) {
  try {
    const note = await Note.findById(req.params.id);
    if (!note) {
      return res.status(404).json({ message: 'Note not found' });
    }
    if (!canAccessNote(note, req.user)) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const { title, content } = req.body || {};
    if (title === undefined && content === undefined) {
      return res.status(400).json({ message: 'Provide title or content to update' });
    }
    if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
      return res.status(400).json({ message: 'Title cannot be empty' });
    }
    if (content !== undefined && (typeof content !== 'string' || !content.trim())) {
      return res.status(400).json({ message: 'Content cannot be empty' });
    }

    const updated = await Note.updateById(req.params.id, {
      title: title !== undefined ? title.trim() : undefined,
      content: content !== undefined ? content.trim() : undefined,
    });

    appEvents.emit('note:updated', { noteId: updated._id, owner: req.user.id });

    return res.status(200).json(updated);
  } catch (err) {
    return next(err);
  }
}

async function deleteNote(req, res, next) {
  try {
    const note = await Note.findById(req.params.id);
    if (!note) {
      return res.status(404).json({ message: 'Note not found' });
    }
    if (!canAccessNote(note, req.user)) {
      return res.status(403).json({ message: 'Access denied' });
    }

    await Note.deleteById(req.params.id);

    appEvents.emit('note:deleted', { noteId: req.params.id, owner: req.user.id });

    return res.status(200).json({ message: 'Note deleted' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createNote,
  getNotes,
  getNoteById,
  updateNote,
  deleteNote,
};
