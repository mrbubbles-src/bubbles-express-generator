import { model, mongo, Schema } from 'mongoose';

const schema = new Schema(
  {
    username: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true, select: false },
  },
  { timestamps: true, bufferCommands: false },
);

/** Initialize unique indexes at startup, before accepting signups. */
export const User = model('User', schema);

/** Insert a validated account. Concurrent attempts to claim the same username or email return undefined. */
export async function insertUser(values: {
  username: string;
  email: string;
  passwordHash: string;
}) {
  try {
    const user = await User.create(values);
    return { id: user._id.toString(), username: user.username };
  } catch (error) {
    if (error instanceof mongo.MongoServerError && error.code === 11000) return undefined;
    throw error;
  }
}

/** Fetch a normalized email's login credentials, opting in to the normally hidden password hash. */
export async function findUser(email: string) {
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) return undefined;
  return { id: user._id.toString(), username: user.username, passwordHash: user.passwordHash };
}
