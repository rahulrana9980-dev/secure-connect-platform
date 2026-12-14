const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { Server } = require('socket.io');

const createApp = require('../src/app');
const registerChatSocket = require('../src/socket/chatSocket');
const appEvents = require('../src/events/appEvents');
const { readStore } = require('../src/config/localStore');

const DATA_DIR = path.join(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

async function request(baseUrl, pathname, options = {}) {
  const res = await fetch(`${baseUrl}${pathname}`, options);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, headers: res.headers, body: json };
}

function connectSocketRaw(wsUrl, token) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const messages = [];
    let connected = false;

    const timer = setTimeout(() => {
      ws.close();
      reject(new Error('Socket handshake timeout'));
    }, 5000);

    ws.addEventListener('message', (event) => {
      const data = String(event.data);
      messages.push(data);

      if (data.startsWith('0')) {
        const authPayload = token ? JSON.stringify({ token }) : '';
        ws.send(`40${authPayload}`);
      } else if (data.startsWith('40')) {
        connected = true;
        clearTimeout(timer);
        resolve({ ws, messages });
      } else if (data.startsWith('44')) {
        clearTimeout(timer);
        if (!connected) {
          resolve({ ws, rejected: data, messages });
        }
      }
    });

    ws.addEventListener('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function waitForSocketMessage(ws, predicate, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Timed out waiting for Socket.IO message'));
    }, timeoutMs);

    const onMessage = (event) => {
      const data = String(event.data);
      if (predicate(data)) {
        clearTimeout(timer);
        ws.removeEventListener('message', onMessage);
        resolve(data);
      }
    };
    ws.addEventListener('message', onMessage);
  });
}

