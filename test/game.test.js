const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Game, productCount } = require('../server/game');
const { WORLD, WORLD_VERSION, BUILDINGS, FIELDS, ANIMALS, UPGRADES, PRODUCTS, STARTER_KIT, createPlots } = require('../server/catalog');

function fixture() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mylittlefarm-test-'));
  const dataFile = path.join(directory, 'world.json');
  const game = new Game({ dataFile });
  return {
    game,
    dataFile,
    cleanup: () => fs.rmSync(directory, { recursive: true, force: true })
  };
}

function expectError(fn, pattern) {
  assert.throws(fn, error => {
    assert.match(error.message, pattern);
    return true;
  });
}

function putPlayerAtObject(game, player, object) {
  player.x = object.x + object.width / 2;
  player.y = object.y + object.height + 1;
}

test('world has a central market and twenty assignable farms', () => {
  const { game, cleanup } = fixture();
  try {
    const assignable = game.world.plots.filter(plot => !plot.isMarket);
    assert.equal(assignable.length, 20);
    assert.equal(game.world.plots.filter(plot => plot.isMarket).length, 4);
    assert.equal(WORLD.market.name, 'Gemeinschaftsmarkt');
    assert.equal(WORLD.farmWidth * WORLD.farmHeight, 640);
    assert.equal(WORLD.version, WORLD_VERSION);
    assert.equal(WORLD_VERSION, 2);
    assert.ok(FIELDS.potatoField);
    assert.ok(FIELDS.strawberryField);
    const player = game.join({ name: 'Alpha' });
    assert.equal(game.world.farms[player.farmId].plotId, assignable[0].id);
    assert.equal(game.snapshot(player).me.coins, 80);
    assert.equal(game.world.objects.filter(object => object.ownerId === player.id).length, STARTER_KIT.objects.length);
    assert.equal(game.snapshot(player).players[0].token, undefined);
  } finally {
    cleanup();
  }
});

test('players receive different farms and sessions resume without changing mode', () => {
  const { game, cleanup } = fixture();
  try {
    const alpha = game.join({ name: 'Alpha', mode: 'planner' });
    const beta = game.join({ name: 'Beta', mode: 'easy' });
    assert.notEqual(alpha.farmId, beta.farmId);
    const resumed = game.join({ playerId: alpha.id, token: alpha.token });
    assert.equal(resumed.id, alpha.id);
    assert.equal(resumed.mode, 'planner');
    assert.equal(game.snapshot(beta).me.mode, 'easy');
    expectError(() => game.join({ playerId: alpha.id, token: 'wrong-token' }), /Anmeldung|anmeld/);
  } finally {
    cleanup();
  }
});

test('grid placement enforces footprints, ownership, funds and collisions', () => {
  const { game, cleanup } = fixture();
  try {
    const player = game.join({ name: 'Builder' });
    const farm = game.getFarm(player);
    player.x = farm.x + 10;
    player.y = farm.y + 8;
    const before = player.coins;
    const result = game.command(player.id, player.token, { type: 'build', buildType: 'flowers', x: farm.x + 8, y: farm.y + 7 });
    assert.equal(result.ok, true);
    assert.equal(player.coins, before - BUILDINGS.flowers.cost);
    const placed = game.getObject(result.objectId);
    assert.equal(placed.x, farm.x + 8);
    assert.equal(placed.y, farm.y + 7);
    expectError(() => game.command(player.id, player.token, { type: 'build', buildType: 'tree', x: farm.x + 8, y: farm.y + 7 }), /kein Platz/);
    expectError(() => game.command(player.id, player.token, { type: 'build', buildType: 'house', x: farm.x - 1, y: farm.y }), /kein Platz/);
    expectError(() => game.command(player.id, player.token, { type: 'build', buildType: 'house', x: farm.x + 8, y: farm.y + 7 }), /fehlen|kein Platz/);
    player.x = farm.x - 5;
    expectError(() => game.command(player.id, player.token, { type: 'build', buildType: 'flowers', x: farm.x + 8, y: farm.y + 8 }), /eigenen Hof/);
  } finally {
    cleanup();
  }
});

