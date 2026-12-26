import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';

import { env } from '../config/env.ts';

const session = z.object({ id: z.string(), username: z.string() });
const lifetime = 7 * 24 * 60 * 60;
const cookie = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
} as const;

/** Sign only public identity fields and set a cookie that expires with the token. */
export function startSession(res: Response, user: z.infer<typeof session>) {
  const token = jwt.sign(session.parse(user), env.JWT_SECRET, { expiresIn: lifetime });
  res.cookie('token', token, { ...cookie, maxAge: lifetime * 1000 });
}

/** Read the verified session identity, treating missing or expired cookies as signed out. */
export function readSession(req: Request) {
  const token = req.cookies?.token;
  if (typeof token !== 'string') return null;
  try {
    return session.parse(jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] }));
  } catch {
    return null;
  }
}

/** Clear the browser cookie using the same scope as sign-in. */
export function endSession(res: Response) {
  res.clearCookie('token', cookie);
}
