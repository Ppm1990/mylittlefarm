const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

class ClassList {
  constructor() { this.values = new Set(); }
  add(value) { this.values.add(value); }
  remove(value) { this.values.delete(value); }
  contains(value) { return this.values.has(value); }
  toggle(value, force) {
    if (force === undefined) {
      if (this.values.has(value)) this.values.delete(value); else this.values.add(value);
    } else if (force) this.values.add(value); else this.values.delete(value);
  }
}

class Element {
  constructor(id = '') {
    this.id = id;
    this.classList = new ClassList();
    this.style = {};
    this.dataset = {};
    this.children = [];
    this.parentNode = null;
    this.value = '';
    this.checked = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.scrollTop = 0;
    this.listeners = {};
    this.tagName = 'DIV';
  }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  dispatch(type, event = {}) {
    event.target ||= this;
    event.preventDefault ||= () => {};
    event.stopPropagation ||= () => {};
    for (const fn of this.listeners[type] || []) fn(event);
  }
  querySelector(selector) {
    if (selector === 'input') return this.input || null;
    return null;
  }
  querySelectorAll() { return []; }
  closest() { return null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 1024, height: 768 }; }
  setPointerCapture() {}
  focus() {}
  click() { this.dispatch('click'); }
}

const ids = [
  'world', 'joinScreen', 'topbar', 'hud', 'panel', 'helpModal', 'newFarmerButton',
  'joinButton', 'playerName', 'seasonBadge', 'locationBadge', 'coins', 'modeButton',
  'soundButton', 'visitBanner', 'objectiveCard', 'buildButton', 'tractorButton',
  'marketArrow', 'toast', 'factCard', 'panelTitle', 'panelBody', 'panelClose',
  'helpButton', 'helpClose', 'buildButton', 'bagButton', 'marketButton', 'upgradeButton',
  'mapButton', 'zoomIn', 'zoomOut', 'joystick', 'joystickKnob'
];
const elements = Object.fromEntries(ids.map(id => [id, new Element(id)]));
elements.world.tagName = 'CANVAS';
elements.playerName.tagName = 'INPUT';
elements.joinButton.disabled = false;
const modeInput = new Element('mode');
modeInput.checked = true;
modeInput.value = 'easy';
const document = {
  hidden: false,
  body: new Element('body'),
  getElementById(id) { return elements[id] || (elements[id] = new Element(id)); },
  querySelector(selector) {
    if (selector === 'input[name="joinMode"]:checked') return modeInput;
    return null;
  },
  querySelectorAll(selector) {
    if (selector === '.modeChoice') return [];
    return [];
  },
  createElement(tag) { const element = new Element(); element.tagName = tag.toUpperCase(); return element; },
  addEventListener() {},
};

const gradient = { addColorStop() {} };
const context2d = new Proxy({
  canvas: elements.world,
  measureText(text) { return { width: String(text).length * 8 }; },
  createLinearGradient() { return gradient; },
  createRadialGradient() { return gradient; },
}, {
  get(target, property) {
    if (property in target) return target[property];
    return () => {};
  },
  set(target, property, value) { target[property] = value; return true; }
});
elements.world.getContext = () => context2d;

