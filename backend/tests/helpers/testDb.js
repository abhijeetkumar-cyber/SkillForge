/**
 * An in-memory MongoDB for tests (mongodb-memory-server).
 *
 * Each test file starts a real MongoDB process that keeps its data in memory
 * and disappears when the file ends. Tests can create, change and delete data
 * freely, and they never touch Atlas.
 *
 * It is a one-node "replica set" (MongoMemoryReplSet), not a single server,
 * because MongoDB transactions need a replica set. Phase 2 uses transactions
 * (accept an invite), and Atlas is a replica set too, so tests match production.
 */

const os = require('node:os');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { connectDb, disconnectDb } = require('../../src/config/db');
const { syncAllIndexes } = require('../../src/models');

let replSet;

/** Starts the in-memory database and connects Mongoose to it. Call in beforeAll. */
async function startTestDb() {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  // Jest workaround: the MongoDB driver (v7) loads Node's `os` module with a
  // dynamic import(), which Jest's test sandbox does not allow. Without `os`
  // the driver's first message to MongoDB lacks its "driver" section and the
  // server refuses it ("Missing required sub-document 'driver'"). Handing the
  // driver the `os` module directly avoids the import. Only tests need this;
  // the real server runs in plain Node.js, where import() works.
  await connectDb(replSet.getUri('skillforge-test'), { runtimeAdapters: { os } });
  // Build every collection and index now, so unique rules apply from the first test.
  await syncAllIndexes();
}

/** Deletes every document in every collection. Call in beforeEach for a clean start. */
async function clearTestDb() {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

/** Disconnects and stops the in-memory database. Call in afterAll. */
async function stopTestDb() {
  await disconnectDb();
  if (replSet) await replSet.stop();
}

module.exports = { startTestDb, clearTestDb, stopTestDb };
