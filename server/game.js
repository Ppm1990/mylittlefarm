const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const {
  WORLD,
  WORLD_VERSION,
  PRODUCTS,
  ANIMALS,
  BUILDINGS,
  FIELDS,
  UPGRADES,
  STARTER_KIT,
  CARE,
  SEASONS,
  createPlots,
  getDefinition
} = require('./catalog');

const PLAYER_COLORS = ['#e76f51', '#2a9d8f', '#457b9d', '#9b5de5', '#f15bb5', '#00bbf9', '#ef8354', '#606c38'];
const MODES = new Set(['easy', 'planner']);

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function overlap(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function cleanName(value) {
  return String(value || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);
}

function emptyProducts() {
  return Object.fromEntries(Object.keys(PRODUCTS).map(key => [key, 0]));
}

function normalizeProducts(products) {
  return { ...emptyProducts(), ...(products || {}) };
}

function legacyPlots() {
  const plots = [];
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 6; col += 1) {
      plots.push({
        id: `plot-${col}-${row}`,
        col,
        row,
        x: 4 + col * 24,
        y: 4 + row * 20,
        width: 20,
        height: 16,
        isMarket: col >= 2 && col <= 3 && row >= 1 && row <= 2
      });
    }
  }
  return plots;
}

function migrateLegacyWorld(legacy) {
  const oldPlots = Array.isArray(legacy.plots) && legacy.plots.length ? legacy.plots : legacyPlots();
  const plots = createPlots();
  const oldPlotById = new Map(oldPlots.map(plot => [plot.id, plot]));
  const newPlotById = new Map(plots.map(plot => [plot.id, plot]));
  const farms = {};
  const transitions = new Map();
  for (const [farmId, farm] of Object.entries(legacy.farms || {})) {
    const oldPlot = oldPlotById.get(farm.plotId);
    const newPlot = newPlotById.get(farm.plotId) || plots.find(plot => oldPlot && plot.col === oldPlot.col && plot.row === oldPlot.row);
    const oldX = oldPlot ? oldPlot.x : farm.x;
    const oldY = oldPlot ? oldPlot.y : farm.y;
    const oldWidth = oldPlot ? oldPlot.width : 20;
    const oldHeight = oldPlot ? oldPlot.height : 16;
    const newX = newPlot ? newPlot.x : farm.x;
    const newY = newPlot ? newPlot.y : farm.y;
    const newWidth = newPlot ? newPlot.width : WORLD.farmWidth;
    const newHeight = newPlot ? newPlot.height : WORLD.farmHeight;
    farms[farmId] = { ...farm, x: newX, y: newY, width: newWidth, height: newHeight };
    transitions.set(farmId, { oldX, oldY, oldWidth, oldHeight, newX, newY, newWidth, newHeight });
  }
  const objects = (legacy.objects || []).map(object => {
    const transition = transitions.get(object.farmId);
    if (!transition) return { ...object };
    const relativeX = (object.x - transition.oldX) / transition.oldWidth;
    const relativeY = (object.y - transition.oldY) / transition.oldHeight;
    const x = transition.newX + relativeX * transition.newWidth;
    const y = transition.newY + relativeY * transition.newHeight;
    return {
      ...object,
      x: Math.round(clamp(x, transition.newX, transition.newX + transition.newWidth - object.width)),
      y: Math.round(clamp(y, transition.newY, transition.newY + transition.newHeight - object.height))
    };
  });
  const players = {};
  for (const [playerId, player] of Object.entries(legacy.players || {})) {
    const oldPlot = oldPlots.find(plot => player.x >= plot.x && player.x <= plot.x + plot.width && player.y >= plot.y && player.y <= plot.y + plot.height);
    const newPlot = oldPlot ? newPlotById.get(oldPlot.id) : null;
    const x = newPlot ? newPlot.x + ((player.x - oldPlot.x) / oldPlot.width) * newPlot.width : (player.x / 148) * WORLD.width;
    const y = newPlot ? newPlot.y + ((player.y - oldPlot.y) / oldPlot.height) * newPlot.height : (player.y / 84) * WORLD.height;
    players[playerId] = {
      ...player,
      x: clamp(x, 1, WORLD.width - 1),
      y: clamp(y, 1, WORLD.height - 1),
      basket: normalizeProducts(player.basket),
      storage: normalizeProducts(player.storage),
      upgrades: Array.isArray(player.upgrades) ? player.upgrades : [],
      ledger: Array.isArray(player.ledger) ? player.ledger : []
    };
  }
  return {
    ...legacy,
    version: WORLD_VERSION,
    players,
    farms,
    objects,
    plots
  };
}

