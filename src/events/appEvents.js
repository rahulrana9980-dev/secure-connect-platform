const EventEmitter = require('node:events');

/**
 * Central application EventEmitter for decoupling domain side effects
 * (audit logs, notifications, and real-time broadcasts) from HTTP/socket handlers.
 */
class AppEventEmitter extends EventEmitter {}

const appEvents = new AppEventEmitter();

appEvents.on('user:registered', ({ id, username, role }) => {
  console.log(`[event] user:registered -> ${username} (${id}) [role=${role}]`);
});

appEvents.on('user:loggedIn', ({ id, username }) => {
  console.log(`[event] user:loggedIn -> ${username} (${id})`);
});

appEvents.on('note:created', ({ noteId, owner }) => {
  console.log(`[event] note:created -> note=${noteId} owner=${owner}`);
});

appEvents.on('note:updated', ({ noteId, owner }) => {
  console.log(`[event] note:updated -> note=${noteId} owner=${owner}`);
});

appEvents.on('note:deleted', ({ noteId, owner }) => {
  console.log(`[event] note:deleted -> note=${noteId} owner=${owner}`);
});

appEvents.on('chat:message', ({ room, username, message }) => {
  console.log(`[${room}] ${username}: ${message}`);
});

module.exports = appEvents;
