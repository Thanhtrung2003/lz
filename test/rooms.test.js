const test = require('node:test');
const assert = require('node:assert/strict');
const { randomInt, randomUUID } = require('node:crypto');
const { createHub } = require('../rooms.cjs');

function game() {
  const hub = createHub(true, randomInt, randomUUID);
  const connect = () => {
    const messages = [];
    const client = hub.connect(text => messages.push(JSON.parse(text)), () => {});
    return {
      client, messages,
      send: (type, data = {}) => hub.handleMessage(client, { type, ...data }),
      last: () => messages.at(-1),
    };
  };
  const host = connect();
  const guest = connect();
  host.send('create_room');
  const { room: { code }, resumeKey } = host.last();
  guest.send('join_room', { code });
  host.send('start_game');
  return { hub, connect, host, guest, code, resumeKey };
}

test('resuming restores the host and relays both directions in the original run', () => {
  const { hub, connect, host, guest, code, resumeKey } = game();
  const seed = guest.last().room.seed;
  hub.cleanupClient(host.client);
  assert.equal(guest.last().room.players[0].offline, true);
  const resumed = connect();
  resumed.send('resume_room', { code, resumeKey });
  assert.equal(resumed.last().type, 'room_resumed');
  assert.equal(resumed.last().selfId, host.client.id);
  assert.equal(resumed.last().room.hostId, host.client.id);
  assert.equal(resumed.last().room.seed, seed);
  assert.equal(guest.last().room.players[0].offline, false);
  for (const [from, to] of [[resumed, guest], [guest, resumed]]) {
    const update = { event: 'player_state', seed, data: { x: 5, y: 10 } };
    from.send('relay', update);
    assert.deepEqual(to.last(), { type: 'relay', fromId: from.client.id, ...update });
  }
});

test('late events from the replaced transport and old map cannot move a player', () => {
  const { hub, connect, host, guest, code, resumeKey } = game();
  const resumed = connect();
  resumed.send('resume_room', { code, resumeKey });
  const count = guest.messages.length;
  host.send('relay', { event: 'player_state', data: { x: 9 } });
  hub.cleanupClient(host.client);
  resumed.send('relay', { event: 'player_state', seed: -1, data: { x: 7 } });
  assert.equal(guest.messages.length, count);
  assert.equal(hub.clients.get(host.client.id), resumed.client);
  guest.send('leave_room');
  assert.equal(resumed.last().room.players.length, 1);
});

test('room snapshots keep reconnect keys private and an expired host returns guests to lobby', t => {
  const { hub, host, guest, resumeKey } = game();
  assert.ok(!JSON.stringify(guest.messages).includes(resumeKey));
  t.mock.timers.enable({ apis: ['setTimeout'] });
  hub.cleanupClient(host.client);
  t.mock.timers.tick(25001);
  assert.equal(guest.last().type, 'returned_lobby');
  assert.equal(guest.last().room.hostId, guest.client.id);
  assert.equal(guest.last().room.players.length, 1);
});