async function runTests() {
  const hadStore = fs.existsSync(STORE_PATH);
  const previousStore = hadStore ? fs.readFileSync(STORE_PATH, 'utf8') : null;

  if (hadStore) {
    fs.writeFileSync(STORE_PATH, JSON.stringify({ users: [], notes: [] }, null, 2), 'utf8');
  }

  const emittedEvents = [];
  const trackedEvents = [
    'user:registered',
    'user:loggedIn',
    'note:created',
    'note:updated',
    'note:deleted',
    'chat:message',
  ];
  const listeners = trackedEvents.map((name) => {
    const fn = () => emittedEvents.push(name);
    appEvents.on(name, fn);
    return { name, fn };
  });

  const app = createApp();
  const server = http.createServer(app);
  const io = new Server(server);
  registerChatSocket(io);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}/socket.io/?EIO=4&transport=websocket`;

  try {
    // 1. Blocked without token (matches Fig 2: 403 + "No token provided")
    const unauthNotes = await request(baseUrl, '/api/notes');
    assert.equal(unauthNotes.status, 403);
    assert.deepEqual(unauthNotes.body, { message: 'No token provided' });

    // 2. Invalid token returns 401
    const badTokenRes = await request(baseUrl, '/api/notes', {
      headers: { Authorization: 'Bearer invalid.jwt.token' },
    });
    assert.equal(badTokenRes.status, 401);

    // 3. Signup Victor (matches Fig 1)
    const signupVictor = await request(baseUrl, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'victor',
        email: 'victor@example.com',
        password: '123456',
      }),
    });
    assert.equal(signupVictor.status, 201);
    assert.equal(signupVictor.body.message, 'User registered');
    assert.equal(signupVictor.body.username, 'victor');
    assert.equal(signupVictor.body.email, 'victor@example.com');
    assert.match(signupVictor.body.id, /^[a-f0-9]{24}$/);

    // Verify password is hashed with bcrypt in store
    const storedUsers = readStore().users;
    const victorRecord = storedUsers.find((u) => u.email === 'victor@example.com');
    assert.ok(victorRecord);
    assert.notEqual(victorRecord.password, '123456');
    assert.ok(victorRecord.password.startsWith('$2'));

    // 4. Duplicate signup rejected
    const dupSignup = await request(baseUrl, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'victor',
        email: 'victor@example.com',
        password: '123456',
      }),
    });
    assert.equal(dupSignup.status, 409);

    // 5. Login Victor (returns JWT & sets token cookie)
    const loginVictor = await request(baseUrl, '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'victor@example.com',
        password: '123456',
      }),
    });
    assert.equal(loginVictor.status, 200);
    assert.ok(loginVictor.body.token);
    const setCookie = loginVictor.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes('token='));
    const victorToken = loginVictor.body.token;
    const cookieHeader = setCookie.split(';')[0];

    // 6. Protected route works with Cookie AND Bearer token
    const meWithCookie = await request(baseUrl, '/api/auth/me', {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(meWithCookie.status, 200);
    assert.equal(meWithCookie.body.username, 'victor');

    const protectedWithBearer = await request(baseUrl, '/api/protected', {
      headers: { Authorization: `Bearer ${victorToken}` },
    });
    assert.equal(protectedWithBearer.status, 200);

    // 7. Notes CRUD (matches Fig 2)
    const createNoteRes = await request(baseUrl, '/api/notes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${victorToken}`,
      },
      body: JSON.stringify({
        title: 'My First Note',
        content: 'This is my first note of web dev -III',
      }),
    });
    assert.equal(createNoteRes.status, 201);
    assert.match(createNoteRes.body._id, /^[a-f0-9]{24}$/);
    assert.equal(createNoteRes.body.owner, signupVictor.body.id);
    assert.ok(createNoteRes.body.createdAt);
    assert.ok(createNoteRes.body.updatedAt);
    const noteId = createNoteRes.body._id;

    const listNotesRes = await request(baseUrl, '/api/notes', {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(listNotesRes.status, 200);
    assert.equal(listNotesRes.body.length, 1);

    const updateNoteRes = await request(baseUrl, `/api/notes/${noteId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${victorToken}`,
      },
      body: JSON.stringify({ title: 'Updated Note' }),
    });
    assert.equal(updateNoteRes.status, 200);
    assert.equal(updateNoteRes.body.title, 'Updated Note');

    // 8. Ownership & RBAC
    await request(baseUrl, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'rohan',
        email: 'rohan@example.com',
        password: 'password123',
      }),
    });
    const loginRohan = await request(baseUrl, '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'rohan@example.com', password: 'password123' }),
    });
    const rohanToken = loginRohan.body.token;

    // Rohan cannot access Victor's note or admin route
    const rohanAccessNote = await request(baseUrl, `/api/notes/${noteId}`, {
      headers: { Authorization: `Bearer ${rohanToken}` },
    });
    assert.equal(rohanAccessNote.status, 403);

    const rohanAdmin = await request(baseUrl, '/api/admin/users', {
      headers: { Authorization: `Bearer ${rohanToken}` },
    });
    assert.equal(rohanAdmin.status, 403);

    // Admin user Aditi can access admin endpoints
    await request(baseUrl, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'aditi',
        email: 'aditi@example.com',
        password: 'password123',
        role: 'admin',
      }),
    });
    const loginAditi = await request(baseUrl, '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'aditi@example.com', password: 'password123' }),
    });
    const aditiToken = loginAditi.body.token;

    const adminUsers = await request(baseUrl, '/api/admin/users', {
      headers: { Authorization: `Bearer ${aditiToken}` },
    });
    assert.equal(adminUsers.status, 200);
    assert.equal(adminUsers.body.length, 3);
    assert.equal(adminUsers.body[0].password, undefined);

    // Delete Victor's note
    const deleteNoteRes = await request(baseUrl, `/api/notes/${noteId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${victorToken}` },
    });
    assert.equal(deleteNoteRes.status, 200);
    assert.deepEqual(deleteNoteRes.body, { message: 'Note deleted' });

    // 9. Socket.IO Real-time Chat + Auth
    const unauthSocket = await connectSocketRaw(wsUrl, null);
    assert.ok(unauthSocket.rejected && unauthSocket.rejected.includes('No token provided'));
    unauthSocket.ws.close();

    const aditiClient = await connectSocketRaw(wsUrl, aditiToken);
    const rohanClient = await connectSocketRaw(wsUrl, rohanToken);

    const aditiJoined = waitForSocketMessage(aditiClient.ws, (d) => d.includes('roomJoined'));
    const rohanJoined = waitForSocketMessage(rohanClient.ws, (d) => d.includes('roomJoined'));
    aditiClient.ws.send('42' + JSON.stringify(['joinRoom', 'general']));
    rohanClient.ws.send('42' + JSON.stringify(['joinRoom', 'general']));
    await Promise.all([aditiJoined, rohanJoined]);

    const chatPromise = waitForSocketMessage(
      rohanClient.ws,
      (d) => d.includes('chatMessage') && d.includes('Hey team, backend is ready')
    );
    aditiClient.ws.send(
      '42' + JSON.stringify(['chatMessage', { room: 'general', message: 'Hey team, backend is ready' }])
    );
    const received = await chatPromise;
    assert.ok(received.includes('"username":"aditi"'));

    aditiClient.ws.close();
    rohanClient.ws.close();

    // 10. EventEmitter verification
    for (const evt of trackedEvents) {
      assert.ok(emittedEvents.includes(evt), `Expected EventEmitter event: ${evt}`);
    }

    console.log('\nALL VERIFICATION CHECKS PASSED!');
  } finally {
    for (const { name, fn } of listeners) {
      appEvents.off(name, fn);
    }
    io.close();
    await new Promise((resolve) => server.close(resolve));

    if (hadStore && previousStore !== null) {
      fs.writeFileSync(STORE_PATH, previousStore, 'utf8');
    } else if (fs.existsSync(STORE_PATH)) {
      fs.unlinkSync(STORE_PATH);
    }
  }
}

runTests().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});
