/**
 * The connection between this server and MongoDB, through Mongoose.
 *
 * Mongoose keeps ONE connection pool for the whole process. We connect once
 * when the server starts (server.js), and every model uses that pool.
 */

const mongoose = require('mongoose');

// Security: removes MongoDB operators such as { "$gt": "" } from query filters
// built from user input. Without it, a login body like
// { "email": { "$ne": null } } could match any user ("NoSQL injection").
mongoose.set('sanitizeFilter', true);

// Query filters may only use fields that exist in the schema. A typo in a
// field name then gives no results instead of silently matching everything.
mongoose.set('strictQuery', true);

// Transactions (Phase 2): inside mongoose.connection.transaction(async () => ...),
// every query joins the transaction by itself, so no code can forget to pass
// the session. Uses Node's AsyncLocalStorage to remember the open transaction.
mongoose.set('transactionAsyncLocalStorage', true);

/**
 * Hides the user name and password in a MongoDB address or error message.
 * "mongodb+srv://ana:secret@cluster0..." becomes "mongodb+srv://***@cluster0...".
 */
function hideCredentials(text) {
  return String(text).replace(/\/\/[^@/\s]+@/g, '//***@');
}

/**
 * Connects to MongoDB. `uri` comes from MONGODB_URI (or from the in-memory
 * database in tests). `extraOptions` is only for tests (see tests/helpers/testDb.js).
 * Returns a short description that is safe to log.
 */
async function connectDb(uri, extraOptions = {}) {
  try {
    await mongoose.connect(uri, {
      // Give up after 10 seconds when the cluster cannot be reached (wrong
      // address, IP not allowed in Atlas Network Access, no internet) instead
      // of waiting for the 30-second default.
      serverSelectionTimeoutMS: 10_000,
      ...extraOptions,
    });
  } catch (error) {
    // Re-throw with the credentials removed, so the log never shows the password.
    const safe = new Error(`Could not connect to MongoDB: ${hideCredentials(error.message)}`);
    safe.name = 'DatabaseConnectionError';
    throw safe;
  }

  const { host, name } = mongoose.connection;
  return { host, name };
}

/** Closes the connection pool (on shutdown and at the end of tests). */
async function disconnectDb() {
  await mongoose.disconnect();
}

/**
 * Asks the database to answer a "ping". true when it answers.
 * Used by GET /api/health, which Render calls to see if the API works.
 */
async function pingDb() {
  // readyState 1 means "connected". Without a connection there is nothing to ping.
  if (mongoose.connection.readyState !== 1) return false;
  try {
    await mongoose.connection.db.admin().ping();
    return true;
  } catch {
    return false;
  }
}

module.exports = { connectDb, disconnectDb, pingDb, hideCredentials };