test('visitors can feed and pet nearby animals but cannot build or harvest', () => {
  const { game, cleanup } = fixture();
  try {
    const owner = game.join({ name: 'Owner' });
    const visitor = game.join({ name: 'Visitor' });
    const animal = game.world.objects.find(object => object.ownerId === owner.id && object.kind === 'animal');
    putPlayerAtObject(game, visitor, animal);
    const happiness = animal.happiness;
    game.command(visitor.id, visitor.token, { type: 'care', objectId: animal.id, care: 'pet' });
    assert.ok(animal.happiness > happiness);
    expectError(() => game.command(visitor.id, visitor.token, { type: 'care', objectId: animal.id, care: 'clean' }), /Besucher/);
    expectError(() => game.command(visitor.id, visitor.token, { type: 'collect', objectId: animal.id }), /gehört nicht/);
    expectError(() => game.command(visitor.id, visitor.token, { type: 'build', buildType: 'flowers', x: animal.x, y: animal.y }), /eigenen Hof|kein Platz/);
    visitor.x = 0;
    visitor.y = 0;
    expectError(() => game.command(visitor.id, visitor.token, { type: 'care', objectId: animal.id, care: 'pet' }), /näher/);
  } finally {
    cleanup();
  }
});

test('animals produce over time and collection respects basket overflow storage', () => {
  const { game, cleanup } = fixture();
  try {
    const player = game.join({ name: 'Farmer' });
    const animal = game.world.objects.find(object => object.ownerId === player.id && object.type === 'chicken');
    putPlayerAtObject(game, player, animal);
    animal.readyProducts = 0;
    animal.productionProgress = 0;
    animal.hunger = 100;
    animal.thirst = 100;
    animal.happiness = 100;
    animal.cleanliness = 100;
    for (let index = 0; index < 400; index += 1) game.tick(0.1);
    assert.ok(animal.readyProducts > 0);
    player.basket = Object.fromEntries(Object.keys(PRODUCTS).map(key => [key, 0]));
    player.storage = Object.fromEntries(Object.keys(PRODUCTS).map(key => [key, 0]));
    player.basket.egg = 12;
    animal.readyProducts = 1;
    const result = game.command(player.id, player.token, { type: 'collect', objectId: animal.id });
    assert.equal(result.stored.overflow, 1);
    assert.equal(player.storage.egg, 1);
    assert.equal(productCount(player.basket), 12);
  } finally {
    cleanup();
  }
});

test('fields grow, water speeds growth and harvest enters inventory', () => {
  const { game, cleanup } = fixture();
  try {
    const player = game.join({ name: 'Gardener' });
    const field = game.world.objects.find(object => object.ownerId === player.id && object.type === 'field');
    putPlayerAtObject(game, player, field);
    field.crop = { type: 'carrot', growth: 0.99, wateredUntil: game.world.elapsed + 45, ready: false };
    game.tick(1);
    assert.equal(field.crop.ready, true);
    const result = game.command(player.id, player.token, { type: 'harvest', objectId: field.id });
    assert.equal(result.ok, true);
    assert.equal(player.basket.carrot, 3);
    assert.equal(field.crop, null);
    game.command(player.id, player.token, { type: 'plant', objectId: field.id });
    assert.equal(field.crop.type, 'carrot');
    game.command(player.id, player.token, { type: 'water', objectId: field.id });
    assert.ok(field.crop.wateredUntil > game.world.elapsed);
  } finally {
    cleanup();
  }
});

test('every field catalog entry plants and harvests its own crop and yield', () => {
  const { game, cleanup } = fixture();
  try {
    const player = game.join({ name: 'CropTester' });
    const farm = game.getFarm(player);
    player.coins = 1000;
    for (const [type, definition] of Object.entries(FIELDS)) {
      const field = game.addObject(farm.id, type, farm.x + 1, farm.y + 1, true);
      putPlayerAtObject(game, player, field);
      field.crop = { type: definition.crop, growth: 1, wateredUntil: 0, ready: true };
      const harvest = game.command(player.id, player.token, { type: 'harvest', objectId: field.id });
      assert.equal(harvest.ok, true);
      assert.equal(player.basket[definition.crop], definition.yield);
      const beforePlanting = player.coins;
      game.command(player.id, player.token, { type: 'plant', objectId: field.id });
      assert.equal(field.crop.type, definition.crop);
      assert.equal(player.coins, beforePlanting - definition.seedCost);
      player.basket[definition.crop] = 0;
    }
  } finally {
    cleanup();
  }
});

