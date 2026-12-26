import bcrypt from 'bcrypt';
import cookieParser from 'cookie-parser';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';

import { findUser, insertUser } from '../db/users.{{ext}}';
import { endSession, readSession, startSession } from '../lib/session.{{ext}}';

const login = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  // bcrypt accepts at most 72 UTF-8 bytes. Never trim or silently truncate a password.
  password: z
    .string()
    .min(8)
    .refine((value) => Buffer.byteLength(value) <= 72, 'Password exceeds 72 bytes'),
});
const registration = login.extend({
  username: z.string().regex(/^[a-zA-Z0-9]{3,30}$/, 'Use 3–30 letters or digits'),
});

const attempts = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler(req, res) {
    res.status(429).json({ statusCode: 429, message: 'Too many attempts', requestId: req.id });
  },
});

/** Mount at /users for cookie-based registration, login and session management. */
export const users = Router();
users.use(cookieParser());

users.post('/register', attempts, async (req, res) => {
  const { username, email, password } = registration.parse(req.body);
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await insertUser({ username, email, passwordHash });
  if (!user) {
    res
      .status(409)
      .json({ statusCode: 409, message: 'Username or email already in use', requestId: req.id });
    return;
  }
  startSession(res, user);
  res.status(201).json({ message: 'User created successfully' });
});

users.post('/login', attempts, async (req, res) => {
  const { email, password } = login.parse(req.body);
  if (readSession(req)) {
    res.status(409).json({ statusCode: 409, message: 'Already authenticated', requestId: req.id });
    return;
  }

  const user = await findUser(email);
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    res
      .status(401)
      .json({ statusCode: 401, message: 'Invalid email or password', requestId: req.id });
    return;
  }
  startSession(res, user);
  res.json({ message: 'Login successful' });
});

users.get('/me', (req, res) => {
  const user = readSession(req);
  if (!user) {
    endSession(res);
    res.status(401).json({ statusCode: 401, message: 'Sign in required', requestId: req.id });
    return;
  }
  res.json(user);
});

users.post('/logout', (_req, res) => {
  endSession(res);
  res.sendStatus(204);
});
