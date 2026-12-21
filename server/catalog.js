const TILE_SIZE = 48;
const FARM_WIDTH = 20;
const FARM_HEIGHT = 16;
const ROAD_WIDTH = 4;
const MAP_COLS = 6;
const MAP_ROWS = 4;

const PRODUCTS = {
  egg: { name: 'Eier', icon: '🥚', price: 6, unit: 'Ei' },
  milk: { name: 'Milch', icon: '🥛', price: 10, unit: 'Milch' },
  wool: { name: 'Wolle', icon: '🧶', price: 14, unit: 'Wolle' },
  carrot: { name: 'Karotten', icon: '🥕', price: 5, unit: 'Karotte' },
  pumpkin: { name: 'Kürbisse', icon: '🎃', price: 12, unit: 'Kürbis' }
};

const ANIMALS = {
  chicken: {
    name: 'Huhn', icon: '🐔', cost: 30, product: 'egg', amount: 1,
    productionSeconds: 35, feedCost: 2, fact: 'Hühner picken gern Körner und legen Eier.'
  },
  cow: {
    name: 'Kuh', icon: '🐄', cost: 90, product: 'milk', amount: 1,
    productionSeconds: 70, feedCost: 4, fact: 'Kühe geben Milch und fressen gern Gras und Heu.'
  },
  sheep: {
    name: 'Schaf', icon: '🐑', cost: 70, product: 'wool', amount: 1,
    productionSeconds: 90, feedCost: 3, fact: 'Aus Schafwolle kann man warme Pullis stricken.'
  },
  pig: {
    name: 'Schwein', icon: '🐷', cost: 55, product: 'truffle', amount: 1,
    productionSeconds: 80, feedCost: 3, fact: 'Schweine haben eine sehr feine Nase und lieben das Wühlen im Boden.'
  }
};

PRODUCTS.truffle = { name: 'Trüffel', icon: '🍄', price: 18, unit: 'Trüffel' };

const BUILDINGS = {
  house: { name: 'Bauernhaus', icon: '🏡', cost: 120, width: 4, height: 3, solid: true, category: 'Gebäude' },
  barn: { name: 'Scheune', icon: '🏚️', cost: 100, width: 4, height: 3, solid: true, category: 'Gebäude' },
  coop: { name: 'Hühnerstall', icon: '🐓', cost: 70, width: 3, height: 3, solid: true, category: 'Gebäude' },
  pasture: { name: 'Weide', icon: '🌿', cost: 35, width: 4, height: 3, solid: false, category: 'Gebäude' },
  field: { name: 'Gemüsebeet', icon: '🥕', cost: 25, width: 3, height: 2, solid: false, category: 'Gebäude', crop: 'carrot', growthSeconds: 45 },
  pumpkinField: { name: 'Kürbisbeet', icon: '🎃', cost: 40, width: 3, height: 2, solid: false, category: 'Gebäude', crop: 'pumpkin', growthSeconds: 70 },
  fence: { name: 'Zaun', icon: '🪵', cost: 2, width: 1, height: 1, solid: true, category: 'Deko' },
  path: { name: 'Weg', icon: '🟫', cost: 1, width: 1, height: 1, solid: false, category: 'Deko' },
  tree: { name: 'Baum', icon: '🌳', cost: 12, width: 1, height: 1, solid: true, category: 'Deko' },
  flowers: { name: 'Blumen', icon: '🌸', cost: 5, width: 1, height: 1, solid: false, category: 'Deko' },
  well: { name: 'Brunnen', icon: '⛲', cost: 45, width: 2, height: 2, solid: true, category: 'Deko' },
  bench: { name: 'Bank', icon: '🪑', cost: 15, width: 2, height: 1, solid: true, category: 'Deko' }
};

const UPGRADES = {
  wheelbarrow: {
    name: 'Schubkarre', icon: '🛒', cost: 45, capacity: 30,
    description: 'Viel mehr Platz für Ernten. Wenn der Korb voll ist, landet nichts verloren in der Scheune.'
  },
  tractor: {
    name: 'Traktor', icon: '🚜', cost: 180, capacity: 60, speedMultiplier: 1.8,
    description: 'Schneller unterwegs und mit Anhänger für große Ernten. Einmal kaufen, danach jederzeit nutzen.'
  }
};

const STARTER_KIT = {
  coins: 80,
  capacity: 12,
  objects: [
    { type: 'house', dx: 2, dy: 2 },
    { type: 'barn', dx: 12, dy: 2 },
    { type: 'field', dx: 3, dy: 10 },
    { type: 'chicken', dx: 9, dy: 9 },
    { type: 'chicken', dx: 11, dy: 11 },
    { type: 'tree', dx: 16, dy: 11 },
    { type: 'flowers', dx: 7, dy: 5 }
  ]
};

const CARE = {
  feed: { name: 'Füttern', icon: '🌾', stat: 'hunger', amount: 42 },
  water: { name: 'Tränken', icon: '💧', stat: 'thirst', amount: 48 },
  pet: { name: 'Streicheln', icon: '🤗', stat: 'happiness', amount: 35 },
  clean: { name: 'Sauber machen', icon: '🧼', stat: 'cleanliness', amount: 50 }
};

const SEASONS = [
  { name: 'Frühling', icon: '🌱', color: '#b9e4a7' },
  { name: 'Sommer', icon: '☀️', color: '#a9dd8d' },
  { name: 'Herbst', icon: '🍂', color: '#dfca8c' },
  { name: 'Winter', icon: '❄️', color: '#d8e8ec' }
];

function plotOrigin(col, row) {
  return {
    x: ROAD_WIDTH + col * (FARM_WIDTH + ROAD_WIDTH),
    y: ROAD_WIDTH + row * (FARM_HEIGHT + ROAD_WIDTH)
  };
}

const MARKET = (() => {
  const first = plotOrigin(2, 1);
  const last = plotOrigin(3, 2);
  return {
    x: first.x,
    y: first.y,
    width: last.x + FARM_WIDTH - first.x,
    height: last.y + FARM_HEIGHT - first.y,
    name: 'Gemeinschaftsmarkt'
  };
})();

const WORLD = {
  width: ROAD_WIDTH + MAP_COLS * (FARM_WIDTH + ROAD_WIDTH),
  height: ROAD_WIDTH + MAP_ROWS * (FARM_HEIGHT + ROAD_WIDTH),
  tileSize: TILE_SIZE,
  farmWidth: FARM_WIDTH,
  farmHeight: FARM_HEIGHT,
  roadWidth: ROAD_WIDTH,
  mapCols: MAP_COLS,
  mapRows: MAP_ROWS,
  market: MARKET
};

function createPlots() {
  const plots = [];
  for (let row = 0; row < MAP_ROWS; row += 1) {
    for (let col = 0; col < MAP_COLS; col += 1) {
      const origin = plotOrigin(col, row);
      plots.push({
        id: `plot-${col}-${row}`,
        col,
        row,
        x: origin.x,
        y: origin.y,
        width: FARM_WIDTH,
        height: FARM_HEIGHT,
        isMarket: col >= 2 && col <= 3 && row >= 1 && row <= 2
      });
    }
  }
  return plots;
}

module.exports = {
  WORLD,
  PRODUCTS,
  ANIMALS,
  BUILDINGS,
  UPGRADES,
  STARTER_KIT,
  CARE,
  SEASONS,
  createPlots,
  plotOrigin
};
