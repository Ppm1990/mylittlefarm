const WORLD_VERSION = 2;
const TILE_SIZE = 48;
const FARM_WIDTH = 32;
const FARM_HEIGHT = 20;
const ROAD_WIDTH = 4;
const MAP_COLS = 6;
const MAP_ROWS = 4;

const PRODUCTS = {
  egg: { name: 'Eier', icon: '🥚', price: 6, unit: 'Ei', color: '#fff4d6' },
  milk: { name: 'Milch', icon: '🥛', price: 10, unit: 'Milch', color: '#f7fbff' },
  wool: { name: 'Wolle', icon: '🧶', price: 14, unit: 'Wolle', color: '#f2e8d5' },
  truffle: { name: 'Trüffel', icon: '🍄', price: 18, unit: 'Trüffel', color: '#76513d' },
  carrot: { name: 'Karotten', icon: '🥕', price: 5, unit: 'Karotte', color: '#f28c38', fact: 'Karotten wachsen unter der Erde. Ihr grünes Kraut braucht viel Sonnenlicht.' },
  pumpkin: { name: 'Kürbisse', icon: '🎃', price: 12, unit: 'Kürbis', color: '#e88b35', fact: 'Kürbisse brauchen viel Platz und wachsen an langen Rankpflanzen.' },
  potato: { name: 'Kartoffeln', icon: '🥔', price: 4, unit: 'Kartoffel', color: '#c98e5a', fact: 'Kartoffeln wachsen als Knollen unter der Erde.' },
  wheat: { name: 'Weizen', icon: '🌾', price: 3, unit: 'Weizen', color: '#d8b65a', fact: 'Aus Weizenkörnern wird Mehl für Brot und Kuchen gemahlen.' },
  cabbage: { name: 'Kohl', icon: '🥬', price: 7, unit: 'Kohlkopf', color: '#69a95c', fact: 'Ein Kohlkopf besteht aus vielen fest übereinanderliegenden Blättern.' },
  strawberry: { name: 'Erdbeeren', icon: '🍓', price: 6, unit: 'Erdbeere', color: '#e94f64', fact: 'Die kleinen Punkte auf einer Erdbeere sind ihre Samen.' },
  corn: { name: 'Mais', icon: '🌽', price: 5, unit: 'Maiskolben', color: '#f2c94c', fact: 'An einem Maiskolben sitzen viele einzelne Körner in Reihen.' }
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

const BUILDINGS = {
  house: { name: 'Bauernhaus', icon: '🏡', cost: 120, width: 5, height: 4, solid: true, category: 'Gebäude', description: 'Ein gemütliches Zuhause mit roten Ziegeln und blühenden Fensterkästen.' },
  barn: { name: 'Scheune', icon: '🏚️', cost: 100, width: 5, height: 4, solid: true, category: 'Gebäude', description: 'Viel Platz für Heu, Werkzeuge und die Ernte.' },
  coop: { name: 'Hühnerstall', icon: '🐓', cost: 70, width: 3, height: 3, solid: true, category: 'Gebäude', description: 'Ein kleiner Stall mit Auslauf und Legenestern.' },
  stable: { name: 'Pferdestall', icon: '🐴', cost: 140, width: 5, height: 4, solid: true, category: 'Gebäude', description: 'Helle Boxen und ein großer Auslauf für Pferde.' },
  pigsty: { name: 'Schweinestall', icon: '🐷', cost: 110, width: 4, height: 3, solid: true, category: 'Gebäude', description: 'Ein geschützter Stall mit gemütlicher Suhle.' },
  sheepfold: { name: 'Schafstall', icon: '🐑', cost: 110, width: 4, height: 3, solid: true, category: 'Gebäude', description: 'Ein wetterfester Unterstand für die Wolltiere.' },
  silo: { name: 'Silo', icon: '🛢️', cost: 160, width: 3, height: 4, solid: true, category: 'Gebäude', description: 'Ein hoher Speicher für Getreide und Futter.' },
  windmill: { name: 'Windmühle', icon: '🌬️', cost: 220, width: 4, height: 5, solid: true, category: 'Gebäude', description: 'Eine Mühle mit langsam drehenden Flügeln.' },
  greenhouse: { name: 'Gewächshaus', icon: '🪴', cost: 180, width: 5, height: 3, solid: true, category: 'Gebäude', description: 'Helle Glasflächen und warme Beete für junge Pflanzen.' },
  farmShop: { name: 'Hofladen', icon: '🏪', cost: 150, width: 4, height: 3, solid: true, category: 'Gebäude', description: 'Ein bunter Laden mit Marktstand und Erntekisten.' },
  pasture: { name: 'Weide', icon: '🌿', cost: 35, width: 5, height: 4, solid: false, category: 'Tierbereich', description: 'Eine eingezäunte grüne Fläche für Tiere.' },
  fence: { name: 'Zaun', icon: '🪵', cost: 2, width: 1, height: 1, solid: true, category: 'Deko' },
  path: { name: 'Weg', icon: '🟫', cost: 1, width: 1, height: 1, solid: false, category: 'Deko' },
  tree: { name: 'Baum', icon: '🌳', cost: 12, width: 1, height: 1, solid: true, category: 'Deko' },
  orchard: { name: 'Obstbaum', icon: '🍎', cost: 25, width: 2, height: 2, solid: true, category: 'Deko' },
  flowers: { name: 'Blumen', icon: '🌸', cost: 5, width: 1, height: 1, solid: false, category: 'Deko' },
  well: { name: 'Brunnen', icon: '⛲', cost: 45, width: 2, height: 2, solid: true, category: 'Deko' },
  bench: { name: 'Bank', icon: '🪑', cost: 15, width: 2, height: 1, solid: true, category: 'Deko' },
  scarecrow: { name: 'Vogelscheuche', icon: '🧍', cost: 18, width: 1, height: 2, solid: true, category: 'Deko' },
  beehive: { name: 'Bienenstock', icon: '🐝', cost: 55, width: 2, height: 2, solid: true, category: 'Deko' },
  pond: { name: 'Teich', icon: '🪷', cost: 80, width: 4, height: 3, solid: false, category: 'Deko' },
  hayBale: { name: 'Heuballen', icon: '🟡', cost: 10, width: 2, height: 1, solid: true, category: 'Deko' },
  lamp: { name: 'Laterne', icon: '🏮', cost: 15, width: 1, height: 2, solid: true, category: 'Deko' }
};

const FIELDS = {
  field: { name: 'Karottenfeld', icon: '🥕', cost: 25, width: 4, height: 3, solid: false, category: 'Felder', crop: 'carrot', growthSeconds: 45, seedCost: 3, yield: 3, description: 'Orange Karotten mit grünem Kraut.' },
  potatoField: { name: 'Kartoffelfeld', icon: '🥔', cost: 30, width: 4, height: 3, solid: false, category: 'Felder', crop: 'potato', growthSeconds: 55, seedCost: 4, yield: 4, description: 'Lockere Erde für gesunde Kartoffelknollen.' },
  wheatField: { name: 'Weizenfeld', icon: '🌾', cost: 35, width: 5, height: 3, solid: false, category: 'Felder', crop: 'wheat', growthSeconds: 65, seedCost: 4, yield: 5, description: 'Goldene Ähren, die im Wind wogen.' },
  cabbageField: { name: 'Kohlfeld', icon: '🥬', cost: 40, width: 4, height: 3, solid: false, category: 'Felder', crop: 'cabbage', growthSeconds: 70, seedCost: 5, yield: 3, description: 'Große, fest geschlossene Kohlköpfe.' },
  strawberryField: { name: 'Erdbeerfeld', icon: '🍓', cost: 45, width: 4, height: 3, solid: false, category: 'Felder', crop: 'strawberry', growthSeconds: 50, seedCost: 5, yield: 4, description: 'Rote Früchte zwischen grünen Blättern.' },
  cornField: { name: 'Maisfeld', icon: '🌽', cost: 50, width: 5, height: 3, solid: false, category: 'Felder', crop: 'corn', growthSeconds: 75, seedCost: 6, yield: 4, description: 'Hohe Maispflanzen mit gelben Kolben.' },
  pumpkinField: { name: 'Kürbisfeld', icon: '🎃', cost: 45, width: 4, height: 3, solid: false, category: 'Felder', crop: 'pumpkin', growthSeconds: 70, seedCost: 5, yield: 2, description: 'Rankende Pflanzen mit großen orangefarbenen Kürbissen.' }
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
    { type: 'house', dx: 3, dy: 3 },
    { type: 'barn', dx: 23, dy: 3 },
    { type: 'field', dx: 3, dy: 14 },
    { type: 'potatoField', dx: 9, dy: 14 },
    { type: 'chicken', dx: 16, dy: 11 },
    { type: 'chicken', dx: 19, dy: 14 },
    { type: 'tree', dx: 28, dy: 15 },
    { type: 'flowers', dx: 12, dy: 7 },
    { type: 'scarecrow', dx: 22, dy: 13 }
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
  market: MARKET,
  version: WORLD_VERSION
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

function getDefinition(type) {
  return ANIMALS[type] || BUILDINGS[type] || FIELDS[type] || null;
}

module.exports = {
  WORLD_VERSION,
  WORLD,
  PRODUCTS,
  ANIMALS,
  BUILDINGS,
  FIELDS,
  UPGRADES,
  STARTER_KIT,
  CARE,
  SEASONS,
  createPlots,
  plotOrigin,
  getDefinition
};
