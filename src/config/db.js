const mongoose = require('mongoose');
const config = require('./env');

let usingMongo = false;

/**
 * Connects to MongoDB if MONGO_URI is configured; otherwise activates local JSON persistence.
 */
async function connectDatabase() {
  if (!config.mongoUri) {
    usingMongo = false;
    console.log('[db] MONGO_URI not set — using local file persistence (data/store.json)');
    return;
  }

  await mongoose.connect(config.mongoUri);
  usingMongo = true;
  console.log('[db] Connected to MongoDB');
}

function isUsingMongo() {
  return usingMongo && mongoose.connection.readyState === 1;
}

module.exports = {
  connectDatabase,
  isUsingMongo,
};