const localStorage = {
  values: new Map(),
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; },
  setItem(key, value) { this.values.set(key, String(value)); },
  removeItem(key) { this.values.delete(key); }
};
const config = {
  world: { width: 148, height: 84, tileSize: 48, market: { x: 52, y: 24, width: 44, height: 36 } },
  products: { egg: { name: 'Eier', icon: '🥚', price: 6 }, carrot: { name: 'Karotten', icon: '🥕', price: 5 } },
  animals: { chicken: { name: 'Huhn', icon: '🐔', cost: 30, product: 'egg', productionSeconds: 35, feedCost: 2, fact: 'Fact' } },
  buildings: { flowers: { name: 'Blumen', icon: '🌸', cost: 5, width: 1, height: 1, solid: false, category: 'Deko' } },
  upgrades: {}, care: {}, seasons: [], starterCapacity: 12, modes: []
};
const state = {
  serverTime: Date.now(), elapsed: 0, season: { icon: '🌱', name: 'Frühling' }, world: config.world,
  plots: [{ id: 'plot-0-0', x: 4, y: 4, width: 20, height: 16, ownerId: 'p1', ownerName: 'Hof von Test', color: '#e76f51', isMarket: false }], farms: [{ id: 'farm-p1', ownerId: 'p1', ownerName: 'Hof von Test', color: '#e76f51', x: 4, y: 4, width: 20, height: 16 }],
  players: [{ id: 'p1', name: 'Test', color: '#e76f51', x: 14, y: 12, online: true }],
  objects: [
    { id: 'o1', farmId: 'farm-p1', ownerId: 'p1', type: 'house', kind: 'building', x: 6, y: 6, width: 4, height: 3, solid: true },
    { id: 'o2', farmId: 'farm-p1', ownerId: 'p1', type: 'chicken', kind: 'animal', x: 13, y: 13, width: 1, height: 1, solid: false, hunger: 88, thirst: 88, happiness: 82, cleanliness: 90, productionProgress: 4, readyProducts: 1 },
    { id: 'o3', farmId: 'farm-p1', ownerId: 'p1', type: 'field', kind: 'building', x: 7, y: 14, width: 3, height: 2, solid: false, crop: { type: 'carrot', growth: 0.5, wateredUntil: 0, ready: false } }
  ],
  me: { id: 'p1', name: 'Test', color: '#e76f51', mode: 'easy', farmId: 'farm-p1', x: 14, y: 12, coins: 80, basket: { egg: 0, carrot: 0 }, storage: { egg: 0, carrot: 0 }, basketCount: 0, storageCount: 0, capacity: 12, upgrades: [], ridingTractor: false, nearMarket: false, marketDistance: 50, ledger: [] }
};
let joinBody;
let frameCallback;
const sandbox = {
  console,
  document,
  localStorage,
  window: { innerWidth: 1024, innerHeight: 768, devicePixelRatio: 1, addEventListener() {}, AudioContext: function() {} },
  innerWidth: 1024,
  innerHeight: 768,
  devicePixelRatio: 1,
  fetch: async (url, options) => {
    if (url === '/api/config') return { ok: true, status: 200, json: async () => ({ ok: true, config }) };
    if (url === '/api/join') {
      joinBody = JSON.parse(options.body);
      return { ok: true, status: 200, json: async () => ({ ok: true, playerId: 'p1', token: 'token', config, state }) };
    }
    if (url === '/api/state') return { ok: true, status: 200, json: async () => ({ ok: true, state }) };
    if (url === '/api/command') return { ok: true, status: 200, json: async () => ({ ok: true, state, message: 'OK' }) };
    throw new Error(`Unexpected fetch ${url}`);
  },
  setInterval: () => 1,
  clearInterval() {},
  setTimeout: () => 1,
  clearTimeout() {},
  requestAnimationFrame: callback => { frameCallback = callback; return 1; },
  Date,
  Math,
  JSON,
  Map,
  Set,
  Promise,
  Array,
  Object,
  Number,
  String,
  Boolean,
  RegExp,
  Error,
  TypeError,
  encodeURIComponent,
  decodeURIComponent,
};
sandbox.window.document = document;
sandbox.window.localStorage = localStorage;
sandbox.window.fetch = sandbox.fetch;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('public/game.js', 'utf8'), sandbox, { filename: 'public/game.js' });
setTimeout(() => {
  elements.playerName.value = 'Test';
  elements.joinButton.dispatch('click');
}, 5);
setTimeout(() => {
  assert.ok(joinBody, 'join request should be sent');
  assert.equal(joinBody.name, 'Test');
  assert.equal(elements.topbar.classList.contains('hidden'), false);
  assert.equal(elements.hud.classList.contains('hidden'), false);
  assert.equal(elements.coins.textContent, 80);
  assert.equal(typeof frameCallback, 'function');
  frameCallback();
  console.log('Client smoke test passed: init, config, join, state, HUD and canvas frame rendering executed.');
}, 20);
