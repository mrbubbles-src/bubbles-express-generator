import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

vi.stubEnv('NODE_ENV', 'test');
vi.stubEnv('CORS_ORIGIN', 'https://client.example');
// {{#pg}}
vi.stubEnv('DATABASE_URL', 'postgres://localhost/test');
// {{/pg}}
// {{#mongo}}
vi.stubEnv('MONGO_DB_URI', 'mongodb://127.0.0.1/test');
// {{/mongo}}
// {{#auth}}
vi.stubEnv('JWT_SECRET', 'test-only-secret-for-supertest-requests');
const accounts = vi.hoisted(() => ({ findUser: vi.fn(), insertUser: vi.fn() }));
vi.mock('../src/db/users.{{ext}}', () => accounts);
// {{/auth}}
// {{#db}}

const pingDatabase = vi.hoisted(() => vi.fn());
vi.mock('../src/db/index.{{ext}}', () => ({ pingDatabase }));
// {{/db}}

const { app } = await import('../src/app.{{ext}}');

describe('HTTP API', () => {
  it('serves liveness independently of readiness and assigns request IDs', async () => {
    const response = await request(app).get('/health').expect(200);
    expect(response.body).toEqual({ status: 'ok' });
    expect(response.headers['x-request-id']).toBeTruthy();
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('reports readiness', async () => {
    await request(app).get('/ready').expect(200, { status: 'ready' });
  });
// {{#db}}

  it('returns 503 without leaking database errors', async () => {
    pingDatabase.mockRejectedValueOnce(new Error('private database details'));
    await request(app).get('/ready').expect(503, { status: 'not_ready' });
    await request(app).get('/health').expect(200);
  });
// {{/db}}

  it('allows configured origins only', async () => {
    const allowed = await request(app).get('/health').set('Origin', 'https://client.example');
    const other = await request(app).get('/health').set('Origin', 'https://other.example');
    expect(allowed.headers['access-control-allow-origin']).toBe('https://client.example');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('returns traceable JSON for missing routes and invalid JSON', async () => {
    const missing = await request(app).get('/unknown').expect(404);
    expect(missing.body.requestId).toBe(missing.headers['x-request-id']);

    const invalid = await request(app).post('/').type('json').send('{').expect(400);
    expect(invalid.body).toMatchObject({ statusCode: 400, message: 'Bad Request' });
  });
// {{#auth}}

  it('checks credentials before querying the database', async () => {
    const response = await request(app).post('/users/register').send({ username: 'a' });
    expect(response.status).toBe(422);
    expect(response.body.fields).toContainEqual(expect.objectContaining({ field: 'password' }));
    expect(accounts.insertUser).not.toHaveBeenCalled();
  });

  it('keeps internal failures out of the login response', async () => {
    accounts.findUser.mockRejectedValueOnce(new Error('private database details'));
    const response = await request(app)
      .post('/users/login')
      .send({ email: 'dev@example.com', password: 'a test password' })
      .expect(500);
    expect(response.body).toEqual({
      statusCode: 500,
      message: 'Internal Server Error',
      requestId: response.headers['x-request-id'],
    });
  });

  it('returns only public session fields and clears the browser cookie on logout', async () => {
    const client = request.agent(app);
    const user = { id: '1', username: 'orbit' };
    accounts.insertUser.mockResolvedValueOnce({ ...user, passwordHash: 'private' });

    await client.get('/users/me').set('Cookie', 'token=invalid').expect(401);
    const response = await client
      .post('/users/register')
      .send({ username: user.username, email: 'dev@example.com', password: 'a test password' })
      .expect(201);
    expect(response.headers['set-cookie']?.[0]).toContain('HttpOnly');
    await client.get('/users/me').expect(200, user);
    await client.post('/users/logout').expect(204);
    await client.get('/users/me').expect(401);
  });
// {{/auth}}
});
