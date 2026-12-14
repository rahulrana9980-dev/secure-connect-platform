const appEvents = require('../events/appEvents');
const { extractTokenFromHeaders, verifyJwtToken } = require('../middleware/authMiddleware');

/**
 * Extracts JWT from Socket.IO auth payload, query string, Authorization header, or cookie.
 */
function extractSocketToken(socket) {
  const { auth, query, headers } = socket.handshake;
  if (auth && typeof auth.token === 'string' && auth.token.trim()) {
    return auth.token.replace(/^Bearer\s+/i, '').trim();
  }
  if (query && typeof query.token === 'string' && query.token.trim()) {
    return query.token.replace(/^Bearer\s+/i, '').trim();
  }
  return extractTokenFromHeaders(headers);
}

/**
 * Registers Socket.IO authentication middleware and real-time chat room handlers.
 */
function registerChatSocket(io) {
  io.use((socket, next) => {
    const token = extractSocketToken(socket);
    if (!token) {
      return next(new Error('No token provided'));
    }

    try {
      socket.user = verifyJwtToken(token);
      return next();
    } catch {
      return next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.id}`);

    const handleJoinRoom = (payload) => {
      const room =
        typeof payload === 'string'
          ? payload.trim()
          : (payload && typeof payload.room === 'string' ? payload.room.trim() : '');
      const targetRoom = room || 'general';

      socket.join(targetRoom);
      socket.currentRoom = targetRoom;
      console.log(`${socket.id} joined room ${targetRoom}`);

      socket.emit('roomJoined', { room: targetRoom, username: socket.user.username });
      socket.to(targetRoom).emit('systemMessage', {
        room: targetRoom,
        message: `${socket.user.username} joined ${targetRoom}`,
        timestamp: new Date().toISOString(),
      });
    };

    const handleLeaveRoom = (payload) => {
      const room =
        typeof payload === 'string'
          ? payload.trim()
          : (payload && typeof payload.room === 'string' ? payload.room.trim() : '');
      const targetRoom = room || socket.currentRoom;
      if (!targetRoom) return;

      socket.leave(targetRoom);
      socket.to(targetRoom).emit('systemMessage', {
        room: targetRoom,
        message: `${socket.user.username} left ${targetRoom}`,
        timestamp: new Date().toISOString(),
      });
    };

    const handleChatMessage = (payload) => {
      const isString = typeof payload === 'string';
      const room = (!isString && payload?.room ? String(payload.room).trim() : '') ||
        socket.currentRoom ||
        'general';
      const rawText = isString ? payload : payload?.message;
      const message = typeof rawText === 'string' ? rawText.trim() : '';

      if (!message) return;

      const chatPayload = {
        room,
        userId: socket.user.id,
        username: socket.user.username,
        message,
        timestamp: new Date().toISOString(),
      };

      appEvents.emit('chat:message', chatPayload);
      io.to(room).emit('chatMessage', chatPayload);
    };

    socket.on('joinRoom', handleJoinRoom);
    socket.on('join_room', handleJoinRoom);
    socket.on('join', handleJoinRoom);

    socket.on('leaveRoom', handleLeaveRoom);
    socket.on('leave_room', handleLeaveRoom);

    socket.on('chatMessage', handleChatMessage);
    socket.on('chat_message', handleChatMessage);
    socket.on('message', handleChatMessage);

    socket.on('disconnect', () => {
      console.log(`User disconnected: ${socket.id}`);
    });
  });
}

module.exports = registerChatSocket;
