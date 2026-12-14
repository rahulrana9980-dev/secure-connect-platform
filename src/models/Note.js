const mongoose = require('mongoose');
const { isUsingMongo } = require('../config/db');
const { generateObjectId, readStore, mutateStore } = require('../config/localStore');

const noteSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    content: { type: String, required: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

const MongooseNote = mongoose.models.Note || mongoose.model('Note', noteSchema);

function normalizeNote(doc) {
  if (!doc) return null;
  return {
    _id: String(doc._id),
    title: doc.title,
    content: doc.content,
    owner: String(doc.owner),
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : doc.createdAt,
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : doc.updatedAt,
  };
}

const Note = {
  async create({ title, content, owner }) {
    if (isUsingMongo()) {
      const doc = await MongooseNote.create({ title, content, owner });
      return normalizeNote(doc.toObject());
    }
    return mutateStore((store) => {
      const now = new Date().toISOString();
      const note = {
        _id: generateObjectId(),
        title,
        content,
        owner: String(owner),
        createdAt: now,
        updatedAt: now,
      };
      store.notes.push(note);
      return note;
    });
  },

  async findByOwner(owner) {
    if (isUsingMongo()) {
      const docs = await MongooseNote.find({ owner }).sort({ createdAt: 1 }).lean();
      return docs.map(normalizeNote);
    }
    const { notes } = readStore();
    return notes.filter((n) => n.owner === String(owner));
  },

  async findAll() {
    if (isUsingMongo()) {
      const docs = await MongooseNote.find().sort({ createdAt: 1 }).lean();
      return docs.map(normalizeNote);
    }
    const { notes } = readStore();
    return notes;
  },

  async findById(id) {
    if (isUsingMongo()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const doc = await MongooseNote.findById(id).lean();
      return normalizeNote(doc);
    }
    const { notes } = readStore();
    return notes.find((n) => n._id === id) || null;
  },

  async updateById(id, { title, content }) {
    if (isUsingMongo()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const updates = {};
      if (title !== undefined) updates.title = title;
      if (content !== undefined) updates.content = content;
      const doc = await MongooseNote.findByIdAndUpdate(id, updates, {
        new: true,
        runValidators: true,
      }).lean();
      return normalizeNote(doc);
    }
    return mutateStore((store) => {
      const note = store.notes.find((n) => n._id === id);
      if (!note) return null;
      if (title !== undefined) note.title = title;
      if (content !== undefined) note.content = content;
      note.updatedAt = new Date().toISOString();
      return note;
    });
  },

  async deleteById(id) {
    if (isUsingMongo()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const doc = await MongooseNote.findByIdAndDelete(id).lean();
      return normalizeNote(doc);
    }
    return mutateStore((store) => {
      const index = store.notes.findIndex((n) => n._id === id);
      if (index === -1) return null;
      const [removed] = store.notes.splice(index, 1);
      return removed;
    });
  },
};

module.exports = Note;