function productCount(products) {
  return Object.values(products || {}).reduce((sum, value) => sum + Number(value || 0), 0);
}

class Game {
  constructor(options = {}) {
    this.dataFile = options.dataFile || path.join(__dirname, '..', 'data', 'world.json');
    this.lastSaveAt = 0;
    this.needsMigrationSave = false;
    this.world = this.load() || this.createWorld();
    if (this.needsMigrationSave) {
      for (const player of Object.values(this.world.players)) {
        const safe = this.findSafePosition(player.x, player.y);
        player.x = safe.x;
        player.y = safe.y;
      }
      this.save();
    }
  }

  createWorld() {
    return {
      version: WORLD_VERSION,
      createdAt: Date.now(),
      elapsed: 0,
      nextPlayerNumber: 1,
      nextObjectNumber: 1,
      players: {},
      farms: {},
      objects: [],
      plots: createPlots()
    };
  }

  load() {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.dataFile, 'utf8'));
      if (![1, WORLD_VERSION].includes(parsed.version) || !parsed.players || !parsed.farms || !Array.isArray(parsed.objects)) {
        return null;
      }
      if (parsed.version === 1) {
        this.needsMigrationSave = true;
        return migrateLegacyWorld(parsed);
      }
      return parsed;
    } catch (error) {
      if (error.code !== 'ENOENT') {
        console.error('Spielstand konnte nicht gelesen werden:', error.message);
      }
      return null;
    }
  }

  save() {
    const directory = path.dirname(this.dataFile);
    fs.mkdirSync(directory, { recursive: true });
    const temporary = `${this.dataFile}.${process.pid}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(this.world));
    fs.renameSync(temporary, this.dataFile);
    this.lastSaveAt = Date.now();
  }

  close() {
    this.save();
  }

  config() {
    return {
      world: WORLD,
      products: PRODUCTS,
      animals: ANIMALS,
      buildings: BUILDINGS,
      fields: FIELDS,
      upgrades: UPGRADES,
      care: CARE,
      seasons: SEASONS,
      starterCapacity: STARTER_KIT.capacity,
      modes: [
        { id: 'easy', name: 'Einfach', icon: '🧒', description: 'Große Symbole und direkte Aktionen' },
        { id: 'planner', name: 'Planer', icon: '📊', description: 'Zusätzlich Kassenbuch, Zahlen und Preise' }
      ]
    };
  }

  authenticate(playerId, token) {
    const player = this.world.players[playerId];
    if (!player || typeof token !== 'string' || token.length !== player.token.length) {
      const error = new Error('Die Anmeldung ist ungültig. Bitte melde dich zuerst an.');
      error.status = 401;
      throw error;
    }
    const expected = Buffer.from(player.token);
    const received = Buffer.from(token);
    if (!crypto.timingSafeEqual(expected, received)) {
      const error = new Error('Die Anmeldung ist abgelaufen. Bitte starte neu.');
      error.status = 401;
      throw error;
    }
    player.lastSeen = Date.now();
    return player;
  }

  uniqueName(requested) {
    const base = cleanName(requested) || 'Farmkind';
    const names = new Set(Object.values(this.world.players).map(player => player.name));
    if (!names.has(base)) {
      return base;
    }
    let suffix = 2;
    while (names.has(`${base} ${suffix}`.slice(0, 16))) {
      suffix += 1;
    }
    return `${base} ${suffix}`.slice(0, 16);
  }

  join(options = {}) {
    if (options.playerId && options.token) {
      const existing = this.authenticate(options.playerId, options.token);
      if (options.mode && MODES.has(options.mode)) {
        existing.mode = options.mode;
      }
      this.save();
      return existing;
    }
    const occupied = new Set(Object.values(this.world.farms).map(farm => farm.plotId));
    const plot = this.world.plots.find(candidate => !candidate.isMarket && !occupied.has(candidate.id));
    if (!plot) {
      const error = new Error('Alle Farmparzellen sind vergeben. Bitte später wiederkommen.');
      error.status = 409;
      throw error;
    }
    const id = `p${this.world.nextPlayerNumber++}`;
    const name = this.uniqueName(options.name);
    const farmId = `farm-${id}`;
    const player = {
      id,
      token: crypto.randomUUID(),
      name,
      color: PLAYER_COLORS[(this.world.nextPlayerNumber - 2) % PLAYER_COLORS.length],
      mode: MODES.has(options.mode) ? options.mode : 'easy',
      farmId,
      x: plot.x + plot.width / 2,
      y: plot.y + plot.height / 2,
      input: { x: 0, y: 0 },
      lastInputAt: 0,
      lastSeen: Date.now(),
      createdAt: Date.now(),
      coins: STARTER_KIT.coins,
      basket: emptyProducts(),
      storage: emptyProducts(),
      upgrades: [],
      ridingTractor: false,
      ledger: [{ id: crypto.randomUUID(), text: 'Startkapital', amount: STARTER_KIT.coins, at: Date.now() }]
    };
    this.world.players[id] = player;
    this.world.farms[farmId] = {
      id: farmId,
      plotId: plot.id,
      ownerId: id,
      name: `Hof von ${name}`,
      x: plot.x,
      y: plot.y,
      width: plot.width,
      height: plot.height,
      createdAt: Date.now()
    };
    for (const starter of STARTER_KIT.objects) {
      this.addObject(farmId, starter.type, plot.x + starter.dx, plot.y + starter.dy, true);
    }
    const safeSpawn = this.findSafePosition(player.x, player.y);
    player.x = safeSpawn.x;
    player.y = safeSpawn.y;
    const firstChicken = this.world.objects.find(object => object.farmId === farmId && object.type === 'chicken');
    if (firstChicken) {
      firstChicken.readyProducts = 1;
    }
    for (const starterField of this.world.objects.filter(object => object.farmId === farmId && FIELDS[object.type])) {
      const definition = FIELDS[starterField.type];
      starterField.crop = { type: definition.crop, growth: 0.3, wateredUntil: 0, ready: false };
    }
    this.save();
    return player;
  }

  addObject(farmId, type, x, y, starter = false) {
    const animal = ANIMALS[type];
    const definition = getDefinition(type);
    if (!definition) {
      throw new Error('Unbekanntes Objekt.');
    }
    const object = {
      id: `o${this.world.nextObjectNumber++}`,
      farmId,
      ownerId: this.world.farms[farmId].ownerId,
      type,
      kind: animal ? 'animal' : 'building',
      x,
      y,
      width: animal ? 1 : definition.width,
      height: animal ? 1 : definition.height,
      solid: animal ? false : Boolean(definition.solid),
      paid: starter ? 0 : definition.cost,
      createdAt: Date.now()
    };
    if (animal) {
      object.hunger = 88;
      object.thirst = 88;
      object.happiness = 82;
      object.cleanliness = 90;
      object.productionProgress = 0;
      object.readyProducts = 0;
      object.careCount = 0;
    }
    if (FIELDS[type]) {
      object.crop = null;
    }
    this.world.objects.push(object);
    return object;
  }

  getFarm(player) {
    return this.world.farms[player.farmId];
  }

  getObject(objectId) {
    return this.world.objects.find(object => object.id === objectId);
  }

  getCapacity(player) {
    return player.upgrades.reduce((capacity, upgrade) => {
      return Math.max(capacity, UPGRADES[upgrade] ? UPGRADES[upgrade].capacity : 0);
    }, STARTER_KIT.capacity);
  }

  nearMarket(player) {
    const market = WORLD.market;
    return player.x >= market.x - 3 && player.x <= market.x + market.width + 3 &&
      player.y >= market.y - 3 && player.y <= market.y + market.height + 3;
  }

  marketDistance(player) {
    const market = WORLD.market;
    const centerX = market.x + market.width / 2;
    const centerY = market.y + market.height / 2;
    return Math.round(Math.hypot(player.x - centerX, player.y - centerY));
  }

  insideFarm(player, farm) {
    return player.x >= farm.x && player.x <= farm.x + farm.width && player.y >= farm.y && player.y <= farm.y + farm.height;
  }

  nearObject(player, object, distance = 2.5) {
    const centerX = object.x + object.width / 2;
    const centerY = object.y + object.height / 2;
    return Math.hypot(player.x - centerX, player.y - centerY) <= distance + Math.max(object.width, object.height) / 2;
  }

  requireInsideOwnFarm(player) {
    const farm = this.getFarm(player);
    if (!this.insideFarm(player, farm)) {
      const error = new Error('Geh zuerst auf deinen eigenen Hof.');
      error.status = 409;
      throw error;
    }
    return farm;
  }

  requireNearObject(player, object) {
    if (!this.nearObject(player, object)) {
      const error = new Error('Lauf näher heran, um das zu benutzen.');
      error.status = 409;
      throw error;
    }
    return object;
  }

  canPlace(farm, type, x, y, ignoreId = null) {
    const animal = ANIMALS[type];
    const definition = getDefinition(type);
    if (!definition || !Number.isInteger(x) || !Number.isInteger(y)) {
      return false;
    }
    const width = animal ? 1 : definition.width;
    const height = animal ? 1 : definition.height;
    if (x < farm.x || y < farm.y || x + width > farm.x + farm.width || y + height > farm.y + farm.height) {
      return false;
    }
    const candidate = { x, y, width, height, type, kind: animal ? 'animal' : 'building', solid: animal ? false : Boolean(definition.solid) };
    return !this.world.objects.some(object => {
      if (object.farmId !== farm.id || object.id === ignoreId || !overlap(candidate, object)) {
        return false;
      }
      const pasturePair = (object.type === 'pasture' && (candidate.kind === 'animal' || candidate.type === 'path' || candidate.type === 'flowers')) ||
        (candidate.type === 'pasture' && (object.kind === 'animal' || object.type === 'path' || object.type === 'flowers'));
      return !(pasturePair && !object.solid && !candidate.solid);
    });
  }

  requireOwnObject(player, objectId) {
    const object = this.getObject(objectId);
    if (!object || object.ownerId !== player.id) {
      const error = new Error('Das gehört nicht zu deinem Hof.');
      error.status = 403;
      throw error;
    }
    return object;
  }

  addLedger(player, text, amount) {
    player.ledger.unshift({ id: crypto.randomUUID(), text, amount, at: Date.now() });
    player.ledger = player.ledger.slice(0, 40);
  }

  spend(player, amount, text) {
    if (player.coins < amount) {
      const error = new Error(`Dir fehlen ${amount - player.coins} Münzen.`);
      error.status = 409;
      throw error;
    }
    player.coins -= amount;
    this.addLedger(player, text, -amount);
  }

  addProduct(player, product, amount) {
    const capacity = this.getCapacity(player);
    let added = 0;
    let overflow = 0;
    for (let index = 0; index < amount; index += 1) {
      if (productCount(player.basket) < capacity) {
        player.basket[product] = (player.basket[product] || 0) + 1;
        added += 1;
      } else {
        player.storage[product] = (player.storage[product] || 0) + 1;
        overflow += 1;
      }
    }
    return { added, overflow };
  }

  command(playerId, token, command) {
    const player = this.authenticate(playerId, token);
    if (!command || typeof command.type !== 'string') {
      const error = new Error('Unbekannter Befehl.');
      error.status = 400;
      throw error;
    }
    let result = { ok: true };
    switch (command.type) {
      case 'move': {
        const x = Number(command.x);
        const y = Number(command.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
          throw new Error('Ungültige Bewegung.');
        }
        const length = Math.hypot(x, y);
        const scale = length > 1 ? 1 / length : 1;
        player.input = { x: clamp(x * scale, -1, 1), y: clamp(y * scale, -1, 1) };
        player.lastInputAt = this.world.elapsed;
        return result;
      }
      case 'setMode': {
        if (!MODES.has(command.mode)) {
          throw new Error('Unbekannter Spielmodus.');
        }
        player.mode = command.mode;
        result.message = command.mode === 'planner' ? 'Planer-Modus aktiviert.' : 'Einfacher Modus aktiviert.';
        break;
      }
      case 'build': {
        const farm = this.requireInsideOwnFarm(player);
        const definition = getDefinition(command.buildType);
        if (!definition) {
          throw new Error('Das kann man nicht bauen.');
        }
        const x = Number(command.x);
        const y = Number(command.y);
        if (!this.canPlace(farm, command.buildType, x, y)) {
          throw new Error('Hier ist kein Platz. Wähle ein grünes Rasterfeld auf deinem Hof.');
        }
        this.spend(player, definition.cost, `${definition.icon} ${definition.name}`);
        const object = this.addObject(farm.id, command.buildType, x, y);
        result.message = `${definition.name} wurde platziert.`;
        result.objectId = object.id;
        break;
      }
      case 'moveObject': {
        const object = this.requireOwnObject(player, command.objectId);
        this.requireNearObject(player, object);
        const farm = this.requireInsideOwnFarm(player);
        const x = Number(command.x);
        const y = Number(command.y);
        if (!this.canPlace(farm, object.type, x, y, object.id)) {
          throw new Error('Das Objekt passt hier nicht hin.');
        }
        object.x = x;
        object.y = y;
        result.message = 'Objekt verschoben.';
        break;
      }
      case 'removeObject': {
        const object = this.requireOwnObject(player, command.objectId);
        this.requireNearObject(player, object);
        const definition = getDefinition(object.type);
        const refund = Math.floor((object.paid || 0) * 0.5);
        this.world.objects = this.world.objects.filter(candidate => candidate.id !== object.id);
        player.coins += refund;
        if (refund > 0) {
          this.addLedger(player, `Verkauf: ${definition ? definition.name : object.type}`, refund);
        }
        result.message = refund > 0 ? `Abgebaut. Du bekommst ${refund} Münzen zurück.` : 'Objekt abgebaut.';
        break;
      }
      case 'care': {
        const object = this.getObject(command.objectId);
        const care = CARE[command.care];
        if (!object || object.kind !== 'animal' || !care) {
          throw new Error('Das Tier oder die Pflegeaktion ist unbekannt.');
        }
        const own = object.ownerId === player.id;
        if (!own && !['feed', 'pet'].includes(command.care)) {
          const error = new Error('Besucher dürfen nur füttern und streicheln.');
          error.status = 403;
          throw error;
        }
        this.requireNearObject(player, object);
        const definition = ANIMALS[object.type];
        if (command.care === 'feed' && own) {
          this.spend(player, definition.feedCost, `Futter für ${definition.name}`);
        }
        object[care.stat] = clamp(object[care.stat] + care.amount, 0, 100);
        object.happiness = clamp(object.happiness + (command.care === 'pet' ? 8 : 2), 0, 100);
        object.careCount += 1;
        object.lastCareAt = this.world.elapsed;
        result.message = own ? `${care.name}: ${definition.name} freut sich!` : `Du hast ${definition.name} auf dem Hof von ${this.world.players[object.ownerId].name} ${command.care === 'feed' ? 'gefüttert' : 'gestreichelt'}.`;
        result.fact = definition.fact;
        break;
      }
      case 'plant': {
        const object = this.requireOwnObject(player, command.objectId);
        this.requireNearObject(player, object);
        const definition = getDefinition(object.type);
        if (!definition || !definition.crop) {
          throw new Error('Hier kann man nichts anpflanzen.');
        }
        if (object.crop && !object.crop.ready) {
          throw new Error('Auf diesem Beet wächst schon etwas.');
        }
        if (object.crop && object.crop.ready) {
          throw new Error('Ernte zuerst die reifen Pflanzen.');
        }
        const seedCost = definition.seedCost || 3;
        this.spend(player, seedCost, `Saatgut: ${PRODUCTS[definition.crop].name}`);
        object.crop = { type: definition.crop, growth: 0, wateredUntil: 0, ready: false };
        result.message = 'Samen sind in der Erde. Gießen beschleunigt das Wachstum.';
        break;
      }
      case 'water': {
        const object = this.requireOwnObject(player, command.objectId);
        this.requireNearObject(player, object);
        if (!object.crop || object.crop.ready) {
          throw new Error('Hier wächst gerade nichts, das Wasser braucht.');
        }
        object.crop.wateredUntil = this.world.elapsed + 45;
        result.message = 'Das Beet ist gegossen.';
        break;
      }
      case 'harvest': {
        const object = this.requireOwnObject(player, command.objectId);
        this.requireNearObject(player, object);
        if (!object.crop || !object.crop.ready) {
          throw new Error('Die Ernte ist noch nicht reif.');
        }
        const product = object.crop.type;
        const definition = getDefinition(object.type);
        const amount = definition && definition.yield ? definition.yield : 3;
        const stored = this.addProduct(player, product, amount);
        object.crop = null;
        result.message = stored.overflow > 0 ? `${amount} ${PRODUCTS[product].name} geerntet. ${stored.overflow} passen nicht in den Korb und liegen sicher in der Scheune.` : `${amount} ${PRODUCTS[product].name} geerntet und in den Korb gelegt.`;
        result.stored = stored;
        break;
      }
      case 'collect': {
        const object = this.requireOwnObject(player, command.objectId);
        this.requireNearObject(player, object);
        if (object.kind !== 'animal' || object.readyProducts < 1) {
          throw new Error('Hier liegt noch nichts zum Einsammeln bereit.');
        }
        const definition = ANIMALS[object.type];
        object.readyProducts -= 1;
        const stored = this.addProduct(player, definition.product, definition.amount);
        result.message = stored.overflow > 0 ? `${PRODUCTS[definition.product].name} eingesammelt. Der Überlauf ist sicher in der Scheune.` : `${PRODUCTS[definition.product].name} eingesammelt.`;
        result.stored = stored;
        break;
      }
      case 'sell': {
        if (!this.nearMarket(player)) {
          const error = new Error(`Lauf zuerst zum Markt. Er ist noch etwa ${this.marketDistance(player)} Felder entfernt.`);
          error.status = 409;
          throw error;
        }
        const scope = ['basket', 'storage', 'all'].includes(command.scope) ? command.scope : 'all';
        const sources = scope === 'all' ? [player.basket, player.storage] : [player[scope]];
        let total = 0;
        let count = 0;
        const lines = [];
        for (const source of sources) {
          for (const [product, amount] of Object.entries(source)) {
            if (!amount) continue;
            const value = amount * PRODUCTS[product].price;
            total += value;
            count += amount;
            lines.push(`${amount}× ${PRODUCTS[product].icon} ${PRODUCTS[product].name}`);
            source[product] = 0;
          }
        }
        if (count === 0) {
          throw new Error('Dein Korb und deine Scheune sind leer.');
        }
        player.coins += total;
        this.addLedger(player, `Marktverkauf: ${lines.join(', ')}`, total);
        result.message = `${count} Produkte verkauft. Du hast ${total} Münzen bekommen.`;
        result.earned = total;
        break;
      }
      case 'buyUpgrade': {
        const upgrade = UPGRADES[command.upgrade];
        if (!upgrade) {
          throw new Error('Unbekanntes Upgrade.');
        }
        if (!this.nearMarket(player)) {
          throw new Error('Upgrades gibt es direkt am Markt.');
        }
        if (player.upgrades.includes(command.upgrade)) {
          throw new Error('Das Upgrade gehört dir schon.');
        }
        this.spend(player, upgrade.cost, `${upgrade.icon} ${upgrade.name}`);
        player.upgrades.push(command.upgrade);
        result.message = `${upgrade.name} freigeschaltet! ${upgrade.description}`;
        break;
      }
      case 'toggleTractor': {
        if (!player.upgrades.includes('tractor')) {
          throw new Error('Du hast noch keinen Traktor. Kaufe ihn am Markt.');
        }
        player.ridingTractor = !player.ridingTractor;
        result.message = player.ridingTractor ? 'Traktor gestartet. Du bist jetzt schneller unterwegs.' : 'Du steigst vom Traktor ab.';
        break;
      }
      case 'emote': {
        const allowed = new Set(['👋', '❤️', '🎉', '🌻']);
        if (!allowed.has(command.emote)) {
          throw new Error('Unbekanntes Emote.');
        }
        player.emote = command.emote;
        player.emoteUntil = this.world.elapsed + 3;
        result.message = 'Emote gesendet.';
        break;
      }
      default:
        throw new Error('Unbekannter Befehl.');
    }
    this.save();
    result.state = this.snapshot(player);
    return result;
  }

  findSafePosition(x, y) {
    if (!this.collides(null, x, y)) return { x, y };
    for (let radius = 1; radius <= 16; radius += 1) {
      for (let dy = -radius; dy <= radius; dy += 1) {
        for (let dx = -radius; dx <= radius; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
          const candidateX = clamp(Math.round(x + dx), 1, WORLD.width - 1);
          const candidateY = clamp(Math.round(y + dy), 1, WORLD.height - 1);
          if (!this.collides(null, candidateX, candidateY)) return { x: candidateX, y: candidateY };
        }
      }
    }
    return { x: 1, y: 1 };
  }

  collides(player, x, y) {
    const radius = 0.28;
    if (x < radius || y < radius || x > WORLD.width - radius || y > WORLD.height - radius) {
      return true;
    }
    return this.world.objects.some(object => {
      if (!object.solid) return false;
      const nearestX = clamp(x, object.x, object.x + object.width);
      const nearestY = clamp(y, object.y, object.y + object.height);
      return Math.hypot(x - nearestX, y - nearestY) < radius;
    });
  }

  tick(deltaSeconds) {
    const dt = clamp(Number(deltaSeconds) || 0, 0, 0.5);
    if (dt <= 0) return;
    this.world.elapsed += dt;
    for (const player of Object.values(this.world.players)) {
      if (this.world.elapsed - player.lastInputAt > 0.8) {
        player.input = { x: 0, y: 0 };
      }
      const tractor = player.ridingTractor && player.upgrades.includes('tractor');
      const speed = tractor ? 7.2 : 4;
      const dx = player.input.x * speed * dt;
      const dy = player.input.y * speed * dt;
      if (!this.collides(player, player.x + dx, player.y)) player.x += dx;
      if (!this.collides(player, player.x, player.y + dy)) player.y += dy;
    }
    for (const object of this.world.objects) {
      if (object.kind === 'animal') {
        const definition = ANIMALS[object.type];
        object.hunger = clamp(object.hunger - dt * 0.22, 0, 100);
        object.thirst = clamp(object.thirst - dt * 0.28, 0, 100);
        object.happiness = clamp(object.happiness - dt * 0.035, 0, 100);
        object.cleanliness = clamp(object.cleanliness - dt * 0.045, 0, 100);
        const wellbeing = (object.hunger + object.thirst + object.happiness + object.cleanliness) / 4;
        const factor = wellbeing > 25 ? 0.45 + wellbeing / 130 : 0.12;
        if (object.readyProducts < 3) {
          object.productionProgress += dt * factor;
          if (object.productionProgress >= definition.productionSeconds) {
            object.productionProgress -= definition.productionSeconds;
            object.readyProducts += 1;
          }
        } else {
          object.productionProgress = 0;
        }
      }
      if (object.crop && !object.crop.ready) {
        const definition = getDefinition(object.type);
        if (!definition || !definition.growthSeconds) continue;
        const season = Math.floor(this.world.elapsed / 120) % SEASONS.length;
        const seasonFactor = season === 3 ? 0.65 : season === 1 ? 1.1 : 1;
        const watered = object.crop.wateredUntil > this.world.elapsed;
        object.crop.growth = clamp(object.crop.growth + dt * (watered ? 1.4 : 0.72) * seasonFactor / definition.growthSeconds, 0, 1);
        if (object.crop.growth >= 1) {
          object.crop.ready = true;
        }
      }
    }
    if (Date.now() - this.lastSaveAt > 5000) {
      this.save();
    }
  }

  season() {
    const index = Math.floor(this.world.elapsed / 120) % SEASONS.length;
    return { ...SEASONS[index], index, progress: (this.world.elapsed % 120) / 120 };
  }

  snapshot(playerOrId) {
    const player = typeof playerOrId === 'string' ? this.world.players[playerOrId] : playerOrId;
    if (!player) {
      const error = new Error('Spieler nicht gefunden.');
      error.status = 404;
      throw error;
    }
    const farms = Object.values(this.world.farms).map(farm => {
      const owner = this.world.players[farm.ownerId];
      return { ...farm, ownerName: owner ? owner.name : 'Unbekannt', color: owner ? owner.color : '#999999' };
    });
    const plots = this.world.plots.map(plot => {
      const farm = farms.find(candidate => candidate.plotId === plot.id);
      return { ...plot, farmId: farm ? farm.id : null, ownerId: farm ? farm.ownerId : null, ownerName: farm ? farm.ownerName : null, color: farm ? farm.color : null };
    });
    const players = Object.values(this.world.players).map(candidate => ({
      id: candidate.id,
      name: candidate.name,
      color: candidate.color,
      x: candidate.x,
      y: candidate.y,
      farmId: candidate.farmId,
      ridingTractor: candidate.ridingTractor,
      online: Date.now() - candidate.lastSeen < 12000,
      emote: candidate.emoteUntil > this.world.elapsed ? candidate.emote : null
    }));
    return {
      serverTime: Date.now(),
      version: this.world.version,
      elapsed: this.world.elapsed,
      season: this.season(),
      world: WORLD,
      plots,
      farms,
      players,
      objects: this.world.objects,
      me: {
        id: player.id,
        name: player.name,
        color: player.color,
        mode: player.mode,
        farmId: player.farmId,
        x: player.x,
        y: player.y,
        coins: player.coins,
        basket: player.basket,
        storage: player.storage,
        basketCount: productCount(player.basket),
        storageCount: productCount(player.storage),
        capacity: this.getCapacity(player),
        upgrades: player.upgrades,
        ridingTractor: player.ridingTractor,
        nearMarket: this.nearMarket(player),
        marketDistance: this.marketDistance(player),
        ledger: player.ledger
      }
    };
  }
}

module.exports = { Game, productCount, overlap, cleanName };