test('version 1 saves migrate to the larger world without losing player progress', () => {
  const { dataFile, cleanup } = fixture();
  try {
    const plots = createPlots().map(plot => ({
      ...plot,
      x: 4 + plot.col * 24,
      y: 4 + plot.row * 20,
      width: 20,
      height: 16
    }));
    const legacy = {
      version: 1,
      createdAt: 1,
      elapsed: 42,
      nextPlayerNumber: 2,
      nextObjectNumber: 3,
      players: {
        p1: {
          id: 'p1', token: 'token', name: 'Alt', color: '#e76f51', mode: 'planner', farmId: 'farm-p1',
          x: 14, y: 12, input: { x: 0, y: 0 }, lastInputAt: 0, lastSeen: Date.now(), createdAt: 1,
          coins: 123, basket: { egg: 2 }, storage: { carrot: 1 }, upgrades: ['wheelbarrow'], ridingTractor: false, ledger: []
        }
      },
      farms: {
        'farm-p1': { id: 'farm-p1', plotId: 'plot-0-0', ownerId: 'p1', name: 'Hof von Alt', x: 4, y: 4, width: 20, height: 16, createdAt: 1 }
      },
      objects: [
        { id: 'o1', farmId: 'farm-p1', ownerId: 'p1', type: 'house', kind: 'building', x: 6, y: 6, width: 4, height: 3, solid: true, paid: 120, createdAt: 1 },
        { id: 'o2', farmId: 'farm-p1', ownerId: 'p1', type: 'field', kind: 'building', x: 8, y: 14, width: 3, height: 2, solid: false, paid: 25, crop: { type: 'carrot', growth: 0.4, wateredUntil: 0, ready: false }, createdAt: 1 }
      ],
      plots
    };
    fs.writeFileSync(dataFile, JSON.stringify(legacy));
    const loaded = new Game({ dataFile });
    const farm = loaded.world.farms['farm-p1'];
    const player = loaded.world.players.p1;
    assert.equal(loaded.world.version, WORLD_VERSION);
    assert.equal(farm.width, 32);
    assert.equal(farm.height, 20);
    assert.equal(player.coins, 123);
    assert.equal(player.basket.egg, 2);
    assert.equal(player.basket.potato, 0);
    assert.equal(player.storage.carrot, 1);
    assert.equal(player.x, 20);
    assert.equal(player.y, 14);
    assert.equal(loaded.world.objects.length, 2);
    assert.ok(loaded.world.objects.every(object => object.x >= farm.x && object.x + object.width <= farm.x + farm.width && object.y >= farm.y && object.y + object.height <= farm.y + farm.height));
    assert.equal(JSON.parse(fs.readFileSync(dataFile, 'utf8')).version, WORLD_VERSION);
  } finally {
    cleanup();
  }
});

test('market sells at fixed prices only nearby and upgrades enable tractor', () => {
  const { game, cleanup } = fixture();
  try {
    const player = game.join({ name: 'Trader' });
    player.basket.egg = 2;
    expectError(() => game.command(player.id, player.token, { type: 'sell', scope: 'basket' }), /Markt/);
    player.x = WORLD.market.x + 2;
    player.y = WORLD.market.y + 2;
    const before = player.coins;
    const sale = game.command(player.id, player.token, { type: 'sell', scope: 'basket' });
    assert.equal(sale.earned, 2 * PRODUCTS.egg.price);
    assert.equal(player.coins, before + sale.earned);
    assert.equal(player.basket.egg, 0);
    player.coins = 1000;
    game.command(player.id, player.token, { type: 'buyUpgrade', upgrade: 'wheelbarrow' });
    assert.equal(game.getCapacity(player), UPGRADES.wheelbarrow.capacity);
    game.command(player.id, player.token, { type: 'buyUpgrade', upgrade: 'tractor' });
    assert.equal(game.getCapacity(player), UPGRADES.tractor.capacity);
    game.command(player.id, player.token, { type: 'toggleTractor' });
    assert.equal(player.ridingTractor, true);
    const startX = player.x;
    game.command(player.id, player.token, { type: 'move', x: 1, y: 0 });
    game.tick(0.5);
    assert.ok(player.x - startX > 2);
  } finally {
    cleanup();
  }
});

test('world persists players, objects, money and elapsed time', () => {
  const { game, dataFile, cleanup } = fixture();
  try {
    const player = game.join({ name: 'Persistent' });
    player.coins = 123;
    game.world.elapsed = 42;
    game.save();
    const loaded = new Game({ dataFile });
    assert.equal(loaded.world.players[player.id].coins, 123);
    assert.equal(loaded.world.elapsed, 42);
    assert.equal(loaded.world.objects.length, game.world.objects.length);
    assert.equal(loaded.snapshot(player.id).me.name, 'Persistent');
  } finally {
    cleanup();
  }
});
