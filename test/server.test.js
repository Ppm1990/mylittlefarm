const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApplication } = require('../server/server');

async function request(server, route, options = {}) {
  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}${route}`, {
    method: options.method || 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const text = await response.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch (error) {
    body = text;
  }
  return { status: response.status, body, headers: response.headers };
}

test('HTTP API serves the client, config, join, state and commands', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mylittlefarm-http-'));
  const { server, game } = createApplication({ dataFile: path.join(directory, 'world.json') });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    game.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const index = await request(server, '/');
  assert.equal(index.status, 200);
  assert.match(index.body, /MyLittleFarm/);
  assert.ok(index.body.indexOf('/art.js') < index.body.indexOf('/game.js'));
  const art = await request(server, '/art.js');
  assert.equal(art.status, 200);
  assert.match(art.body, /FarmArt/);
  assert.equal(art.headers.get('cache-control'), 'no-cache');
  const config = await request(server, '/api/config');
  assert.equal(config.status, 200);
  assert.equal(config.body.config.world.mapCols, 6);
  assert.equal(config.body.config.world.farmWidth, 32);
  assert.equal(config.body.config.world.farmHeight, 20);
  assert.ok(config.body.config.fields.potatoField);
  assert.ok(config.body.config.fields.cornField);
  const joined = await request(server, '/api/join', { method: 'POST', body: { name: 'HTTP Kind', mode: 'easy' } });
  assert.equal(joined.status, 200);
  assert.equal(joined.body.ok, true);
  assert.ok(joined.body.token);
  const credentials = { playerId: joined.body.playerId, token: joined.body.token };
  const state = await request(server, '/api/state', { method: 'POST', body: credentials });
  assert.equal(state.status, 200);
  assert.equal(state.body.state.me.name, 'HTTP Kind');
  const command = await request(server, '/api/command', {
    method: 'POST',
    body: { ...credentials, command: { type: 'setMode', mode: 'planner' } }
  });
  assert.equal(command.status, 200);
  assert.equal(command.body.state.me.mode, 'planner');
  const health = await request(server, '/api/health');
  assert.equal(health.body.players, 1);
  const missing = await request(server, '/api/not-real');
  assert.equal(missing.status, 404);
});
