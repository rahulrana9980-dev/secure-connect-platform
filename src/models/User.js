const mongoose = require('mongoose');
const { isUsingMongo } = require('../config/db');
const { generateObjectId, readStore, mutateStore } = require('../config/localStore');

const ALLOWED_ROLES = ['user', 'admin'];

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, trim: true, unique: true },
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    password: { type: String, required: true },
    role: { type: String, enum: ALLOWED_ROLES, default: 'user' },
  },
  { timestamps: true }
);

const MongooseUser = mongoose.models.User || mongoose.model('User', userSchema);

function normalizeUser(doc) {
  if (!doc) return null;
  return {
    _id: String(doc._id),
    username: doc.username,
    email: doc.email,
    password: doc.password,
    role: doc.role || 'user',
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : doc.createdAt,
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : doc.updatedAt,
  };
}

const User = {
  ALLOWED_ROLES,

  async findByEmailOrUsername(email, username) {
    const normalizedEmail = email.toLowerCase();
    if (isUsingMongo()) {
      const doc = await MongooseUser.findOne({
        $or: [{ email: normalizedEmail }, { username }],
      }).lean();
      return normalizeUser(doc);
    }
    const { users } = readStore();
    return (
      users.find((u) => u.email.toLowerCase() === normalizedEmail || u.username === username) ||
      null
    );
  },

  async findByEmail(email) {
    const normalizedEmail = email.toLowerCase();
    if (isUsingMongo()) {
      const doc = await MongooseUser.findOne({ email: normalizedEmail }).lean();
      return normalizeUser(doc);
    }
    const { users } = readStore();
    return users.find((u) => u.email.toLowerCase() === normalizedEmail) || null;
  },

  async findById(id) {
    if (isUsingMongo()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const doc = await MongooseUser.findById(id).lean();
      return normalizeUser(doc);
    }
    const { users } = readStore();
    return users.find((u) => u._id === id) || null;
  },

  async create({ username, email, password, role = 'user' }) {
    const normalizedEmail = email.toLowerCase();
    if (isUsingMongo()) {
      const doc = await MongooseUser.create({
        username,
        email: normalizedEmail,
        password,
        role,
      });
      return normalizeUser(doc.toObject());
    }
    return mutateStore((store) => {
      const now = new Date().toISOString();
      const user = {
        _id: generateObjectId(),
        username,
        email: normalizedEmail,
        password,
        role,
        createdAt: now,
        updatedAt: now,
      };
      store.users.push(user);
      return user;
    });
  },

  async findAllSafe() {
    if (isUsingMongo()) {
      const docs = await MongooseUser.find().select('-password').lean();
      return docs.map((d) => ({
        _id: String(d._id),
        username: d.username,
        email: d.email,
        role: d.role,
        createdAt: d.createdAt instanceof Date ? d.createdAt.toISOString() : d.createdAt,
        updatedAt: d.updatedAt instanceof Date ? d.updatedAt.toISOString() : d.updatedAt,
      }));
    }
    const { users } = readStore();
    return users.map(({ password: _pw, ...safe }) => safe);
  },

  async updateRoleById(id, role) {
    if (isUsingMongo()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const doc = await MongooseUser.findByIdAndUpdate(
        id,
        { role },
        { new: true, runValidators: true }
      )
        .select('-password')
        .lean();
      if (!doc) return null;
      return {
        _id: String(doc._id),
        username: doc.username,
        email: doc.email,
        role: doc.role,
        createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : doc.createdAt,
        updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : doc.updatedAt,
      };
    }
    return mutateStore((store) => {
      const user = store.users.find((u) => u._id === id);
      if (!user) return null;
      user.role = role;
      user.updatedAt = new Date().toISOString();
      const { password: _pw, ...safe } = user;
      return safe;
    });
  },
};

module.exports = User;
