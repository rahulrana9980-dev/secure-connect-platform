const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const DATA_DIR = path.join(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

let writeQueue = Promise.resolve();

/**
 * Generates a 24-character hexadecimal ID matching MongoDB ObjectId format.
 */
function generateObjectId() {
  return crypto.randomBytes(12).toString('hex');
}

function ensureStoreFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, JSON.stringify({ users: [], notes: [] }, null, 2), 'utf8');
  }
}

function readStore() {
  ensureStoreFile();
  const raw = fs.readFileSync(STORE_PATH, 'utf8');
  const parsed = JSON.parse(raw || '{}');
  return {
    users: Array.isArray(parsed.users) ? parsed.users : [],
    notes: Array.isArray(parsed.notes) ? parsed.notes : [],
  };
}

/**
 * Serializes store mutations to avoid race conditions during concurrent writes.
 */
function mutateStore(mutator) {
  const operation = writeQueue.then(() => {
    const store = readStore();
    const result = mutator(store);
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
    return result;
  });

  writeQueue = operation.catch(() => {});
  return operation;
}

module.exports = {
  generateObjectId,
  readStore,
  mutateStore,
};
