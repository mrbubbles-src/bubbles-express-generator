import { existsSync } from 'node:fs';
import mongoose from 'mongoose';

export async function connectDatabase() {
  if (existsSync('.env')) process.loadEnvFile();
  const url = process.env.MONGO_DB_URI;
  if (!url) throw new Error('Set MONGO_DB_URI in .env to connect to MongoDB.');

  await mongoose.connect(url, { serverSelectionTimeoutMS: 5000 });
}
