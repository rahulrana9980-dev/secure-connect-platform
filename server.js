const http = require('node:http');
const { Server } = require('socket.io');
const config = require('./src/config/env');
const { connectDatabase } = require('./src/config/db');
const createApp = require('./src/app');
const registerChatSocket = require('./src/socket/chatSocket');

async function startServer() {
  await connectDatabase();

  const app = createApp();
  const server = http.createServer(app);
  const io = new Server(server);

  registerChatSocket(io);

  server.listen(config.port, () => {
    console.log(`[server] listening on http://localhost:${config.port}`);
  });
}

startServer().catch((err) => {
  console.error('[server] failed to start:', err);
  process.exit(1);
});
