(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('world');
  const ctx = canvas.getContext('2d', { alpha: false });
  const art = window.FarmArt || null;
  const STORAGE_KEY = 'mylittlefarm.session.v1';
  const TILE_FALLBACK = 48;

  let config = null;
  let state = null;
  let playerId = null;
  let token = null;
  let localPos = null;
  let camera = { x: 0, y: 0, zoom: 1 };
  let view = { width: window.innerWidth, height: window.innerHeight, dpr: 1 };
  let keys = Object.create(null);
  let joystick = { x: 0, y: 0, active: false, pointerId: null };
  let pointers = new Map();
  let pinchDistance = 0;
  let buildType = null;
  let movingObjectId = null;
  let selectedObjectId = null;
  let panelKind = null;
  let catalogTab = 'animals';
  let pointerWorld = { x: 0, y: 0, inside: false };
  let pointerStart = null;
  let lastFrame = Date.now();
  let lastMoveSent = 0;
  let lastInput = { x: 0, y: 0 };
  let polling = false;
  let toastTimer = null;
  let factTimer = null;
  let showMarketArrow = false;
  let soundEnabled = localStorage.getItem('mylittlefarm.sound') !== 'off';
  let audioContext = null;
  let remotePositions = new Map();
  let joinInProgress = false;

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function distance(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
  }

  function tileSize() {
    return config && config.world ? config.world.tileSize : TILE_FALLBACK;
  }

  function showJoin(message) {
    state = null;
    localPos = null;
    buildType = null;
    movingObjectId = null;
    selectedObjectId = null;
    panelKind = null;
    $('joinScreen').classList.remove('hidden');
    $('topbar').classList.add('hidden');
    $('hud').classList.add('hidden');
    $('panel').classList.add('hidden');
    $('helpModal').classList.add('hidden');
    $('newFarmerButton').classList.toggle('hidden', !localStorage.getItem(STORAGE_KEY));
    $('joinButton').textContent = localStorage.getItem(STORAGE_KEY) ? 'Weiter auf meinem Hof' : 'Auf meinen Hof gehen';
    if (message) setJoinMessage(message);
  }

  function setJoinMessage(message) {
    let element = $('joinMessage');
    if (!element) {
      element = document.createElement('p');
      element.id = 'joinMessage';
      element.className = 'warning';
      $('joinButton').parentNode.insertBefore(element, $('joinButton'));
    }
    element.textContent = message;
  }

  async function api(path, options = {}) {
    const request = {
      method: options.method || 'GET',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store'
    };
    if (options.body !== undefined) request.body = JSON.stringify(options.body);
    const response = await fetch(path, request);
    let data;
    try {
      data = await response.json();
    } catch (error) {
      data = { ok: false, error: 'Der Server hat keine verständliche Antwort gesendet.' };
    }
    if (!response.ok || data.ok === false) {
      const failure = new Error(data.error || `HTTP ${response.status}`);
      failure.status = response.status;
      throw failure;
    }
    return data;
  }

  function saveSession() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ playerId, token }));
  }

  function clearSession() {
    localStorage.removeItem(STORAGE_KEY);
    playerId = null;
    token = null;
  }

  async function joinGame(options = {}) {
    if (joinInProgress) return;
    joinInProgress = true;
    $('joinButton').disabled = true;
    setJoinMessage('');
    try {
      const result = await api('/api/join', {
        method: 'POST',
        body: {
          name: options.name || $('playerName').value,
          mode: options.mode !== undefined ? options.mode : (options.playerId ? undefined : document.querySelector('input[name="joinMode"]:checked').value),
          playerId: options.playerId,
          token: options.token
        }
      });
      playerId = result.playerId;
      token = result.token;
      config = result.config;
      saveSession();
      state = null;
      localPos = null;
      remotePositions = new Map();
      applyState(result.state);
      $('joinScreen').classList.add('hidden');
      $('topbar').classList.remove('hidden');
      $('hud').classList.remove('hidden');
      $('newFarmerButton').classList.remove('hidden');
      snapCamera();
      showToast(`Willkommen auf deinem Hof, ${result.state.me.name}!`);
      playSound('join');
    } catch (error) {
      if (options.playerId && error.status === 401) {
        clearSession();
        showJoin('Deine alte Anmeldung gilt nicht mehr. Starte einfach neu.');
      } else {
        setJoinMessage(error.message || 'Verbindung zum Hofserver fehlgeschlagen.');
      }
    } finally {
      joinInProgress = false;
      $('joinButton').disabled = false;
    }
  }

  async function resumeSession() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      showJoin();
      return;
    }
    try {
      const session = JSON.parse(saved);
      $('playerName').value = '';
      await joinGame({ playerId: session.playerId, token: session.token });
    } catch (error) {
      clearSession();
      showJoin('Die gespeicherte Sitzung konnte nicht gelesen werden.');
    }
  }

  function applyState(nextState) {
    if (!nextState || !nextState.me) return;
    if (state && nextState.serverTime < state.serverTime) return;
    state = nextState;
    const me = state.me;
    if (!localPos) {
      localPos = { x: me.x, y: me.y };
    } else {
      const difference = distance(localPos.x, localPos.y, me.x, me.y);
      if (difference > 3) {
        localPos = { x: me.x, y: me.y };
      } else {
        localPos.x += (me.x - localPos.x) * 0.28;
        localPos.y += (me.y - localPos.y) * 0.28;
      }
    }
    for (const player of state.players) {
      if (player.id === playerId) continue;
      const previous = remotePositions.get(player.id);
      if (!previous) remotePositions.set(player.id, { x: player.x, y: player.y });
    }
    updateHud();
    if (panelKind) renderPanel();
  }

  async function pollState() {
    if (!playerId || !token || !state || polling || document.hidden) return;
    polling = true;
    try {
      const result = await api('/api/state', { method: 'POST', body: { playerId, token } });
      applyState(result.state);
    } catch (error) {
      if (error.status === 401) {
        clearSession();
        showJoin('Bitte melde dich wieder an.');
      }
    } finally {
      polling = false;
    }
  }

  async function sendCommand(command, quiet = false) {
    if (!playerId || !token) return null;
    try {
      const result = await api('/api/command', {
        method: 'POST',
        body: { playerId, token, command }
      });
      if (result.state) applyState(result.state);
      if (!quiet && result.message) showToast(result.message);
      if (result.fact) showFact(result.fact);
      if (!quiet) playSound('action');
      return result;
    } catch (error) {
      if (error.status === 401) {
        clearSession();
        showJoin('Bitte melde dich wieder an.');
      } else if (!quiet) {
        showToast(error.message || 'Das hat nicht funktioniert.');
        playSound('error');
      }
      return null;
    }
  }

  function currentInput() {
    let x = joystick.x;
    let y = joystick.y;
    if (keys.a || keys.arrowleft) x -= 1;
    if (keys.d || keys.arrowright) x += 1;
    if (keys.w || keys.arrowup) y -= 1;
    if (keys.s || keys.arrowdown) y += 1;
    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }
    return { x, y };
  }

  function sendMovement(force = false) {
    if (!state || !playerId) return;
    const input = currentInput();
    const changed = Math.abs(input.x - lastInput.x) > 0.01 || Math.abs(input.y - lastInput.y) > 0.01;
    const now = Date.now();
    if (!force && !changed && now - lastMoveSent < 250) return;
    if (!force && !changed && now - lastMoveSent < 90) return;
    lastInput = input;
    lastMoveSent = now;
    sendCommand({ type: 'move', x: input.x, y: input.y }, true);
  }

  function collidesClient(x, y) {
    if (!state || !config) return true;
    const radius = 0.28;
    const world = config.world;
    if (x < radius || y < radius || x > world.width - radius || y > world.height - radius) return true;
    return state.objects.some(object => {
      if (!object.solid) return false;
      const nearestX = clamp(x, object.x, object.x + object.width);
      const nearestY = clamp(y, object.y, object.y + object.height);
      return distance(x, y, nearestX, nearestY) < radius;
    });
  }

  function updatePrediction(dt) {
    if (!state || !localPos || !$('joinScreen').classList.contains('hidden')) return;
    const input = currentInput();
    if (!input.x && !input.y) return;
    const speed = state.me.ridingTractor ? 7.2 : 4;
    const dx = input.x * speed * dt;
    const dy = input.y * speed * dt;
    if (!collidesClient(localPos.x + dx, localPos.y)) localPos.x += dx;
    if (!collidesClient(localPos.x, localPos.y + dy)) localPos.y += dy;
  }

  function snapCamera() {
    if (!localPos || !config) return;
    const tile = tileSize();
    const worldWidth = config.world.width * tile;
    const worldHeight = config.world.height * tile;
    const visibleWidth = view.width / camera.zoom;
    const visibleHeight = view.height / camera.zoom;
    camera.x = worldWidth <= visibleWidth ? (worldWidth - visibleWidth) / 2 : clamp(localPos.x * tile - visibleWidth / 2, 0, worldWidth - visibleWidth);
    camera.y = worldHeight <= visibleHeight ? (worldHeight - visibleHeight) / 2 : clamp(localPos.y * tile - visibleHeight / 2, 0, worldHeight - visibleHeight);
  }

  function updateCamera(dt) {
    if (!localPos || !config) return;
    const tile = tileSize();
    const worldWidth = config.world.width * tile;
    const worldHeight = config.world.height * tile;
    const visibleWidth = view.width / camera.zoom;
    const visibleHeight = view.height / camera.zoom;
    const targetX = worldWidth <= visibleWidth ? (worldWidth - visibleWidth) / 2 : clamp(localPos.x * tile - visibleWidth / 2, 0, worldWidth - visibleWidth);
    const targetY = worldHeight <= visibleHeight ? (worldHeight - visibleHeight) / 2 : clamp(localPos.y * tile - visibleHeight / 2, 0, worldHeight - visibleHeight);
    const factor = Math.min(1, dt * 8);
    camera.x += (targetX - camera.x) * factor;
    camera.y += (targetY - camera.y) * factor;
  }

  function worldToScreen(x, y) {
    const tile = tileSize();
    return { x: (x * tile - camera.x) * camera.zoom, y: (y * tile - camera.y) * camera.zoom };
  }

  function screenToWorld(x, y) {
    const tile = tileSize();
    return { x: (x / camera.zoom + camera.x) / tile, y: (y / camera.zoom + camera.y) / tile };
  }

  function plotAt(x, y) {
    if (!state) return null;
    return state.plots.find(plot => x >= plot.x && x <= plot.x + plot.width && y >= plot.y && y <= plot.y + plot.height) || null;
  }

  function ownFarm() {
    if (!state) return null;
    return state.farms.find(farm => farm.id === state.me.farmId) || null;
  }

  function isOwnFarmHere() {
    const farm = ownFarm();
    return Boolean(farm && localPos && localPos.x >= farm.x && localPos.x <= farm.x + farm.width && localPos.y >= farm.y && localPos.y <= farm.y + farm.height);
  }

  function nearMarketClient() {
    if (!state || !localPos || !config) return false;
    const market = config.world.market;
    return localPos.x >= market.x - 3 && localPos.x <= market.x + market.width + 3 && localPos.y >= market.y - 3 && localPos.y <= market.y + market.height + 3;
  }

  function nearObjectClient(object) {
    if (!localPos || !object) return false;
    return distance(localPos.x, localPos.y, object.x + object.width / 2, object.y + object.height / 2) <= 2.5 + Math.max(object.width, object.height) / 2;
  }

  function objectDefinition(object) {
    if (!config || !object) return null;
    return config.animals[object.type] || config.buildings[object.type] || (config.fields && config.fields[object.type]) || { name: object.type, icon: '❓', cost: 0 };
  }

  function isFieldObject(object) {
    return Boolean(object && config && config.fields && config.fields[object.type]);
  }

  function footprint(type) {
    const animal = config.animals[type];
    const definition = config.buildings[type] || (config.fields && config.fields[type]);
    return { width: animal ? 1 : definition ? definition.width : 1, height: animal ? 1 : definition ? definition.height : 1 };
  }

  function canPlaceClient(type, x, y, ignoreId) {
    const farm = ownFarm();
    if (!farm || !isOwnFarmHere() || !Number.isInteger(x) || !Number.isInteger(y)) return false;
    const size = footprint(type);
    if (x < farm.x || y < farm.y || x + size.width > farm.x + farm.width || y + size.height > farm.y + farm.height) return false;
    const candidate = { x, y, width: size.width, height: size.height, type, kind: config.animals[type] ? 'animal' : 'building' };
    return !state.objects.some(object => {
      if (object.farmId !== farm.id || object.id === ignoreId) return false;
      const overlaps = candidate.x < object.x + object.width && candidate.x + candidate.width > object.x && candidate.y < object.y + object.height && candidate.y + candidate.height > object.y;
      if (!overlaps) return false;
      const pasturePair = (object.type === 'pasture' && (candidate.kind === 'animal' || candidate.type === 'path' || candidate.type === 'flowers')) ||
        (candidate.type === 'pasture' && (object.kind === 'animal' || object.type === 'path' || object.type === 'flowers'));
      const definition = config.buildings[type] || (config.fields && config.fields[type]);
      return !(pasturePair && !object.solid && !(definition && definition.solid));
    });
  }

  function previewTile() {
    if (!pointerWorld.inside || !config) return null;
    const type = buildType || (movingObjectId && selectedObject() ? selectedObject().type : null);
    if (!type) return null;
    const size = footprint(type);
    return {
      x: Math.floor(pointerWorld.x - (size.width - 1) / 2),
      y: Math.floor(pointerWorld.y - (size.height - 1) / 2),
      width: size.width,
      height: size.height,
      type
    };
  }

  function selectedObject() {
    return state ? state.objects.find(object => object.id === selectedObjectId) || null : null;
  }

  function resize() {
    view.width = window.innerWidth;
    view.height = window.innerHeight;
    view.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(view.width * view.dpr);
    canvas.height = Math.round(view.height * view.dpr);
    canvas.style.width = `${view.width}px`;
    canvas.style.height = `${view.height}px`;
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
  }

  function roundedRect(x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawEmoji(icon, x, y, size) {
    ctx.save();
    ctx.font = `${Math.max(8, size)}px "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(icon, x, y);
    ctx.restore();
  }

  function visibleRect(x, y, width, height, margin = 100) {
    const topLeft = worldToScreen(x, y);
    const size = tileSize() * camera.zoom;
    return topLeft.x < view.width + margin && topLeft.y < view.height + margin && topLeft.x + width * size > -margin && topLeft.y + height * size > -margin;
  }

  function drawWorld() {
    if (!config || !state) {
      ctx.fillStyle = '#8fc77e';
      ctx.fillRect(0, 0, view.width, view.height);
      return;
    }
    const tile = tileSize();
    const zoom = camera.zoom;
    const left = Math.floor(camera.x / tile) - 2;
    const top = Math.floor(camera.y / tile) - 2;
    const right = Math.ceil((camera.x + view.width / zoom) / tile) + 2;
    const bottom = Math.ceil((camera.y + view.height / zoom) / tile) + 2;
    ctx.fillStyle = '#8fc77e';
    ctx.fillRect(0, 0, view.width, view.height);

    for (let y = Math.max(0, top); y <= Math.min(config.world.height - 1, bottom); y += 1) {
      for (let x = Math.max(0, left); x <= Math.min(config.world.width - 1, right); x += 1) {
        const plot = plotAt(x + 0.5, y + 0.5);
        const screen = worldToScreen(x, y);
        const size = tile * zoom + 1;
        let color = (x + y) % 2 ? '#c9b77e' : '#d1bf86';
        if (plot) {
          color = plot.isMarket ? ((x + y) % 2 ? '#e5cf96' : '#e9d69f') : ((x + y) % 2 ? '#91c77d' : '#98cd83');
        }
        ctx.fillStyle = color;
        ctx.fillRect(screen.x, screen.y, size, size);
        if (plot && !plot.isMarket && plot.color) {
          ctx.save();
          ctx.globalAlpha = 0.12;
          ctx.fillStyle = plot.color;
          ctx.fillRect(screen.x, screen.y, size, size);
          ctx.restore();
        }
        if (art) {
          art.drawGroundTile(ctx, screen.x, screen.y, size, {
            tileX: x,
            tileY: y,
            plot,
            season: state.season,
            zoom
          });
        }
      }
    }

    for (const plot of state.plots) {
      if (!visibleRect(plot.x, plot.y, plot.width, plot.height, 200)) continue;
      const screen = worldToScreen(plot.x, plot.y);
      const width = plot.width * tile * zoom;
      const height = plot.height * tile * zoom;
      ctx.save();
      ctx.lineWidth = Math.max(2, 3 * zoom);
      ctx.strokeStyle = plot.isMarket ? '#a87c3f' : plot.color || '#6b9b62';
      ctx.setLineDash(plot.isMarket ? [10 * zoom, 7 * zoom] : []);
      ctx.strokeRect(screen.x + 2, screen.y + 2, width - 4, height - 4);
      ctx.setLineDash([]);
      if (zoom > 0.65) {
        ctx.font = `700 ${Math.max(11, 14 * zoom)}px "Trebuchet MS", sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        const label = plot.isMarket ? '🏪 GEMEINSCHAFTSMARKT' : plot.ownerName ? `${plot.ownerName}` : 'Freie Farmparzelle';
        const labelWidth = ctx.measureText(label).width + 16;
        ctx.fillStyle = 'rgba(255,249,233,.88)';
        roundedRect(screen.x + 8, screen.y + 8, labelWidth, 26 * zoom, 8);
        ctx.fill();
        ctx.fillStyle = '#24512f';
        ctx.fillText(label, screen.x + 16, screen.y + 13 * zoom);
      }
      ctx.restore();
    }

    drawMarket();
    drawGrid();
    const objects = state.objects.filter(object => visibleRect(object.x, object.y, object.width, object.height, 150)).sort((a, b) => (a.y + a.height) - (b.y + b.height));
    for (const object of objects) drawObject(object);
    drawPlayers();
    drawBuildPreview();
  }

  function drawMarket() {
    const market = config.world.market;
    if (!visibleRect(market.x, market.y, market.width, market.height, 200)) return;
    const tile = tileSize();
    const zoom = camera.zoom;
    const stalls = [
      { dx: 6, dy: 6, icon: '🥕', color: '#e76f51' },
      { dx: 31, dy: 6, icon: '🥛', color: '#2a9d8f' },
      { dx: 55, dy: 6, icon: '🌾', color: '#e9c46a' },
      { dx: 6, dy: 29, icon: '🍓', color: '#9b5de5' },
      { dx: 31, dy: 29, icon: '🧺', color: '#457b9d' },
      { dx: 55, dy: 29, icon: '🎃', color: '#ef8354' }
    ];
    for (const stall of stalls) {
      const x = market.x + stall.dx;
      const y = market.y + stall.dy;
      if (!visibleRect(x, y, 5, 3, 100)) continue;
      const screen = worldToScreen(x, y);
      const width = 5 * tile * zoom;
      const height = 3 * tile * zoom;
      if (art) {
        art.drawMarketStall(ctx, screen.x, screen.y, width, height, {
          color: stall.color,
          product: stall.icon,
          time: state.elapsed,
          zoom
        });
        continue;
      }
      ctx.save();
      ctx.fillStyle = 'rgba(36,81,47,.18)';
      ctx.beginPath();
      ctx.ellipse(screen.x + width / 2, screen.y + height * .9, width * .48, height * .18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff4d6';
      roundedRect(screen.x + width * .08, screen.y + height * .35, width * .84, height * .55, 6 * zoom);
      ctx.fill();
      ctx.fillStyle = stall.color;
      ctx.beginPath();
      ctx.moveTo(screen.x, screen.y + height * .38);
      ctx.lineTo(screen.x + width * .5, screen.y);
      ctx.lineTo(screen.x + width, screen.y + height * .38);
      ctx.closePath();
      ctx.fill();
      drawEmoji(stall.icon, screen.x + width / 2, screen.y + height * .62, Math.min(width, height) * .42);
      ctx.restore();
    }
  }

  function drawGrid() {
    if (!buildType && !movingObjectId) return;
    const farm = ownFarm();
    if (!farm || !visibleRect(farm.x, farm.y, farm.width, farm.height, 100)) return;
    const tile = tileSize();
    const zoom = camera.zoom;
    const start = worldToScreen(farm.x, farm.y);
    const end = worldToScreen(farm.x + farm.width, farm.y + farm.height);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.65)';
    ctx.lineWidth = Math.max(1, zoom);
    ctx.setLineDash([5 * zoom, 4 * zoom]);
    for (let x = farm.x; x <= farm.x + farm.width; x += 1) {
      const screenX = worldToScreen(x, farm.y).x;
      ctx.beginPath();
      ctx.moveTo(screenX, Math.max(0, start.y));
      ctx.lineTo(screenX, Math.min(view.height, end.y));
      ctx.stroke();
    }
    for (let y = farm.y; y <= farm.y + farm.height; y += 1) {
      const screenY = worldToScreen(farm.x, y).y;
      ctx.beginPath();
      ctx.moveTo(Math.max(0, start.x), screenY);
      ctx.lineTo(Math.min(view.width, end.x), screenY);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBuildPreview() {
    const preview = previewTile();
    if (!preview) return;
    const ignoreId = movingObjectId || null;
    const valid = canPlaceClient(preview.type, preview.x, preview.y, ignoreId);
    const tile = tileSize();
    const zoom = camera.zoom;
    ctx.save();
    for (let y = preview.y; y < preview.y + preview.height; y += 1) {
      for (let x = preview.x; x < preview.x + preview.width; x += 1) {
        const screen = worldToScreen(x, y);
        ctx.fillStyle = valid ? 'rgba(65,190,100,.48)' : 'rgba(230,80,70,.52)';
        ctx.fillRect(screen.x + 2, screen.y + 2, tile * zoom - 4, tile * zoom - 4);
        ctx.strokeStyle = valid ? '#e9ffe9' : '#fff0ed';
        ctx.lineWidth = 2 * zoom;
        ctx.strokeRect(screen.x + 3, screen.y + 3, tile * zoom - 6, tile * zoom - 6);
      }
    }
    ctx.restore();
  }

  function drawObject(object) {
    const tile = tileSize();
    const zoom = camera.zoom;
    const screen = worldToScreen(object.x, object.y);
    const width = object.width * tile * zoom;
    const height = object.height * tile * zoom;
    const definition = objectDefinition(object);
    const selected = object.id === selectedObjectId;
    if (art) {
      art.drawObject(ctx, object, {
        x: screen.x,
        y: screen.y,
        width,
        height,
        zoom
      }, {
        config,
        state,
        selected,
        time: state.elapsed
      });
      return;
    }
    ctx.save();
    if (selected) {
      ctx.strokeStyle = '#fff3a6';
      ctx.lineWidth = 4 * zoom;
      ctx.setLineDash([8 * zoom, 5 * zoom]);
      ctx.strokeRect(screen.x - 4, screen.y - 4, width + 8, height + 8);
      ctx.setLineDash([]);
    }
    if (object.kind === 'animal') {
      const centerX = screen.x + width / 2;
      const centerY = screen.y + height * .58;
      ctx.fillStyle = 'rgba(36,81,47,.2)';
      ctx.beginPath();
      ctx.ellipse(centerX, screen.y + height * .82, width * .34, height * .12, 0, 0, Math.PI * 2);
      ctx.fill();
      drawEmoji(definition.icon, centerX, centerY, Math.min(width, height) * .82);
      if (object.readyProducts > 0) {
        const product = config.animals[object.type].product;
        ctx.fillStyle = '#fff9e9';
        ctx.beginPath();
        ctx.arc(screen.x + width * .82, screen.y + height * .18, 12 * zoom, 0, Math.PI * 2);
        ctx.fill();
        drawEmoji(config.products[product].icon, screen.x + width * .82, screen.y + height * .18, 17 * zoom);
      }
      if (object.hunger < 30 || object.thirst < 30 || object.happiness < 30) {
        ctx.fillStyle = '#e76f51';
        ctx.beginPath();
        ctx.arc(screen.x + width * .18, screen.y + height * .18, 6 * zoom, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (isFieldObject(object)) {
      ctx.fillStyle = '#8b6245';
      roundedRect(screen.x + 2, screen.y + 2, width - 4, height - 4, 7 * zoom);
      ctx.fill();
      ctx.strokeStyle = '#b98b62';
      ctx.lineWidth = 3 * zoom;
      for (let row = 1; row < 4; row += 1) {
        ctx.beginPath();
        ctx.moveTo(screen.x + 8, screen.y + row * height / 4);
        ctx.lineTo(screen.x + width - 8, screen.y + row * height / 4);
        ctx.stroke();
      }
      if (object.crop) {
        const crop = config.products[object.crop.type];
        const growth = object.crop.ready ? 1 : object.crop.growth;
        const count = Math.max(1, Math.round(growth * 5));
        for (let index = 0; index < count; index += 1) {
          drawEmoji(crop.icon, screen.x + width * (.18 + (index % 3) * .3), screen.y + height * (.3 + Math.floor(index / 3) * .35), Math.min(width, height) * (.18 + growth * .18));
        }
        if (object.crop.ready) {
          ctx.fillStyle = '#fff3a6';
          ctx.font = `800 ${12 * zoom}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText('REIF!', screen.x + width / 2, screen.y - 5);
        }
      }
    } else if (object.type === 'pasture') {
      ctx.fillStyle = 'rgba(102,175,88,.48)';
      roundedRect(screen.x + 2, screen.y + 2, width - 4, height - 4, 10 * zoom);
      ctx.fill();
      ctx.strokeStyle = '#5b9b51';
      ctx.setLineDash([7 * zoom, 5 * zoom]);
      ctx.stroke();
      ctx.setLineDash([]);
      drawEmoji('🌿', screen.x + width / 2, screen.y + height / 2, Math.min(width, height) * .35);
    } else if (object.type === 'path') {
      ctx.fillStyle = '#b98e62';
      ctx.fillRect(screen.x + 2, screen.y + 2, width - 4, height - 4);
    } else if (object.type === 'fence') {
      ctx.strokeStyle = '#8b5e3c';
      ctx.lineWidth = 5 * zoom;
      ctx.beginPath();
      ctx.moveTo(screen.x + width * .2, screen.y + height * .15);
      ctx.lineTo(screen.x + width * .2, screen.y + height * .85);
      ctx.moveTo(screen.x + width * .8, screen.y + height * .15);
      ctx.lineTo(screen.x + width * .8, screen.y + height * .85);
      ctx.moveTo(screen.x + width * .1, screen.y + height * .4);
      ctx.lineTo(screen.x + width * .9, screen.y + height * .4);
      ctx.moveTo(screen.x + width * .1, screen.y + height * .68);
      ctx.lineTo(screen.x + width * .9, screen.y + height * .68);
      ctx.stroke();
    } else if (object.type === 'tree') {
      ctx.fillStyle = '#805b3c';
      ctx.fillRect(screen.x + width * .44, screen.y + height * .52, width * .12, height * .35);
      ctx.fillStyle = '#3f7d4e';
      ctx.beginPath();
      ctx.arc(screen.x + width * .5, screen.y + height * .38, width * .38, 0, Math.PI * 2);
      ctx.arc(screen.x + width * .3, screen.y + height * .48, width * .25, 0, Math.PI * 2);
      ctx.arc(screen.x + width * .7, screen.y + height * .48, width * .25, 0, Math.PI * 2);
      ctx.fill();
    } else if (object.type === 'flowers') {
      drawEmoji('🌸', screen.x + width * .3, screen.y + height * .55, width * .45);
      drawEmoji('🌼', screen.x + width * .7, screen.y + height * .45, width * .4);
    } else {
      const colors = { house: '#e76f51', barn: '#b5654d', coop: '#e9c46a', well: '#457b9d', bench: '#a66b3f' };
      ctx.fillStyle = 'rgba(36,81,47,.18)';
      ctx.beginPath();
      ctx.ellipse(screen.x + width / 2, screen.y + height * .9, width * .46, height * .14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = colors[object.type] || '#e9c46a';
      roundedRect(screen.x + width * .06, screen.y + height * .28, width * .88, height * .65, 7 * zoom);
      ctx.fill();
      if (object.type === 'house' || object.type === 'barn' || object.type === 'coop') {
        ctx.fillStyle = object.type === 'coop' ? '#b87945' : '#813f35';
        ctx.beginPath();
        ctx.moveTo(screen.x, screen.y + height * .35);
        ctx.lineTo(screen.x + width * .5, screen.y);
        ctx.lineTo(screen.x + width, screen.y + height * .35);
        ctx.closePath();
        ctx.fill();
      }
      drawEmoji(definition.icon, screen.x + width / 2, screen.y + height * .58, Math.min(width, height) * .48);
    }
    ctx.restore();
  }

  function drawPlayers() {
    if (!state || !localPos) return;
    const tile = tileSize();
    const zoom = camera.zoom;
    const players = state.players.slice().sort((a, b) => a.y - b.y);
    for (const player of players) {
      let position;
      if (player.id === playerId) {
        position = localPos;
      } else {
        const previous = remotePositions.get(player.id) || { x: player.x, y: player.y };
        previous.x += (player.x - previous.x) * .18;
        previous.y += (player.y - previous.y) * .18;
        remotePositions.set(player.id, previous);
        position = previous;
      }
      if (!visibleRect(position.x - 1, position.y - 1, 2, 2, 100)) continue;
      const screen = worldToScreen(position.x, position.y);
      const radius = 15 * zoom;
      if (art) {
        art.drawPlayer(ctx, player, screen.x, screen.y, zoom, {
          own: player.id === playerId,
          time: state.elapsed
        });
        continue;
      }
      ctx.save();
      if (player.ridingTractor) {
        ctx.fillStyle = '#397d46';
        roundedRect(screen.x - 25 * zoom, screen.y - 5 * zoom, 50 * zoom, 22 * zoom, 6 * zoom);
        ctx.fill();
        ctx.fillStyle = '#263b32';
        for (const wheelX of [-17, 17]) {
          ctx.beginPath();
          ctx.arc(screen.x + wheelX * zoom, screen.y + 18 * zoom, 9 * zoom, 0, Math.PI * 2);
          ctx.fill();
        }
        drawEmoji('🚜', screen.x, screen.y - 12 * zoom, 32 * zoom);
      }
      ctx.fillStyle = 'rgba(36,81,47,.22)';
      ctx.beginPath();
      ctx.ellipse(screen.x, screen.y + 19 * zoom, 18 * zoom, 7 * zoom, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = player.color;
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = player.id === playerId ? 4 * zoom : 2 * zoom;
      ctx.strokeStyle = player.id === playerId ? '#fff3a6' : '#fff9e9';
      ctx.stroke();
      ctx.fillStyle = '#f4c79b';
      ctx.beginPath();
      ctx.arc(screen.x, screen.y - 7 * zoom, 8 * zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f4d35e';
      ctx.beginPath();
      ctx.arc(screen.x, screen.y - 13 * zoom, 10 * zoom, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.font = `700 ${Math.max(10, 12 * zoom)}px "Trebuchet MS", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const label = player.name + (player.online ? '' : ' (offline)');
      const labelWidth = ctx.measureText(label).width + 12;
      ctx.fillStyle = 'rgba(36,81,47,.78)';
      roundedRect(screen.x - labelWidth / 2, screen.y - 43 * zoom, labelWidth, 20 * zoom, 7 * zoom);
      ctx.fill();
      ctx.fillStyle = 'white';
      ctx.fillText(label, screen.x, screen.y - 25 * zoom);
      if (player.emote) drawEmoji(player.emote, screen.x + 25 * zoom, screen.y - 35 * zoom, 25 * zoom);
      ctx.restore();
    }
  }

  function updateHud() {
    if (!state || !config || !localPos) return;
    const me = state.me;
    document.body.classList.toggle('planner', me.mode === 'planner');
    $('coins').textContent = me.coins;
    $('seasonBadge').textContent = `${state.season.icon} ${state.season.name}`;
    $('modeButton').textContent = me.mode === 'planner' ? '📊' : '🧒';
    $('modeButton').title = me.mode === 'planner' ? 'Zum einfachen Modus wechseln' : 'Zum Planer-Modus wechseln';
    $('soundButton').textContent = soundEnabled ? '🔊' : '🔇';
    const plot = plotAt(localPos.x, localPos.y);
    let location = 'Unterwegs auf den Wegen';
    let visit = '';
    if (nearMarketClient()) {
      location = '🏪 Gemeinschaftsmarkt';
    } else if (plot && plot.ownerId) {
      if (plot.ownerId === playerId) location = `🏡 ${plot.ownerName}`;
      else {
        location = `👋 Besuch: ${plot.ownerName}`;
        visit = `Du bist zu Besuch bei ${plot.ownerName}. Füttern und Streicheln sind erlaubt.`;
      }
    } else if (plot && plot.isMarket) {
      location = '🏪 Gemeinschaftsmarkt';
    }
    $('locationBadge').textContent = location;
    $('visitBanner').textContent = visit;
    $('visitBanner').classList.toggle('hidden', !visit);
    let objective = 'Pflege deine Tiere und schau nach deinen Feldern. Tippe ein Objekt in deiner Nähe an.';
    if (buildType) objective = `Bauen: ${objectDefinition({ type: buildType }).name} auswählen und auf ein grünes Rasterfeld tippen.`;
    else if (movingObjectId) objective = 'Tippe auf ein grünes Rasterfeld, um das Objekt zu verschieben. Esc bricht ab.';
    else if (me.basketCount > 0) objective = `Dein Korb ist voll mit ${me.basketCount} Produkten. Lauf zum Markt in der Kartenmitte und verkaufe sie.`;
    else if (me.nearMarket) objective = 'Du bist am Markt! Verkaufe Ernten oder kaufe ein Upgrade.';
    $('objectiveCard').textContent = objective;
    $('buildButton').classList.toggle('active', Boolean(buildType || movingObjectId));
    $('buildButton').disabled = !isOwnFarmHere() && !buildType && !movingObjectId;
    $('tractorButton').classList.toggle('hidden', !me.upgrades.includes('tractor'));
    $('tractorButton').classList.toggle('active', me.ridingTractor);
    const market = config.world.market;
    const marketX = market.x + market.width / 2;
    const marketY = market.y + market.height / 2;
    const dx = marketX - localPos.x;
    const dy = marketY - localPos.y;
    const arrows = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];
    const arrow = arrows[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
    const showArrow = showMarketArrow || me.basketCount > 0;
    $('marketArrow').classList.toggle('hidden', !showArrow);
    $('marketArrow').textContent = me.nearMarket ? '🏪 Du bist am Markt!' : `🏪 Markt ${arrow} ${Math.round(Math.hypot(dx, dy))} Felder`;
  }

  function showToast(message) {
    const toast = $('toast');
    toast.textContent = message;
    toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add('hidden'), 4500);
  }

  function showFact(fact) {
    const card = $('factCard');
    card.innerHTML = `<strong>💡 Gut zu wissen</strong><br>${escapeHtml(fact)}`;
    card.classList.remove('hidden');
    clearTimeout(factTimer);
    factTimer = setTimeout(() => card.classList.add('hidden'), 7000);
  }

  function openPanel(kind) {
    panelKind = kind;
    $('panel').classList.remove('hidden');
    renderPanel();
  }

  function closePanel(cancelBuilding = true) {
    panelKind = null;
    $('panel').classList.add('hidden');
    if (cancelBuilding) {
      buildType = null;
      movingObjectId = null;
    }
    updateHud();
  }

  function statRow(label, value) {
    const numeric = clamp(Math.round(value), 0, 100);
    return `<div class="statRow"><span>${escapeHtml(label)}</span><div class="statTrack"><div class="statFill ${numeric < 30 ? 'low' : ''}" style="width:${numeric}%"></div></div><span>${numeric}</span></div>`;
  }

  function productRows(products) {
    return Object.entries(config.products).filter(([key]) => products && products[key] > 0).map(([key, product]) => {
      return `<div class="inventoryRow"><span>${product.icon}</span><span>${escapeHtml(product.name)}</span><strong>${products[key]}</strong><span>${products[key] * product.price} 🪙</span></div>`;
    }).join('') || '<p class="muted">Hier ist noch nichts.</p>';
  }

  function ledgerHtml() {
    if (!state.me.ledger || !state.me.ledger.length) return '';
    return `<section class="panelSection plannerOnly"><h3>📊 Kassenbuch</h3><div class="ledgerList">${state.me.ledger.slice(0, 12).map(entry => `<div class="ledgerRow"><span>${escapeHtml(entry.text)}</span><strong class="${entry.amount >= 0 ? 'good' : 'warning'}">${entry.amount >= 0 ? '+' : ''}${entry.amount} 🪙</strong></div>`).join('')}</div></section>`;
  }

  function renderPanel() {
    if (!panelKind || !state || !config) return;
    const scroll = $('panelBody').scrollTop;
    if (panelKind === 'build') renderBuildPanel();
    else if (panelKind === 'bag') renderBagPanel();
    else if (panelKind === 'market') renderMarketPanel();
    else if (panelKind === 'upgrades') renderUpgradePanel();
    else if (panelKind === 'map') renderMapPanel();
    else if (panelKind === 'object') renderObjectPanel();
    $('panelBody').scrollTop = scroll;
  }

  function renderBuildPanel() {
    $('panelTitle').textContent = '🏗️ Was möchtest du bauen?';
    const tabHtml = [['animals', '🐔 Tiere'], ['buildings', '🏡 Gebäude'], ['fields', '🥕 Felder'], ['deco', '🌸 Deko']].map(([id, label]) => `<button data-tab="${id}" class="${catalogTab === id ? 'active' : ''}">${label}</button>`).join('');
    let entries;
    if (catalogTab === 'animals') entries = Object.entries(config.animals);
    else if (catalogTab === 'buildings') entries = Object.entries(config.buildings).filter(([, definition]) => ['Gebäude', 'Tierbereich'].includes(definition.category));
    else if (catalogTab === 'fields') entries = Object.entries(config.fields || {});
    else entries = Object.entries(config.buildings).filter(([, definition]) => definition.category === 'Deko');
    const items = entries.map(([type, definition]) => {
      const size = footprint(type);
      const details = definition.crop ? `${definition.growthSeconds}s · Ertrag ${definition.yield}` : `${size.width}×${size.height}`;
      return `<button class="catalogItem ${buildType === type ? 'selected' : ''}" data-build-type="${type}"><span class="catalogIcon">${definition.icon}</span><strong>${escapeHtml(definition.name)}</strong><small>${definition.cost} 🪙 · ${details}</small>${definition.description ? `<span class="catalogDescription">${escapeHtml(definition.description)}</span>` : ''}</button>`;
    }).join('');
    $('panelBody').innerHTML = `<p class="panelText">Wähle etwas aus. Danach tippe auf ein <strong>grünes</strong> Feld deines Hofs. Rote Felder sind belegt.</p><div class="catalogTabs">${tabHtml}</div><div class="catalogGrid">${items}</div><div class="factBox">Das Raster rastet immer ein. Du kannst Objekte später antippen und verschieben.</div><button class="smallButton danger" data-action="cancel-build">Bau-Modus beenden</button>`;
  }

  function renderBagPanel() {
    const me = state.me;
    $('panelTitle').textContent = '🧺 Korb und Scheune';
    const percent = Math.min(100, Math.round(me.basketCount / me.capacity * 100));
    $('panelBody').innerHTML = `<p class="panelText">Im Korb: <strong>${me.basketCount} / ${me.capacity}</strong> Produkte</p><div class="capacityTrack"><div class="capacityFill" style="width:${percent}%"></div></div><p class="muted">Ist der Korb voll, landet die Ernte automatisch und sicher in der Scheune. Nichts geht verloren.</p><section class="panelSection"><h3>Im Korb</h3><div class="inventoryList">${productRows(me.basket)}</div></section><section class="panelSection"><h3>In der Scheune</h3><div class="inventoryList">${productRows(me.storage)}</div></section><section class="panelSection"><h3>Verkaufen</h3><p class="panelText">${me.nearMarket ? 'Du bist am Markt und kannst verkaufen.' : `Der Markt ist noch etwa ${me.marketDistance} Felder entfernt. Lauf mit dem Joystick dorthin.`}</p><button class="smallButton primarySmall" data-action="sell" data-scope="basket" ${!me.nearMarket || !me.basketCount ? 'disabled' : ''}>Korb verkaufen</button><button class="smallButton primarySmall" data-action="sell" data-scope="all" ${!me.nearMarket || (!me.basketCount && !me.storageCount) ? 'disabled' : ''}>Alles verkaufen</button><button class="smallButton" data-action="show-market">Markt-Richtung zeigen</button></section>${ledgerHtml()}`;
  }

  function renderMarketPanel() {
    const me = state.me;
    $('panelTitle').textContent = '🏪 Gemeinschaftsmarkt';
    const prices = Object.entries(config.products).map(([, product]) => `<div class="priceRow"><span>${product.icon}</span><span>${escapeHtml(product.name)}</span><strong>${product.price} 🪙</strong></div>`).join('');
    $('panelBody').innerHTML = `<p class="panelText">${me.nearMarket ? '<span class="good">Du bist nah genug zum Handeln.</span>' : `<span class="warning">Lauf zuerst zum Markt.</span> Noch etwa ${me.marketDistance} Felder.`}</p><div class="factBox">Alle Preise bleiben fest. So kannst du in Ruhe rechnen und sparen.</div><section class="panelSection"><h3>Feste Preise</h3><div class="priceList">${prices}</div></section><section class="panelSection"><h3>Deine Ernte verkaufen</h3><button class="smallButton primarySmall" data-action="sell" data-scope="basket" ${!me.nearMarket || !me.basketCount ? 'disabled' : ''}>Korb verkaufen</button><button class="smallButton primarySmall" data-action="sell" data-scope="storage" ${!me.nearMarket || !me.storageCount ? 'disabled' : ''}>Scheune verkaufen</button><button class="smallButton primarySmall" data-action="sell" data-scope="all" ${!me.nearMarket || (!me.basketCount && !me.storageCount) ? 'disabled' : ''}>Alles verkaufen</button></section><section class="panelSection"><h3>Upgrades</h3><button class="smallButton" data-action="open-upgrades">Schubkarre & Traktor ansehen</button></section>${ledgerHtml()}`;
  }

  function renderUpgradePanel() {
    const me = state.me;
    $('panelTitle').textContent = '⬆️ Praktische Upgrades';
    const cards = Object.entries(config.upgrades).map(([key, upgrade]) => {
      const owned = me.upgrades.includes(key);
      return `<section class="upgradeCard ${owned ? 'owned' : ''}"><h3>${upgrade.icon} ${escapeHtml(upgrade.name)}</h3><p class="panelText">${escapeHtml(upgrade.description)}</p><p><strong>${owned ? 'Gehört dir bereits' : `${upgrade.cost} 🪙`}</strong></p>${owned ? (key === 'tractor' ? `<button class="smallButton primarySmall" data-action="toggle-tractor">${me.ridingTractor ? 'Absteigen' : 'Traktor starten'}</button>` : '') : `<button class="smallButton primarySmall" data-action="buy-upgrade" data-upgrade="${key}" ${!me.nearMarket || me.coins < upgrade.cost ? 'disabled' : ''}>Am Markt kaufen</button>`}</section>`;
    }).join('');
    $('panelBody').innerHTML = `<p class="panelText">${me.nearMarket ? 'Du bist am Markt.' : 'Kaufen kannst du direkt am Markt. Lauf mit dem Joystick dorthin.'}</p>${cards}<button class="smallButton" data-action="show-market">Markt-Richtung zeigen</button>`;
  }

  function renderMapPanel() {
    $('panelTitle').textContent = '🗺️ Unsere gemeinsame Karte';
    const players = state.players.map(player => `<div class="priceRow"><span style="color:${escapeHtml(player.color)}">●</span><span>${escapeHtml(player.name)}</span><small>${player.online ? 'online' : 'offline'}</small></div>`).join('');
    $('panelBody').innerHTML = `<canvas id="miniMap" class="miniMap" width="720" height="440"></canvas><p class="muted">Die Karte zeigt nur die Orientierung. Zum Besuchen läufst du einfach über die Wege – es gibt keinen Teleporter.</p><section class="panelSection"><h3>Spieler auf der Karte</h3><div class="priceList">${players}</div></section><button class="smallButton primarySmall" data-action="show-market">🏪 Richtung zum Markt</button><section class="panelSection"><h3>Kurz grüßen</h3><button class="smallButton" data-emote="👋">👋</button><button class="smallButton" data-emote="❤️">❤️</button><button class="smallButton" data-emote="🎉">🎉</button><button class="smallButton" data-emote="🌻">🌻</button></section>`;
    drawMiniMap();
  }

  function drawMiniMap() {
    const mini = $('miniMap');
    if (!mini || !config || !state || !localPos) return;
    const miniCtx = mini.getContext('2d');
    const width = mini.width;
    const height = mini.height;
    const scale = Math.min(width / config.world.width, height / config.world.height);
    const offsetX = (width - config.world.width * scale) / 2;
    const offsetY = (height - config.world.height * scale) / 2;
    miniCtx.fillStyle = '#c9b77e';
    miniCtx.fillRect(0, 0, width, height);
    for (const plot of state.plots) {
      miniCtx.fillStyle = plot.isMarket ? '#e9c46a' : plot.color ? `${plot.color}88` : '#91c77d';
      miniCtx.fillRect(offsetX + plot.x * scale, offsetY + plot.y * scale, plot.width * scale, plot.height * scale);
      miniCtx.strokeStyle = plot.isMarket ? '#a87c3f' : '#5d8c55';
      miniCtx.lineWidth = 2;
      miniCtx.strokeRect(offsetX + plot.x * scale, offsetY + plot.y * scale, plot.width * scale, plot.height * scale);
    }
    for (const player of state.players) {
      const position = player.id === playerId ? localPos : player;
      miniCtx.fillStyle = player.color;
      miniCtx.beginPath();
      miniCtx.arc(offsetX + position.x * scale, offsetY + position.y * scale, player.id === playerId ? 10 : 7, 0, Math.PI * 2);
      miniCtx.fill();
      if (player.id === playerId) {
        miniCtx.strokeStyle = 'white';
        miniCtx.lineWidth = 4;
        miniCtx.stroke();
      }
    }
    miniCtx.fillStyle = '#24512f';
    miniCtx.font = 'bold 22px sans-serif';
    miniCtx.textAlign = 'center';
    miniCtx.fillText('🏪 MARKT', offsetX + (config.world.market.x + config.world.market.width / 2) * scale, offsetY + (config.world.market.y + 4) * scale);
  }

  function renderObjectPanel() {
    const object = selectedObject();
    if (!object) {
      closePanel(false);
      return;
    }
    const definition = objectDefinition(object);
    const own = object.ownerId === playerId;
    const owner = state.players.find(player => player.id === object.ownerId);
    const near = nearObjectClient(object);
    $('panelTitle').textContent = `${definition.icon} ${definition.name}`;
    let html = `<p class="panelText">${own ? 'Das gehört zu deinem Hof.' : `Das gehört zu ${escapeHtml(owner ? owner.name : 'einem anderen Hof')}.`}</p>`;
    if (!near) html += '<p class="warning">Lauf näher heran, um damit zu interagieren.</p>';
    if (object.kind === 'animal') {
      const animal = config.animals[object.type];
      const progress = Math.min(100, Math.round(object.productionProgress / animal.productionSeconds * 100));
      html += `<section class="panelSection"><h3>Wie geht es dem Tier?</h3>${statRow('🌾 Satt', object.hunger)}${statRow('💧 Durst', object.thirst)}${statRow('🤗 Zufrieden', object.happiness)}${statRow('🧼 Sauber', object.cleanliness)}</section><section class="panelSection"><h3>Produkt: ${config.products[animal.product].icon} ${escapeHtml(config.products[animal.product].name)}</h3><div class="progressTrack"><div class="progressFill" style="width:${progress}%"></div></div><p class="muted">Bereit zum Einsammeln: <strong>${object.readyProducts}</strong> (maximal 3)</p></section><div class="factBox">💡 ${escapeHtml(animal.fact)}</div><section class="panelSection"><h3>Pflegen</h3><div class="actionGrid"><button class="smallButton" data-action="care" data-care="feed" data-id="${object.id}" ${!near || (own && state.me.coins < animal.feedCost) ? 'disabled' : ''}>🌾 Füttern ${own ? `(${animal.feedCost} 🪙)` : '(Besuch gratis)'}</button><button class="smallButton" data-action="care" data-care="water" data-id="${object.id}" ${!near || !own ? 'disabled' : ''}>💧 Tränken</button><button class="smallButton" data-action="care" data-care="pet" data-id="${object.id}" ${!near ? 'disabled' : ''}>🤗 Streicheln</button><button class="smallButton" data-action="care" data-care="clean" data-id="${object.id}" ${!near || !own ? 'disabled' : ''}>🧼 Sauber machen</button></div>${!own ? '<p class="muted">Als Besucher darfst du füttern und streicheln.</p>' : ''}</section>${own ? `<button class="smallButton primarySmall" data-action="collect" data-id="${object.id}" ${!near || object.readyProducts < 1 ? 'disabled' : ''}>${config.products[animal.product].icon} Produkt einsammeln</button><div class="actionGrid"><button class="smallButton" data-action="move-object" data-id="${object.id}" ${!near ? 'disabled' : ''}>↔️ Verschieben</button><button class="smallButton danger" data-action="remove-object" data-id="${object.id}" ${!near ? 'disabled' : ''}>🗑️ Abbauen</button></div>` : ''}`;
    } else if (isFieldObject(object)) {
      const crop = object.crop;
      const field = config.fields[object.type];
      const growth = crop ? Math.round(crop.growth * 100) : 0;
      const product = config.products[field.crop];
      html += `<section class="panelSection"><h3>Feldstatus</h3><p>${product.icon} <strong>${escapeHtml(product.name)}</strong> · Saatgut ${field.seedCost} 🪙 · Ertrag ${field.yield}</p>${crop ? `<p>${crop.ready ? '<strong class="good">reif zur Ernte</strong>' : `${growth}% gewachsen`}</p><div class="progressTrack"><div class="progressFill" style="width:${growth}%"></div></div><p class="muted">${crop.wateredUntil > state.elapsed ? '💧 Gut gegossen – wächst schneller.' : 'Noch nicht gegossen.'}</p>` : '<p>Das Feld ist frei für neue Samen.</p>'}</section><div class="factBox">💡 ${escapeHtml(product.fact || field.description)}</div>${own ? `<div class="actionGrid"><button class="smallButton" data-action="plant" data-id="${object.id}" ${!near || crop || state.me.coins < field.seedCost ? 'disabled' : ''}>🌱 Samen pflanzen (${field.seedCost} 🪙)</button><button class="smallButton" data-action="water" data-id="${object.id}" ${!near || !crop || crop.ready ? 'disabled' : ''}>💧 Gießen</button><button class="smallButton primarySmall" data-action="harvest" data-id="${object.id}" ${!near || !crop || !crop.ready ? 'disabled' : ''}>🧺 Ernten</button><button class="smallButton" data-action="move-object" data-id="${object.id}" ${!near ? 'disabled' : ''}>↔️ Verschieben</button><button class="smallButton danger" data-action="remove-object" data-id="${object.id}" ${!near ? 'disabled' : ''}>🗑️ Abbauen</button></div>` : '<p class="muted">Nur der Hofbesitzer darf hier pflanzen und ernten.</p>'}`;
    } else {
      html += `<p class="panelText">Rastergröße: ${object.width} × ${object.height} Felder</p>`;
      if (own) html += `<div class="actionGrid"><button class="smallButton" data-action="move-object" data-id="${object.id}" ${!near ? 'disabled' : ''}>↔️ Verschieben</button><button class="smallButton danger" data-action="remove-object" data-id="${object.id}" ${!near ? 'disabled' : ''}>🗑️ Abbauen</button></div><p class="muted">Beim Abbau gibt es die Hälfte der gezahlten Münzen zurück.</p>`;
      else html += '<p class="muted">Besucher können dieses Objekt nicht verändern.</p>';
    }
    $('panelBody').innerHTML = html;
  }

  async function handlePanelAction(event) {
    const tab = event.target.closest('[data-tab]');
    if (tab) {
      catalogTab = tab.dataset.tab;
      renderPanel();
      return;
    }
    const build = event.target.closest('[data-build-type]');
    if (build) {
      buildType = build.dataset.buildType;
      movingObjectId = null;
      selectedObjectId = null;
      renderPanel();
      updateHud();
      showToast('Jetzt auf ein grünes Rasterfeld deines Hofs tippen.');
      return;
    }
    const emote = event.target.closest('[data-emote]');
    if (emote) {
      await sendCommand({ type: 'emote', emote: emote.dataset.emote });
      return;
    }
    const button = event.target.closest('[data-action]');
    if (!button || button.disabled) return;
    const action = button.dataset.action;
    const id = button.dataset.id;
    if (action === 'cancel-build') {
      buildType = null;
      movingObjectId = null;
      closePanel(false);
      updateHud();
    } else if (action === 'care') {
      await sendCommand({ type: 'care', objectId: id, care: button.dataset.care });
    } else if (action === 'collect') {
      await sendCommand({ type: 'collect', objectId: id });
    } else if (action === 'plant') {
      await sendCommand({ type: 'plant', objectId: id });
    } else if (action === 'water') {
      await sendCommand({ type: 'water', objectId: id });
    } else if (action === 'harvest') {
      await sendCommand({ type: 'harvest', objectId: id });
    } else if (action === 'sell') {
      await sendCommand({ type: 'sell', scope: button.dataset.scope });
    } else if (action === 'buy-upgrade') {
      await sendCommand({ type: 'buyUpgrade', upgrade: button.dataset.upgrade });
    } else if (action === 'toggle-tractor') {
      await sendCommand({ type: 'toggleTractor' });
    } else if (action === 'open-upgrades') {
      openPanel('upgrades');
    } else if (action === 'show-market') {
      showMarketArrow = true;
      closePanel(false);
      updateHud();
      showToast('Der Pfeil oben zeigt dir den Weg. Lauf einfach los!');
    } else if (action === 'move-object') {
      movingObjectId = id;
      buildType = null;
      selectedObjectId = id;
      closePanel(false);
      updateHud();
      showToast('Tippe auf ein grünes Rasterfeld, um das Objekt zu verschieben.');
    } else if (action === 'remove-object') {
      if (window.confirm('Dieses Objekt wirklich abbauen?')) {
        const result = await sendCommand({ type: 'removeObject', objectId: id });
        if (result) {
          selectedObjectId = null;
          closePanel(false);
        }
      }
    }
  }

  function objectAt(x, y) {
    if (!state) return null;
    const objects = state.objects.slice().sort((a, b) => (b.y + b.height) - (a.y + a.height));
    return objects.find(object => x >= object.x && x <= object.x + object.width && y >= object.y && y <= object.y + object.height) || null;
  }

  function handleCanvasTap(screenX, screenY) {
    if (!state || !config) return;
    const world = screenToWorld(screenX, screenY);
    if (buildType) {
      const size = footprint(buildType);
      const x = Math.floor(world.x - (size.width - 1) / 2);
      const y = Math.floor(world.y - (size.height - 1) / 2);
      sendCommand({ type: 'build', buildType, x, y });
      return;
    }
    if (movingObjectId) {
      const object = selectedObject();
      if (!object) {
        movingObjectId = null;
        return;
      }
      const x = Math.floor(world.x - (object.width - 1) / 2);
      const y = Math.floor(world.y - (object.height - 1) / 2);
      sendCommand({ type: 'moveObject', objectId: movingObjectId, x, y }).then(result => {
        if (result) {
          movingObjectId = null;
          updateHud();
        }
      });
      return;
    }
    const object = objectAt(world.x, world.y);
    if (object) {
      selectedObjectId = object.id;
      openPanel('object');
    } else {
      selectedObjectId = null;
      closePanel(false);
    }
  }

  function updatePointer(event) {
    const rect = canvas.getBoundingClientRect();
    const screenX = event.clientX - rect.left;
    const screenY = event.clientY - rect.top;
    const world = screenToWorld(screenX, screenY);
    pointerWorld = { x: world.x, y: world.y, inside: true };
  }

  function zoomBy(factor) {
    camera.zoom = clamp(camera.zoom * factor, 0.55, 1.8);
    snapCamera();
  }

  function playSound(kind) {
    if (!soundEnabled) return;
    try {
      audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
      if (audioContext.state === 'suspended') audioContext.resume();
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const now = audioContext.currentTime;
      const frequency = kind === 'error' ? 180 : kind === 'join' ? 520 : 420;
      oscillator.frequency.setValueAtTime(frequency, now);
      if (kind === 'join' || kind === 'action') oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.5, now + .12);
      gain.gain.setValueAtTime(.0001, now);
      gain.gain.exponentialRampToValueAtTime(.08, now + .015);
      gain.gain.exponentialRampToValueAtTime(.0001, now + .18);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(now);
      oscillator.stop(now + .2);
    } catch (error) {
      return;
    }
  }

  function bindEvents() {
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        joystick = { x: 0, y: 0, active: false, pointerId: null };
        keys = Object.create(null);
        sendMovement(true);
      }
    });
    window.addEventListener('blur', () => {
      keys = Object.create(null);
      joystick.x = 0;
      joystick.y = 0;
      sendMovement(true);
    });
    document.querySelectorAll('.modeChoice').forEach(choice => {
      choice.addEventListener('click', () => {
        document.querySelectorAll('.modeChoice').forEach(item => item.classList.remove('selected'));
        choice.classList.add('selected');
        choice.querySelector('input').checked = true;
      });
    });
    $('joinButton').addEventListener('click', () => joinGame());
    $('playerName').addEventListener('keydown', event => {
      if (event.key === 'Enter') joinGame();
    });
    $('newFarmerButton').addEventListener('click', () => {
      clearSession();
      showJoin();
      $('playerName').focus();
    });
    $('helpButton').addEventListener('click', () => $('helpModal').classList.remove('hidden'));
    $('helpClose').addEventListener('click', () => $('helpModal').classList.add('hidden'));
    $('helpModal').addEventListener('click', event => {
      if (event.target === $('helpModal')) $('helpModal').classList.add('hidden');
    });
    $('modeButton').addEventListener('click', () => {
      if (!state) return;
      sendCommand({ type: 'setMode', mode: state.me.mode === 'planner' ? 'easy' : 'planner' });
    });
    $('soundButton').addEventListener('click', () => {
      soundEnabled = !soundEnabled;
      localStorage.setItem('mylittlefarm.sound', soundEnabled ? 'on' : 'off');
      updateHud();
      if (soundEnabled) playSound('action');
    });
    $('panelClose').addEventListener('click', () => closePanel());
    $('panelBody').addEventListener('click', handlePanelAction);
    $('buildButton').addEventListener('click', () => {
      if (!isOwnFarmHere()) {
        showToast('Geh zuerst auf deinen eigenen Hof. Dort kannst du bauen.');
        return;
      }
      buildType = null;
      movingObjectId = null;
      openPanel('build');
    });
    $('bagButton').addEventListener('click', () => openPanel('bag'));
    $('marketButton').addEventListener('click', () => openPanel('market'));
    $('upgradeButton').addEventListener('click', () => openPanel('upgrades'));
    $('mapButton').addEventListener('click', () => openPanel('map'));
    $('tractorButton').addEventListener('click', () => sendCommand({ type: 'toggleTractor' }));
    $('zoomIn').addEventListener('click', () => zoomBy(1.2));
    $('zoomOut').addEventListener('click', () => zoomBy(1 / 1.2));

    const joystickElement = $('joystick');
    const updateJoystick = event => {
      const rect = joystickElement.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      let dx = event.clientX - centerX;
      let dy = event.clientY - centerY;
      const length = Math.hypot(dx, dy);
      const max = rect.width * .32;
      if (length > max) {
        dx = dx / length * max;
        dy = dy / length * max;
      }
      joystick.x = dx / max;
      joystick.y = dy / max;
      $('joystickKnob').style.transform = `translate(${dx}px, ${dy}px)`;
      sendMovement(true);
    };
    joystickElement.addEventListener('pointerdown', event => {
      event.preventDefault();
      event.stopPropagation();
      joystick.active = true;
      joystick.pointerId = event.pointerId;
      joystickElement.setPointerCapture(event.pointerId);
      updateJoystick(event);
      playSound('action');
    });
    joystickElement.addEventListener('pointermove', event => {
      if (joystick.active && event.pointerId === joystick.pointerId) updateJoystick(event);
    });
    const releaseJoystick = event => {
      if (event.pointerId !== joystick.pointerId) return;
      joystick = { x: 0, y: 0, active: false, pointerId: null };
      $('joystickKnob').style.transform = 'translate(0, 0)';
      sendMovement(true);
    };
    joystickElement.addEventListener('pointerup', releaseJoystick);
    joystickElement.addEventListener('pointercancel', releaseJoystick);

    canvas.addEventListener('pointerdown', event => {
      if (!state) return;
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 1) {
        pointerStart = { x: event.clientX, y: event.clientY, at: Date.now() };
        updatePointer(event);
      } else if (pointers.size === 2) {
        const points = Array.from(pointers.values());
        pinchDistance = distance(points[0].x, points[0].y, points[1].x, points[1].y);
        pointerStart = null;
      }
    });
    canvas.addEventListener('pointermove', event => {
      if (pointers.has(event.pointerId)) pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      updatePointer(event);
      if (pointers.size === 2) {
        const points = Array.from(pointers.values());
        const newDistance = distance(points[0].x, points[0].y, points[1].x, points[1].y);
        if (pinchDistance > 0) zoomBy(newDistance / pinchDistance);
        pinchDistance = newDistance;
        pointerStart = null;
      }
    });
    const releasePointer = event => {
      if (!pointers.has(event.pointerId)) return;
      const wasSingle = pointers.size === 1;
      pointers.delete(event.pointerId);
      if (wasSingle && pointerStart) {
        const movement = distance(event.clientX, event.clientY, pointerStart.x, pointerStart.y);
        if (movement < 14 && Date.now() - pointerStart.at < 700) handleCanvasTap(event.clientX, event.clientY);
      }
      pointerStart = null;
      pinchDistance = 0;
    };
    canvas.addEventListener('pointerup', releasePointer);
    canvas.addEventListener('pointercancel', releasePointer);
    canvas.addEventListener('pointerleave', () => {
      if (!pointers.size) pointerWorld.inside = false;
    });
    canvas.addEventListener('wheel', event => {
      event.preventDefault();
      zoomBy(event.deltaY < 0 ? 1.1 : 1 / 1.1);
    }, { passive: false });
    canvas.addEventListener('contextmenu', event => event.preventDefault());

    document.addEventListener('keydown', event => {
      const tag = event.target && event.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
      keys[key] = true;
      if (!state) return;
      if (key === 'b') $('buildButton').click();
      else if (key === 'i') openPanel('bag');
      else if (key === 'm') openPanel('market');
      else if (key === 'escape') {
        buildType = null;
        movingObjectId = null;
        closePanel(false);
        $('helpModal').classList.add('hidden');
        updateHud();
      } else if (key === '+' || key === '=') zoomBy(1.2);
      else if (key === '-') zoomBy(1 / 1.2);
      sendMovement(true);
    });
    document.addEventListener('keyup', event => {
      keys[event.key.toLowerCase()] = false;
      sendMovement(true);
    });
  }

  function frame() {
    const now = Date.now();
    const dt = Math.min(.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    updatePrediction(dt);
    updateCamera(dt);
    drawWorld();
    requestAnimationFrame(frame);
  }

  async function init() {
    bindEvents();
    resize();
    requestAnimationFrame(frame);
    setInterval(pollState, 450);
    setInterval(() => sendMovement(false), 100);
    try {
      const result = await api('/api/config');
      config = result.config;
      await resumeSession();
    } catch (error) {
      showJoin(`Der Hofserver ist nicht erreichbar: ${error.message}`);
    }
  }

  init();
})();
