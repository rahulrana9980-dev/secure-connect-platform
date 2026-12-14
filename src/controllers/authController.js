const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const User = require('../models/User');
const appEvents = require('../events/appEvents');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function signUserToken(user) {
  return jwt.sign(
    {
      id: user._id,
      username: user.username,
      email: user.email,
      role: user.role,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

async function signup(req, res, next) {
  try {
    const { username, email, password, role } = req.body || {};

    if (!username || typeof username !== 'string' || !username.trim()) {
      return res.status(400).json({ message: 'Username is required' });
    }
    if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
      return res.status(400).json({ message: 'A valid email is required' });
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const assignedRole = role !== undefined ? String(role).trim().toLowerCase() : 'user';
    if (!User.ALLOWED_ROLES.includes(assignedRole)) {
      return res.status(400).json({
        message: `Invalid role. Allowed roles: ${User.ALLOWED_ROLES.join(', ')}`,
      });
    }

    const cleanUsername = username.trim();
    const cleanEmail = email.trim().toLowerCase();

    const existing = await User.findByEmailOrUsername(cleanEmail, cleanUsername);
    if (existing) {
      return res.status(409).json({ message: 'User with this email or username already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, config.bcryptSaltRounds);
    const createdUser = await User.create({
      username: cleanUsername,
      email: cleanEmail,
      password: hashedPassword,
      role: assignedRole,
    });

    appEvents.emit('user:registered', {
      id: createdUser._id,
      username: createdUser.username,
      role: createdUser.role,
    });

    return res.status(201).json({
      message: 'User registered',
      id: createdUser._id,
      username: createdUser.username,
      email: createdUser.email,
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, username, password } = req.body || {};
    const identifier = (email || username || '').trim();

    if (!identifier || !password || typeof password !== 'string') {
      return res.status(400).json({ message: 'Email/username and password are required' });
    }

    const user = identifier.includes('@')
      ? await User.findByEmail(identifier)
      : await User.findByEmailOrUsername(identifier, identifier);

    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const passwordMatches = await bcrypt.compare(password, user.password);
    if (!passwordMatches) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const token = signUserToken(user);

    res.cookie('token', token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000,
    });

    appEvents.emit('user:loggedIn', {
      id: user._id,
      username: user.username,
    });

    return res.status(200).json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    return next(err);
  }
}

function logout(_req, res) {
  res.clearCookie('token');
  return res.status(200).json({ message: 'Logged out successfully' });
}

async function getProfile(req, res, next) {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    return res.status(200).json({
      id: user._id,
      username: user.username,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  signup,
  login,
  logout,
  getProfile,
};
