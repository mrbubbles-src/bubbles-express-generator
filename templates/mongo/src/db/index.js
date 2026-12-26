import mongoose from 'mongoose';

import { env } from '../config/env.{{ext}}';
// {{#auth}}
import { User } from './users.{{ext}}';
// {{/auth}}

/** Connect before listening so requests never wait on Mongoose's command buffer. */
export async function connectDatabase() {
  await mongoose.connect(env.MONGO_DB_URI, { serverSelectionTimeoutMS: 5000 });
// {{#auth}}
  await User.init();
// {{/auth}}
}

/** Check the live connection for readiness probes without reconnecting on every request. */
export async function pingDatabase() {
  const { db, readyState } = mongoose.connection;
  if (!db || readyState !== 1) throw new Error('MongoDB is unavailable');
  await db.admin().ping({ timeoutMS: 3000 });
}

/** Release the default connection after the last in-flight request. */
export async function closeDatabase() {
  await mongoose.disconnect();
}
