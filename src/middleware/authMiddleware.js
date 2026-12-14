const jwt = require('jsonwebtoken');
const config = require('../config/env');

/**
 * Parses a raw HTTP Cookie header string into a key-value map.
 */
function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;

  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawValue = part.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawValue);
    } catch {
      cookies[key] = rawValue;
    }
  }
  return cookies;
}

/**
 * Extracts a JWT from Authorization Bearer header or `token` cookie.
 */
function extractTokenFromHeaders(headers = {}) {
  const authHeader = headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  const cookies = parseCookies(headers.cookie);
  if (cookies.token) return cookies.token;

  return null;
}

/**
 * Verifies a JWT string and returns the decoded user payload.
 */
function verifyJwtToken(token) {
  return jwt.verify(token, config.jwtSecret);
}

/**
 * Express middleware that protects routes with JWT authentication.
 */
function authenticateToken(req, res, next) {
  const token = extractTokenFromHeaders(req.headers);
  if (!token) {
    return res.status(403).json({ message: 'No token provided' });
  }

  try {
    req.user = verifyJwtToken(token);
    return next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}

/**
 * Express middleware enforcing Role-Based Access Control (RBAC).
 */
function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Access denied: insufficient permissions' });
    }
    return next();
  };
}

module.exports = {
  extractTokenFromHeaders,
  verifyJwtToken,
  authenticateToken,
  authorizeRoles,
};
