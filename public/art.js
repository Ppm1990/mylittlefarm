(function (global) {
  'use strict';

  const TAU = Math.PI * 2;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function hash(x, y) {
    const value = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    return value - Math.floor(value);
  }

  function roundedPath(ctx, x, y, width, height, radius) {
    const r = Math.max(0, Math.min(radius, Math.abs(width) / 2, Math.abs(height) / 2));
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

  function fillRound(ctx, x, y, width, height, radius, color) {
    roundedPath(ctx, x, y, width, height, radius);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function strokeRound(ctx, x, y, width, height, radius, color, lineWidth) {
    roundedPath(ctx, x, y, width, height, radius);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }

  function circle(ctx, x, y, radius, color) {
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, radius), 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function ellipse(ctx, x, y, rx, ry, color, rotation) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rotation || 0, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function polygon(ctx, points, color) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let index = 1; index < points.length; index += 1) ctx.lineTo(points[index][0], points[index][1]);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function line(ctx, x1, y1, x2, y2, color, width) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function shadow(ctx, x, y, width, height) {
    ellipse(ctx, x + width / 2, y + height * 0.9, width * 0.43, height * 0.12, 'rgba(39,73,43,.20)');
  }

  function drawGroundTile(ctx, x, y, size, options) {
    const plot = options.plot;
    const season = options.season || { index: 1 };
    const seasonIndex = typeof season.index === 'number' ? season.index : 1;
    const checker = (options.tileX + options.tileY) % 2;
    let color = checker ? '#c7ae7d' : '#ceb587';
    if (plot && plot.isMarket) color = checker ? '#dfca96' : '#e5d29f';
    else if (plot) {
      const palettes = [
        ['#8fc77d', '#96cd83'],
        ['#82bd70', '#8ac477'],
        ['#b5bd72', '#bec47b'],
        ['#d5e2d5', '#dce7dc']
      ];
      color = palettes[seasonIndex][checker];
    }
    ctx.fillStyle = color;
    ctx.fillRect(x, y, size, size);
    if (plot && !plot.isMarket && plot.color) {
      ctx.save();
      ctx.globalAlpha = 0.09;
      ctx.fillStyle = plot.color;
      ctx.fillRect(x, y, size, size);
      ctx.restore();
    }
    const detail = Math.max(1, size / 48);
    if (size > 9) {
      if (!plot) {
        for (let index = 0; index < 2; index += 1) {
          const px = x + hash(options.tileX + index, options.tileY) * size;
          const py = y + hash(options.tileX, options.tileY + index + 4) * size;
          ellipse(ctx, px, py, 1.8 * detail, 1.1 * detail, index ? '#ad956d' : '#e2cda1');
        }
      } else if (plot.isMarket) {
        ctx.save();
        ctx.globalAlpha = 0.22;
        line(ctx, x, y + size * 0.5, x + size, y + size * 0.5, '#b3945e', Math.max(0.5, detail));
        line(ctx, x + size * 0.5, y, x + size * 0.5, y + size, '#b3945e', Math.max(0.5, detail));
        ctx.restore();
      } else {
        for (let index = 0; index < 2; index += 1) {
          const px = x + (0.2 + hash(options.tileX + index * 3, options.tileY) * 0.65) * size;
          const py = y + (0.25 + hash(options.tileX, options.tileY + index * 5) * 0.65) * size;
          const grass = seasonIndex === 3 ? '#b7cfc0' : seasonIndex === 2 ? '#8e9c55' : '#5e9e58';
          line(ctx, px, py + 2 * detail, px - 1.5 * detail, py - 2 * detail, grass, Math.max(0.6, detail));
          line(ctx, px, py + 2 * detail, px + 2 * detail, py - 1.5 * detail, grass, Math.max(0.6, detail));
        }
        if (seasonIndex === 0 && hash(options.tileX, options.tileY) > 0.87) {
          circle(ctx, x + size * 0.72, y + size * 0.28, Math.max(1, size * 0.035), '#fff4b0');
        }
        if (seasonIndex === 2 && hash(options.tileX, options.tileY) > 0.9) {
          ellipse(ctx, x + size * 0.7, y + size * 0.7, size * 0.05, size * 0.025, '#c97b45', 0.5);
        }
      }
    }
  }

  function drawProduct(ctx, product, x, y, size) {
    const aliases = {
      '🥚': 'egg', '🥛': 'milk', '🧶': 'wool', '🍄': 'truffle',
      '🥕': 'carrot', '🎃': 'pumpkin', '🥔': 'potato', '🌾': 'wheat',
      '🥬': 'cabbage', '🍓': 'strawberry', '🌽': 'corn', '🍎': 'strawberry',
      '🧺': 'wheat', '🌻': 'sunflower', '🚜': 'tractor'
    };
    const key = aliases[product] || product;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 32, size / 32);
    ctx.lineWidth = 1.4;
    ctx.lineJoin = 'round';
    if (key === 'egg') {
      ellipse(ctx, 0, 1, 9, 12, '#fff8e7');
      ctx.strokeStyle = '#d8c9a8';
      ctx.beginPath();
      ctx.ellipse(0, 1, 9, 12, 0, 0, TAU);
      ctx.stroke();
      ellipse(ctx, -3, -4, 2.2, 3.5, 'rgba(255,255,255,.8)');
    } else if (key === 'milk') {
      polygon(ctx, [[-8, -10], [5, -10], [9, -5], [9, 12], [-8, 12]], '#f8fcff');
      polygon(ctx, [[-8, -10], [0, -14], [5, -10]], '#d9eef5');
      ctx.fillStyle = '#79b9d2';
      ctx.fillRect(-8, -2, 17, 6);
      ctx.strokeStyle = '#9ab7c2';
      ctx.strokeRect(-8, -10, 17, 22);
    } else if (key === 'wool') {
      circle(ctx, -5, 1, 8, '#f3ead7');
      circle(ctx, 4, -3, 9, '#fff7e8');
      circle(ctx, 6, 6, 8, '#e9ddc7');
      ctx.strokeStyle = '#c6b698';
      ctx.beginPath();
      ctx.arc(0, 2, 7, 0.2, Math.PI * 1.7);
      ctx.stroke();
    } else if (key === 'truffle') {
      ellipse(ctx, 0, 3, 11, 8, '#70503e');
      circle(ctx, -4, 0, 1.5, '#a47d5d');
      circle(ctx, 4, 4, 1.8, '#a47d5d');
      circle(ctx, 1, -2, 1.2, '#a47d5d');
    } else if (key === 'carrot') {
      polygon(ctx, [[-7, -1], [7, -1], [1, 15]], '#ef8b35');
      line(ctx, -3, 3, 3, 2, '#d66d28', 1.2);
      line(ctx, -1, 7, 2, 6, '#d66d28', 1.2);
      polygon(ctx, [[-2, -1], [-8, -13], [-3, -11], [0, -2]], '#4e9b51');
      polygon(ctx, [[1, -1], [2, -15], [6, -11], [4, -1]], '#67b45d');
      polygon(ctx, [[3, 0], [10, -10], [10, -5], [5, 2]], '#3f8748');
    } else if (key === 'pumpkin') {
      ellipse(ctx, 0, 4, 13, 10, '#e98a35');
      ellipse(ctx, -5, 4, 5, 10, '#f3a043');
      ellipse(ctx, 5, 4, 5, 10, '#d9752d');
      ctx.fillStyle = '#557743';
      ctx.fillRect(-2, -8, 4, 6);
      line(ctx, 0, -7, 6, -11, '#557743', 2);
    } else if (key === 'potato') {
      ellipse(ctx, 0, 2, 12, 8, '#c98e5a', -0.2);
      circle(ctx, -5, 0, 1.3, '#8e6547');
      circle(ctx, 4, 4, 1.4, '#8e6547');
      circle(ctx, 5, -2, 1, '#8e6547');
    } else if (key === 'wheat') {
      line(ctx, 0, 14, 0, -12, '#a77b35', 2);
      for (let index = 0; index < 4; index += 1) {
        const py = -9 + index * 5;
        ellipse(ctx, -4, py, 3, 5, '#e5bd55', -0.5);
        ellipse(ctx, 4, py + 2, 3, 5, '#f0cd68', 0.5);
      }
      line(ctx, 0, 5, -8, -2, '#7e9b4c', 2);
      line(ctx, 0, 9, 8, 2, '#7e9b4c', 2);
    } else if (key === 'cabbage') {
      circle(ctx, 0, 3, 12, '#5c9e55');
      circle(ctx, -4, 0, 8, '#7fbd68');
      circle(ctx, 5, 1, 7, '#9bcd78');
      ctx.strokeStyle = '#4f8748';
      ctx.beginPath();
      ctx.arc(0, 3, 7, 0.2, Math.PI * 1.6);
      ctx.stroke();
    } else if (key === 'strawberry') {
      polygon(ctx, [[-10, -3], [10, -3], [7, 6], [0, 14], [-7, 6]], '#e94f64');
      polygon(ctx, [[-8, -3], [-3, -9], [0, -4], [5, -10], [9, -3]], '#4e9b51');
      circle(ctx, -4, 2, 1, '#ffe9a6');
      circle(ctx, 4, 2, 1, '#ffe9a6');
      circle(ctx, 0, 7, 1, '#ffe9a6');
    } else if (key === 'corn') {
      ellipse(ctx, 0, 1, 7, 13, '#f2c94c');
      for (let index = -2; index <= 2; index += 1) line(ctx, -5, index * 4, 5, index * 4, '#d9a92e', 0.8);
      polygon(ctx, [[-6, -9], [-13, 2], [-8, 13], [-3, 7]], '#67a84f');
      polygon(ctx, [[6, -9], [13, 2], [8, 13], [3, 7]], '#4e914a');
    } else if (key === 'sunflower') {
      for (let index = 0; index < 8; index += 1) {
        const angle = index * TAU / 8;
        ellipse(ctx, Math.cos(angle) * 9, Math.sin(angle) * 9, 4, 7, '#f4c84a', angle);
      }
      circle(ctx, 0, 0, 7, '#795337');
    } else if (key === 'tractor') {
      fillRound(ctx, -13, -2, 25, 11, 3, '#4c9451');
      circle(ctx, -8, 10, 7, '#34443d');
      circle(ctx, 9, 10, 5, '#34443d');
      circle(ctx, -8, 10, 3, '#d7c36a');
      circle(ctx, 9, 10, 2, '#d7c36a');
    } else {
      circle(ctx, 0, 0, 12, '#f4d35e');
      ctx.fillStyle = '#24512f';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(key || '?').slice(0, 1), 0, 1);
    }
    ctx.restore();
  }

  function drawWindow(ctx, x, y, width, height) {
    fillRound(ctx, x, y, width, height, Math.min(width, height) * 0.12, '#bfe4e5');
    ctx.strokeStyle = '#fff4d6';
    ctx.lineWidth = Math.max(1, width * 0.09);
    ctx.strokeRect(x, y, width, height);
    line(ctx, x + width / 2, y, x + width / 2, y + height, '#fff4d6', Math.max(1, width * 0.07));
    line(ctx, x, y + height / 2, x + width, y + height / 2, '#fff4d6', Math.max(1, width * 0.07));
  }

  function drawCottage(ctx, x, y, width, height, options) {
    const opts = options || {};
    const wall = opts.wall || '#f4d8a7';
    const roof = opts.roof || '#b85445';
    const trim = opts.trim || '#fff0cf';
    const unit = Math.min(width, height);
    shadow(ctx, x, y, width, height);
    fillRound(ctx, x + width * 0.1, y + height * 0.36, width * 0.8, height * 0.5, unit * 0.035, wall);
    ctx.strokeStyle = opts.outline || '#724c3b';
    ctx.lineWidth = Math.max(1, unit * 0.018);
    ctx.strokeRect(x + width * 0.1, y + height * 0.36, width * 0.8, height * 0.5);
    polygon(ctx, [[x + width * 0.03, y + height * 0.4], [x + width * 0.5, y + height * 0.05], [x + width * 0.97, y + height * 0.4]], roof);
    polygon(ctx, [[x + width * 0.03, y + height * 0.4], [x + width * 0.5, y + height * 0.05], [x + width * 0.5, y + height * 0.16], [x + width * 0.14, y + height * 0.4]], opts.roofLight || '#d06b52');
    line(ctx, x + width * 0.03, y + height * 0.4, x + width * 0.97, y + height * 0.4, opts.outline || '#724c3b', Math.max(1, unit * 0.025));
    if (width > 65) {
      for (let index = 1; index < 4; index += 1) {
        const py = y + height * (0.12 + index * 0.065);
        line(ctx, x + width * (0.25 - index * 0.04), py, x + width * (0.75 + index * 0.04), py, 'rgba(105,48,42,.35)', Math.max(0.7, unit * 0.01));
      }
    }
    const doorWidth = width * (opts.barn ? 0.3 : 0.16);
    const doorX = x + width * 0.5 - doorWidth / 2;
    fillRound(ctx, doorX, y + height * 0.57, doorWidth, height * 0.29, unit * 0.02, opts.door || '#76503b');
    if (opts.barn) {
      line(ctx, doorX, y + height * 0.57, doorX + doorWidth, y + height * 0.86, trim, Math.max(1, unit * 0.025));
      line(ctx, doorX + doorWidth, y + height * 0.57, doorX, y + height * 0.86, trim, Math.max(1, unit * 0.025));
      line(ctx, doorX + doorWidth / 2, y + height * 0.57, doorX + doorWidth / 2, y + height * 0.86, trim, Math.max(1, unit * 0.018));
      drawWindow(ctx, x + width * 0.42, y + height * 0.25, width * 0.16, height * 0.12);
    } else {
      circle(ctx, doorX + doorWidth * 0.78, y + height * 0.72, Math.max(1, unit * 0.018), '#f4d35e');
      drawWindow(ctx, x + width * 0.18, y + height * 0.51, width * 0.16, height * 0.16);
      drawWindow(ctx, x + width * 0.66, y + height * 0.51, width * 0.16, height * 0.16);
      ctx.fillStyle = opts.timber || '#9a6848';
      ctx.fillRect(x + width * 0.1, y + height * 0.46, width * 0.8, Math.max(1, height * 0.025));
      ctx.fillRect(x + width * 0.17, y + height * 0.37, Math.max(1, width * 0.025), height * 0.48);
      ctx.fillRect(x + width * 0.8, y + height * 0.37, Math.max(1, width * 0.025), height * 0.48);
    }
    if (opts.chimney) {
      ctx.fillStyle = '#8d5748';
      ctx.fillRect(x + width * 0.72, y + height * 0.08, width * 0.1, height * 0.2);
      ctx.fillStyle = '#c47b5e';
      ctx.fillRect(x + width * 0.7, y + height * 0.07, width * 0.14, height * 0.035);
    }
    if (opts.flowers) {
      for (const fx of [0.22, 0.74]) {
        ctx.fillStyle = '#8b5b3d';
        ctx.fillRect(x + width * fx, y + height * 0.68, width * 0.13, height * 0.045);
        circle(ctx, x + width * (fx + 0.03), y + height * 0.66, unit * 0.025, '#f27d8d');
        circle(ctx, x + width * (fx + 0.09), y + height * 0.66, unit * 0.025, '#f7cf4a');
      }
    }
  }

  function drawCoop(ctx, x, y, width, height, time) {
    drawCottage(ctx, x, y, width, height, { wall: '#d99a5b', roof: '#a94f42', roofLight: '#c96b50', door: '#69503b', trim: '#f7e4bd' });
    polygon(ctx, [[x + width * 0.43, y + height * 0.84], [x + width * 0.62, y + height * 0.84], [x + width * 0.78, y + height * 0.98], [x + width * 0.55, y + height * 0.98]], '#b77b4e');
    ctx.strokeStyle = '#806344';
    ctx.lineWidth = Math.max(1, width * 0.012);
    for (let index = 0; index < 4; index += 1) {
      const px = x + width * (0.72 + index * 0.06);
      line(ctx, px, y + height * 0.58, px, y + height * 0.9, '#806344', Math.max(1, width * 0.012));
    }
    line(ctx, x + width * 0.7, y + height * 0.65, x + width * 0.96, y + height * 0.65, '#806344', Math.max(1, width * 0.012));
    circle(ctx, x + width * 0.86, y + height * 0.53 + Math.sin(time * 3) * height * 0.015, width * 0.045, '#fff4df');
  }

  function drawStable(ctx, x, y, width, height) {
    drawCottage(ctx, x, y, width, height, { wall: '#a96f47', roof: '#59634d', roofLight: '#78816a', door: '#4e3c31', timber: '#69462f', trim: '#e9d7b4' });
    ctx.strokeStyle = '#e8d6ad';
    ctx.lineWidth = Math.max(1, width * 0.018);
    ctx.beginPath();
    ctx.arc(x + width * 0.5, y + height * 0.29, width * 0.07, 0.2, Math.PI * 1.8);
    ctx.stroke();
    for (let index = 0; index < 5; index += 1) {
      const px = x + width * (0.04 + index * 0.23);
      line(ctx, px, y + height * 0.72, px, y + height * 0.96, '#80613f', Math.max(1, width * 0.015));
    }
    line(ctx, x + width * 0.03, y + height * 0.8, x + width * 0.97, y + height * 0.8, '#a08050', Math.max(1, width * 0.018));
  }

  function drawPigsty(ctx, x, y, width, height) {
    drawCottage(ctx, x, y, width, height, { wall: '#d99a8d', roof: '#85534b', roofLight: '#ad6c5d', door: '#674b42', trim: '#f4d5bd' });
    ellipse(ctx, x + width * 0.78, y + height * 0.9, width * 0.18, height * 0.07, '#8b6650');
    circle(ctx, x + width * 0.74, y + height * 0.87, width * 0.025, '#b58a6c');
    circle(ctx, x + width * 0.84, y + height * 0.91, width * 0.02, '#b58a6c');
  }

  function drawSheepfold(ctx, x, y, width, height) {
    drawCottage(ctx, x, y, width, height, { wall: '#c5b18e', roof: '#687465', roofLight: '#8b9680', door: '#665444', trim: '#eee0c4' });
    for (let index = 0; index < 3; index += 1) {
      const px = x + width * (0.18 + index * 0.3);
      const py = y + height * 0.9;
      circle(ctx, px, py, width * 0.055, '#f5f0df');
      circle(ctx, px + width * 0.045, py - height * 0.025, width * 0.04, '#fff8e9');
      circle(ctx, px + width * 0.07, py + height * 0.005, width * 0.025, '#625c50');
    }
  }

  function drawSilo(ctx, x, y, width, height) {
    shadow(ctx, x, y, width, height);
    const left = x + width * 0.25;
    const top = y + height * 0.17;
    const bodyWidth = width * 0.5;
    const bodyHeight = height * 0.7;
    fillRound(ctx, left, top, bodyWidth, bodyHeight, width * 0.08, '#b8c9c4');
    ellipse(ctx, left + bodyWidth / 2, top, bodyWidth / 2, height * 0.09, '#d8e1d8');
    ellipse(ctx, left + bodyWidth / 2, top + bodyHeight, bodyWidth / 2, height * 0.045, '#8fa9a3');
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.fillRect(left + bodyWidth * 0.18, top + height * 0.03, bodyWidth * 0.12, bodyHeight * 0.9);
    ctx.strokeStyle = '#718f89';
    ctx.lineWidth = Math.max(1, width * 0.018);
    for (let index = 1; index < 4; index += 1) line(ctx, left, top + bodyHeight * index / 4, left + bodyWidth, top + bodyHeight * index / 4, '#819c96', Math.max(1, width * 0.012));
    line(ctx, left + bodyWidth * 0.72, top + height * 0.06, left + bodyWidth * 0.72, top + bodyHeight * 0.94, '#607b76', Math.max(1, width * 0.018));
    line(ctx, left + bodyWidth * 0.9, top + height * 0.06, left + bodyWidth * 0.9, top + bodyHeight * 0.94, '#607b76', Math.max(1, width * 0.018));
    for (let index = 0; index < 7; index += 1) line(ctx, left + bodyWidth * 0.72, top + height * (0.1 + index * 0.1), left + bodyWidth * 0.9, top + height * (0.1 + index * 0.1), '#607b76', Math.max(1, width * 0.012));
  }

  function drawWindmill(ctx, x, y, width, height, time) {
    shadow(ctx, x, y, width, height);
    polygon(ctx, [[x + width * 0.32, y + height * 0.88], [x + width * 0.42, y + height * 0.25], [x + width * 0.62, y + height * 0.25], [x + width * 0.72, y + height * 0.88]], '#e2c28f');
    polygon(ctx, [[x + width * 0.32, y + height * 0.88], [x + width * 0.42, y + height * 0.25], [x + width * 0.5, y + height * 0.25], [x + width * 0.46, y + height * 0.88]], '#f1d9ae');
    ellipse(ctx, x + width * 0.52, y + height * 0.24, width * 0.15, height * 0.08, '#705443');
    fillRound(ctx, x + width * 0.45, y + height * 0.7, width * 0.14, height * 0.18, 2, '#76513b');
    drawWindow(ctx, x + width * 0.47, y + height * 0.43, width * 0.1, height * 0.1);
    const cx = x + width * 0.52;
    const cy = y + height * 0.25;
    const length = Math.min(width, height) * 0.39;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(time * 0.35);
    for (let index = 0; index < 4; index += 1) {
      ctx.rotate(Math.PI / 2);
      line(ctx, 0, 0, 0, -length, '#6d4c38', Math.max(1, width * 0.025));
      polygon(ctx, [[-width * 0.025, -length * 0.25], [-width * 0.12, -length * 0.9], [width * 0.02, -length], [width * 0.04, -length * 0.3]], '#f7e8c7');
      line(ctx, -width * 0.08, -length * 0.75, width * 0.025, -length * 0.75, '#b58b62', Math.max(1, width * 0.012));
    }
    circle(ctx, 0, 0, width * 0.045, '#5d4436');
    ctx.restore();
  }

  function drawGreenhouse(ctx, x, y, width, height) {
    shadow(ctx, x, y, width, height);
    ctx.save();
    ctx.globalAlpha = 0.82;
    polygon(ctx, [[x + width * 0.06, y + height * 0.86], [x + width * 0.06, y + height * 0.38], [x + width * 0.5, y + height * 0.06], [x + width * 0.94, y + height * 0.38], [x + width * 0.94, y + height * 0.86]], '#b9e1d5');
    ctx.restore();
    ctx.strokeStyle = '#f4f1d8';
    ctx.lineWidth = Math.max(1, width * 0.018);
    ctx.beginPath();
    ctx.moveTo(x + width * 0.06, y + height * 0.86);
    ctx.lineTo(x + width * 0.06, y + height * 0.38);
    ctx.lineTo(x + width * 0.5, y + height * 0.06);
    ctx.lineTo(x + width * 0.94, y + height * 0.38);
    ctx.lineTo(x + width * 0.94, y + height * 0.86);
    ctx.closePath();
    ctx.stroke();
    for (let index = 1; index < 4; index += 1) {
      const px = x + width * (0.06 + index * 0.22);
      line(ctx, px, y + height * 0.32, px, y + height * 0.86, '#f4f1d8', Math.max(1, width * 0.012));
    }
    line(ctx, x + width * 0.06, y + height * 0.56, x + width * 0.94, y + height * 0.56, '#f4f1d8', Math.max(1, width * 0.012));
    line(ctx, x + width * 0.5, y + height * 0.06, x + width * 0.5, y + height * 0.86, '#f4f1d8', Math.max(1, width * 0.012));
    for (let index = 0; index < 5; index += 1) {
      const px = x + width * (0.16 + index * 0.17);
      line(ctx, px, y + height * 0.82, px, y + height * 0.65, '#4c8c51', Math.max(1, width * 0.015));
      circle(ctx, px - width * 0.025, y + height * 0.68, width * 0.035, '#72b85e');
      circle(ctx, px + width * 0.025, y + height * 0.73, width * 0.035, '#72b85e');
    }
  }

  function drawFarmShop(ctx, x, y, width, height) {
    drawCottage(ctx, x, y, width, height, { wall: '#f1d39e', roof: '#4f8790', roofLight: '#72a7a5', door: '#725043', trim: '#fff0cf' });
    const awningY = y + height * 0.43;
    for (let index = 0; index < 6; index += 1) {
      ctx.fillStyle = index % 2 ? '#fff1d2' : '#d95f50';
      ctx.fillRect(x + width * (0.08 + index * 0.14), awningY, width * 0.14, height * 0.12);
      circle(ctx, x + width * (0.15 + index * 0.14), awningY + height * 0.12, width * 0.07, index % 2 ? '#fff1d2' : '#d95f50');
    }
    fillRound(ctx, x + width * 0.12, y + height * 0.72, width * 0.76, height * 0.15, 2, '#9a6542');
    for (let index = 0; index < 3; index += 1) {
      const px = x + width * (0.25 + index * 0.25);
      drawProduct(ctx, ['carrot', 'strawberry', 'pumpkin'][index], px, y + height * 0.7, Math.min(width, height) * 0.16);
    }
    ctx.fillStyle = '#24512f';
    ctx.font = `bold ${Math.max(7, width * 0.07)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('HOF', x + width * 0.5, y + height * 0.32);
  }

  function drawPasture(ctx, x, y, width, height) {
    fillRound(ctx, x + 2, y + 2, width - 4, height - 4, Math.min(width, height) * 0.08, 'rgba(99,174,85,.38)');
    ctx.save();
    ctx.setLineDash([Math.max(3, width * 0.025), Math.max(2, width * 0.015)]);
    strokeRound(ctx, x + 4, y + 4, width - 8, height - 8, Math.min(width, height) * 0.06, '#4f8748', Math.max(1, width * 0.012));
    ctx.restore();
    for (let index = 0; index < 6; index += 1) {
      const px = x + width * (0.08 + index * 0.16);
      line(ctx, px, y + height * 0.12, px, y + height * 0.25, '#795b3d', Math.max(1, width * 0.015));
      line(ctx, px, y + height * 0.75, px, y + height * 0.9, '#795b3d', Math.max(1, width * 0.015));
    }
    line(ctx, x + width * 0.06, y + height * 0.18, x + width * 0.94, y + height * 0.18, '#a07b4d', Math.max(1, width * 0.015));
    line(ctx, x + width * 0.06, y + height * 0.83, x + width * 0.94, y + height * 0.83, '#a07b4d', Math.max(1, width * 0.015));
    for (let index = 0; index < 8; index += 1) {
      const px = x + width * (0.15 + hash(index, 2) * 0.7);
      const py = y + height * (0.3 + hash(index, 7) * 0.35);
      line(ctx, px, py, px - width * 0.015, py - height * 0.05, '#4f8748', Math.max(1, width * 0.01));
      line(ctx, px, py, px + width * 0.02, py - height * 0.04, '#4f8748', Math.max(1, width * 0.01));
    }
    fillRound(ctx, x + width * 0.65, y + height * 0.43, width * 0.2, height * 0.1, 2, '#7ba9b0');
  }

  function drawWell(ctx, x, y, width, height) {
    shadow(ctx, x, y, width, height);
    ellipse(ctx, x + width * 0.5, y + height * 0.76, width * 0.34, height * 0.16, '#8b9690');
    ellipse(ctx, x + width * 0.5, y + height * 0.7, width * 0.27, height * 0.1, '#5b9fb0');
    ctx.strokeStyle = '#d4d7c8';
    ctx.lineWidth = Math.max(1, width * 0.035);
    ctx.beginPath();
    ctx.ellipse(x + width * 0.5, y + height * 0.76, width * 0.34, height * 0.16, 0, 0, Math.PI);
    ctx.stroke();
    line(ctx, x + width * 0.25, y + height * 0.68, x + width * 0.25, y + height * 0.25, '#795239', Math.max(1, width * 0.04));
    line(ctx, x + width * 0.75, y + height * 0.68, x + width * 0.75, y + height * 0.25, '#795239', Math.max(1, width * 0.04));
    polygon(ctx, [[x + width * 0.12, y + height * 0.3], [x + width * 0.5, y + height * 0.05], [x + width * 0.88, y + height * 0.3]], '#b85445');
    line(ctx, x + width * 0.5, y + height * 0.27, x + width * 0.5, y + height * 0.58, '#5e4938', Math.max(1, width * 0.015));
    fillRound(ctx, x + width * 0.43, y + height * 0.55, width * 0.14, height * 0.13, 2, '#9a6a45');
  }

  function drawBench(ctx, x, y, width, height) {
    shadow(ctx, x, y, width, height);
    for (let index = 0; index < 3; index += 1) fillRound(ctx, x + width * 0.08, y + height * (0.3 + index * 0.14), width * 0.84, height * 0.1, 2, index % 2 ? '#b97b4e' : '#ca9060');
    line(ctx, x + width * 0.2, y + height * 0.6, x + width * 0.15, y + height * 0.9, '#59645a', Math.max(1, width * 0.035));
    line(ctx, x + width * 0.8, y + height * 0.6, x + width * 0.85, y + height * 0.9, '#59645a', Math.max(1, width * 0.035));
    line(ctx, x + width * 0.15, y + height * 0.25, x + width * 0.15, y + height * 0.65, '#59645a', Math.max(1, width * 0.03));
    line(ctx, x + width * 0.85, y + height * 0.25, x + width * 0.85, y + height * 0.65, '#59645a', Math.max(1, width * 0.03));
  }

  function drawFence(ctx, x, y, width, height) {
    const post = Math.max(2, width * 0.1);
    ctx.fillStyle = '#8b5e3c';
    ctx.fillRect(x + width * 0.18, y + height * 0.12, post, height * 0.78);
    ctx.fillRect(x + width * 0.72, y + height * 0.12, post, height * 0.78);
    ctx.fillStyle = '#c18a55';
    ctx.fillRect(x + width * 0.06, y + height * 0.35, width * 0.88, height * 0.1);
    ctx.fillRect(x + width * 0.06, y + height * 0.63, width * 0.88, height * 0.1);
    line(ctx, x + width * 0.18, y + height * 0.12, x + width * 0.18 + post, y + height * 0.12, '#e0ae70', Math.max(1, width * 0.025));
  }

  function drawPath(ctx, x, y, width, height) {
    fillRound(ctx, x + 1, y + 1, width - 2, height - 2, width * 0.12, '#b98e62');
    for (let index = 0; index < 4; index += 1) {
      const px = x + width * (0.2 + (index % 2) * 0.45);
      const py = y + height * (0.22 + Math.floor(index / 2) * 0.45);
      ellipse(ctx, px, py, width * 0.16, height * 0.12, index % 2 ? '#d2ae7d' : '#c69d6d', hash(index, 4));
    }
  }

  function drawTree(ctx, x, y, width, height, time, fruit) {
    shadow(ctx, x, y, width, height);
    const sway = Math.sin(time * 1.4 + x * 0.01) * width * 0.025;
    ctx.fillStyle = '#805b3c';
    ctx.fillRect(x + width * 0.44, y + height * 0.5, width * 0.13, height * 0.38);
    line(ctx, x + width * 0.5, y + height * 0.65, x + width * 0.32, y + height * 0.45, '#805b3c', Math.max(1, width * 0.06));
    line(ctx, x + width * 0.52, y + height * 0.6, x + width * 0.7, y + height * 0.4, '#805b3c', Math.max(1, width * 0.05));
    circle(ctx, x + width * 0.5 + sway, y + height * 0.3, width * 0.31, '#3f7d4e');
    circle(ctx, x + width * 0.28 + sway, y + height * 0.43, width * 0.25, '#4e9154');
    circle(ctx, x + width * 0.72 + sway, y + height * 0.43, width * 0.25, '#357047');
    circle(ctx, x + width * 0.48 + sway, y + height * 0.18, width * 0.22, '#65a85c');
    circle(ctx, x + width * 0.36 + sway, y + height * 0.25, width * 0.1, 'rgba(185,220,124,.45)');
    if (fruit) {
      for (let index = 0; index < 5; index += 1) circle(ctx, x + width * (0.3 + hash(index, 8) * 0.42) + sway, y + height * (0.25 + hash(index, 3) * 0.28), Math.max(1.5, width * 0.045), '#e85d4f');
    }
  }

  function drawFlowers(ctx, x, y, width, height) {
    const colors = ['#f27d8d', '#f7cf4a', '#a88be0'];
    for (let index = 0; index < 3; index += 1) {
      const px = x + width * (0.25 + index * 0.25);
      const py = y + height * (0.48 + (index % 2) * 0.12);
      line(ctx, px, y + height * 0.85, px, py, '#4c8c51', Math.max(1, width * 0.035));
      for (let petal = 0; petal < 5; petal += 1) {
        const angle = petal * TAU / 5;
        circle(ctx, px + Math.cos(angle) * width * 0.09, py + Math.sin(angle) * width * 0.09, width * 0.065, colors[index]);
      }
      circle(ctx, px, py, width * 0.045, '#f7e6a2');
    }
  }

  function drawScarecrow(ctx, x, y, width, height) {
    shadow(ctx, x, y, width, height);
    line(ctx, x + width * 0.5, y + height * 0.25, x + width * 0.5, y + height * 0.95, '#795239', Math.max(2, width * 0.08));
    line(ctx, x + width * 0.12, y + height * 0.45, x + width * 0.88, y + height * 0.45, '#795239', Math.max(2, width * 0.07));
    polygon(ctx, [[x + width * 0.28, y + height * 0.35], [x + width * 0.72, y + height * 0.35], [x + width * 0.65, y + height * 0.68], [x + width * 0.35, y + height * 0.68]], '#e76f51');
    circle(ctx, x + width * 0.5, y + height * 0.25, width * 0.17, '#e8bd80');
    circle(ctx, x + width * 0.44, y + height * 0.23, Math.max(1, width * 0.018), '#3e3a32');
    circle(ctx, x + width * 0.56, y + height * 0.23, Math.max(1, width * 0.018), '#3e3a32');
    polygon(ctx, [[x + width * 0.25, y + height * 0.15], [x + width * 0.75, y + height * 0.15], [x + width * 0.63, y + height * 0.03], [x + width * 0.38, y + height * 0.03]], '#e9c46a');
    line(ctx, x + width * 0.15, y + height * 0.45, x + width * 0.05, y + height * 0.55, '#e9c46a', Math.max(1, width * 0.025));
    line(ctx, x + width * 0.85, y + height * 0.45, x + width * 0.95, y + height * 0.55, '#e9c46a', Math.max(1, width * 0.025));
  }

  function drawBeehive(ctx, x, y, width, height, time) {
    shadow(ctx, x, y, width, height);
    for (let index = 0; index < 3; index += 1) fillRound(ctx, x + width * 0.2, y + height * (0.38 + index * 0.16), width * 0.6, height * 0.15, width * 0.03, index % 2 ? '#e5ad45' : '#f2c45e');
    polygon(ctx, [[x + width * 0.14, y + height * 0.38], [x + width * 0.5, y + height * 0.15], [x + width * 0.86, y + height * 0.38]], '#9b6a3e');
    ellipse(ctx, x + width * 0.5, y + height * 0.72, width * 0.09, height * 0.045, '#5d4434');
    for (let index = 0; index < 3; index += 1) {
      const angle = time * 2 + index * 2.1;
      const px = x + width * 0.5 + Math.cos(angle) * width * 0.38;
      const py = y + height * 0.35 + Math.sin(angle) * height * 0.22;
      ellipse(ctx, px, py, width * 0.035, height * 0.02, '#f4cf4a', angle);
      line(ctx, px - width * 0.02, py - height * 0.02, px - width * 0.04, py - height * 0.05, 'rgba(255,255,255,.8)', Math.max(0.5, width * 0.01));
    }
  }

  function drawPond(ctx, x, y, width, height, time) {
    ellipse(ctx, x + width * 0.5, y + height * 0.55, width * 0.47, height * 0.38, '#6b9e68');
    ellipse(ctx, x + width * 0.5, y + height * 0.53, width * 0.42, height * 0.32, '#65b4c4');
    ellipse(ctx, x + width * 0.43, y + height * 0.43, width * 0.25, height * 0.1, 'rgba(190,235,230,.45)', -0.15);
    ctx.strokeStyle = 'rgba(230,250,240,.65)';
    ctx.lineWidth = Math.max(1, width * 0.012);
    for (let index = 0; index < 2; index += 1) {
      ctx.beginPath();
      ctx.ellipse(x + width * 0.5, y + height * 0.55, width * (0.15 + index * 0.12) + Math.sin(time + index) * 2, height * (0.08 + index * 0.06), 0, 0, TAU);
      ctx.stroke();
    }
    ellipse(ctx, x + width * 0.32, y + height * 0.5, width * 0.09, height * 0.035, '#5b9e62', -0.2);
    circle(ctx, x + width * 0.32, y + height * 0.47, width * 0.025, '#f7d7e2');
    for (let index = 0; index < 4; index += 1) {
      const px = x + width * (0.12 + index * 0.25);
      line(ctx, px, y + height * 0.75, px + width * 0.02, y + height * 0.35, '#527c4d', Math.max(1, width * 0.015));
      ellipse(ctx, px + width * 0.02, y + height * 0.34, width * 0.025, height * 0.07, '#8a6845', -0.2);
    }
  }

  function drawHayBale(ctx, x, y, width, height) {
    shadow(ctx, x, y, width, height);
    fillRound(ctx, x + width * 0.08, y + height * 0.25, width * 0.84, height * 0.58, height * 0.2, '#d9ad51');
    ctx.strokeStyle = '#a77b35';
    ctx.lineWidth = Math.max(1, width * 0.015);
    for (let index = 1; index < 4; index += 1) line(ctx, x + width * (0.08 + index * 0.21), y + height * 0.28, x + width * (0.08 + index * 0.21), y + height * 0.8, '#a77b35', Math.max(1, width * 0.012));
    ellipse(ctx, x + width * 0.2, y + height * 0.54, width * 0.1, height * 0.22, '#e8c36a');
    ctx.beginPath();
    ctx.arc(x + width * 0.2, y + height * 0.54, width * 0.055, 0, Math.PI * 1.7);
    ctx.stroke();
  }

  function drawLamp(ctx, x, y, width, height, time) {
    shadow(ctx, x, y, width, height);
    line(ctx, x + width * 0.5, y + height * 0.35, x + width * 0.5, y + height * 0.92, '#4e5b50', Math.max(2, width * 0.07));
    circle(ctx, x + width * 0.5, y + height * 0.25, width * (0.25 + Math.sin(time * 2) * 0.015), 'rgba(255,224,130,.18)');
    fillRound(ctx, x + width * 0.32, y + height * 0.12, width * 0.36, height * 0.28, width * 0.05, '#f7d36a');
    ctx.strokeStyle = '#4e5b50';
    ctx.lineWidth = Math.max(1, width * 0.035);
    ctx.strokeRect(x + width * 0.32, y + height * 0.12, width * 0.36, height * 0.28);
    polygon(ctx, [[x + width * 0.25, y + height * 0.12], [x + width * 0.5, y + height * 0.02], [x + width * 0.75, y + height * 0.12]], '#4e5b50');
  }

  function drawStructure(ctx, object, x, y, width, height, options) {
    const time = options.time || 0;
    switch (object.type) {
      case 'house': drawCottage(ctx, x, y, width, height, { chimney: true, flowers: true }); break;
      case 'barn': drawCottage(ctx, x, y, width, height, { wall: '#b85f4d', roof: '#654b43', roofLight: '#835c4d', barn: true, door: '#704536', trim: '#f5e3c2' }); break;
      case 'coop': drawCoop(ctx, x, y, width, height, time); break;
      case 'stable': drawStable(ctx, x, y, width, height); break;
      case 'pigsty': drawPigsty(ctx, x, y, width, height); break;
      case 'sheepfold': drawSheepfold(ctx, x, y, width, height); break;
      case 'silo': drawSilo(ctx, x, y, width, height); break;
      case 'windmill': drawWindmill(ctx, x, y, width, height, time); break;
      case 'greenhouse': drawGreenhouse(ctx, x, y, width, height); break;
      case 'farmShop': drawFarmShop(ctx, x, y, width, height); break;
      case 'pasture': drawPasture(ctx, x, y, width, height); break;
      case 'well': drawWell(ctx, x, y, width, height); break;
      case 'bench': drawBench(ctx, x, y, width, height); break;
      case 'fence': drawFence(ctx, x, y, width, height); break;
      case 'path': drawPath(ctx, x, y, width, height); break;
      case 'tree': drawTree(ctx, x, y, width, height, time, false); break;
      case 'orchard': drawTree(ctx, x, y, width, height, time, true); break;
      case 'flowers': drawFlowers(ctx, x, y, width, height); break;
      case 'scarecrow': drawScarecrow(ctx, x, y, width, height); break;
      case 'beehive': drawBeehive(ctx, x, y, width, height, time); break;
      case 'pond': drawPond(ctx, x, y, width, height, time); break;
      case 'hayBale': drawHayBale(ctx, x, y, width, height); break;
      case 'lamp': drawLamp(ctx, x, y, width, height, time); break;
      default:
        shadow(ctx, x, y, width, height);
        fillRound(ctx, x + width * 0.1, y + height * 0.25, width * 0.8, height * 0.6, width * 0.06, '#d99a5b');
        polygon(ctx, [[x + width * 0.05, y + height * 0.3], [x + width * 0.5, y + height * 0.05], [x + width * 0.95, y + height * 0.3]], '#a94f42');
        drawWindow(ctx, x + width * 0.4, y + height * 0.45, width * 0.2, height * 0.2);
    }
  }

  function drawCrop(ctx, type, x, y, size, growth) {
    const s = size * (0.35 + growth * 0.65);
    if (type === 'carrot') {
      line(ctx, x, y + s * 0.35, x, y - s * 0.45, '#4c9651', Math.max(1, s * 0.08));
      line(ctx, x, y - s * 0.1, x - s * 0.3, y - s * 0.5, '#67b45d', Math.max(1, s * 0.08));
      line(ctx, x, y - s * 0.1, x + s * 0.3, y - s * 0.5, '#67b45d', Math.max(1, s * 0.08));
      if (growth > 0.35) polygon(ctx, [[x - s * 0.2, y + s * 0.15], [x + s * 0.2, y + s * 0.15], [x, y + s * 0.65]], '#ef8b35');
    } else if (type === 'potato') {
      circle(ctx, x - s * 0.2, y, s * 0.28, '#5c9e55');
      circle(ctx, x + s * 0.2, y - s * 0.1, s * 0.3, '#75b65e');
      circle(ctx, x, y - s * 0.3, s * 0.25, '#8bc66c');
      if (growth > 0.5) {
        ellipse(ctx, x - s * 0.22, y + s * 0.35, s * 0.18, s * 0.12, '#c98e5a');
        ellipse(ctx, x + s * 0.2, y + s * 0.38, s * 0.18, s * 0.12, '#b97b4e');
      }
    } else if (type === 'wheat') {
      for (let index = -1; index <= 1; index += 1) {
        const px = x + index * s * 0.22;
        line(ctx, px, y + s * 0.45, px, y - s * 0.5, '#a77b35', Math.max(1, s * 0.06));
        ellipse(ctx, px, y - s * 0.42, s * 0.1, s * 0.25, '#e5bd55', index * 0.2);
      }
    } else if (type === 'cabbage') {
      circle(ctx, x, y + s * 0.1, s * 0.42, '#5c9e55');
      circle(ctx, x - s * 0.12, y, s * 0.3, '#7fbd68');
      circle(ctx, x + s * 0.15, y + s * 0.05, s * 0.27, '#9bcd78');
    } else if (type === 'strawberry') {
      circle(ctx, x - s * 0.22, y, s * 0.25, '#4e9b51');
      circle(ctx, x + s * 0.22, y, s * 0.25, '#67b45d');
      if (growth > 0.4) {
        polygon(ctx, [[x - s * 0.2, y + s * 0.05], [x + s * 0.2, y + s * 0.05], [x, y + s * 0.55]], '#e94f64');
        circle(ctx, x, y + s * 0.25, Math.max(0.7, s * 0.035), '#ffe9a6');
      }
    } else if (type === 'corn') {
      line(ctx, x, y + s * 0.5, x, y - s * 0.65, '#4c8c51', Math.max(1, s * 0.07));
      polygon(ctx, [[x, y], [x - s * 0.45, y - s * 0.25], [x - s * 0.1, y + s * 0.15]], '#67a84f');
      polygon(ctx, [[x, y - s * 0.2], [x + s * 0.45, y - s * 0.45], [x + s * 0.1, y + s * 0.05]], '#4e914a');
      if (growth > 0.45) ellipse(ctx, x + s * 0.15, y + s * 0.05, s * 0.13, s * 0.3, '#f2c94c', -0.2);
    } else if (type === 'pumpkin') {
      line(ctx, x - s * 0.45, y + s * 0.35, x + s * 0.4, y + s * 0.1, '#4e914a', Math.max(1, s * 0.06));
      circle(ctx, x - s * 0.25, y + s * 0.05, s * 0.22, '#67a84f');
      if (growth > 0.35) {
        ellipse(ctx, x + s * 0.15, y + s * 0.25, s * 0.35, s * 0.27, '#e98a35');
        ellipse(ctx, x + s * 0.15, y + s * 0.25, s * 0.12, s * 0.27, '#f3a043');
        ctx.fillStyle = '#557743';
        ctx.fillRect(x + s * 0.12, y - s * 0.05, s * 0.07, s * 0.15);
      }
    }
  }

  function drawField(ctx, object, x, y, width, height, options) {
    const definition = options.config.fields[object.type];
    const crop = object.crop;
    const cropType = crop ? crop.type : definition.crop;
    const growth = crop ? (crop.ready ? 1 : clamp(crop.growth || 0, 0, 1)) : 0;
    fillRound(ctx, x + 2, y + 2, width - 4, height - 4, Math.min(width, height) * 0.06, '#80563e');
    strokeRound(ctx, x + 3, y + 3, width - 6, height - 6, Math.min(width, height) * 0.05, '#b98b62', Math.max(1, width * 0.012));
    ctx.save();
    ctx.globalAlpha = 0.55;
    for (let row = 1; row < 4; row += 1) line(ctx, x + width * 0.06, y + height * row / 4, x + width * 0.94, y + height * row / 4, '#b98b62', Math.max(1, height * 0.018));
    ctx.restore();
    if (!crop) {
      for (let index = 0; index < 8; index += 1) {
        const px = x + width * (0.15 + (index % 4) * 0.23);
        const py = y + height * (0.25 + Math.floor(index / 4) * 0.45);
        ellipse(ctx, px, py, Math.max(1, width * 0.012), Math.max(1, height * 0.018), '#d7b47c');
      }
      drawProduct(ctx, cropType, x + width * 0.5, y + height * 0.48, Math.min(width, height) * 0.22);
      return;
    }
    const columns = 4;
    const rows = 3;
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const px = x + width * (0.14 + column * 0.24);
        const py = y + height * (0.25 + row * 0.25);
        drawCrop(ctx, cropType, px, py, Math.min(width / columns, height / rows) * 0.72, growth);
      }
    }
    if (crop.wateredUntil > options.time) {
      for (let index = 0; index < 3; index += 1) ellipse(ctx, x + width * (0.75 + index * 0.06), y + height * 0.12, width * 0.018, height * 0.035, '#8bd4e2');
    }
    if (crop.ready) {
      const labelWidth = Math.min(width * 0.42, 62 * (options.zoom || 1));
      fillRound(ctx, x + width / 2 - labelWidth / 2, y - Math.max(8, height * 0.08), labelWidth, Math.max(10, height * 0.12), 4, '#fff0a6');
      ctx.fillStyle = '#63501f';
      ctx.font = `800 ${Math.max(7, Math.min(12, width * 0.07))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('REIF!', x + width / 2, y - Math.max(3, height * 0.02));
    }
  }

  function drawAnimal(ctx, object, x, y, width, height, options) {
    const time = options.time || 0;
    const bob = Math.sin(time * 2.5 + object.x) * height * 0.025;
    const py = y + bob;
    const s = Math.min(width, height);
    ellipse(ctx, x + width * 0.5, y + height * 0.83, width * 0.34, height * 0.11, 'rgba(39,73,43,.22)');
    ctx.save();
    ctx.lineJoin = 'round';
    if (object.type === 'chicken') {
      line(ctx, x + width * 0.42, py + height * 0.68, x + width * 0.4, py + height * 0.86, '#b77b35', Math.max(1, s * 0.035));
      line(ctx, x + width * 0.6, py + height * 0.68, x + width * 0.62, py + height * 0.86, '#b77b35', Math.max(1, s * 0.035));
      ellipse(ctx, x + width * 0.47, py + height * 0.56, width * 0.3, height * 0.25, '#fff3dc');
      circle(ctx, x + width * 0.68, py + height * 0.35, width * 0.18, '#fff8e8');
      ellipse(ctx, x + width * 0.37, py + height * 0.56, width * 0.16, height * 0.15, '#e7d4b5', -0.4);
      polygon(ctx, [[x + width * 0.83, py + height * 0.35], [x + width * 0.98, py + height * 0.4], [x + width * 0.83, py + height * 0.44]], '#e9b83f');
      circle(ctx, x + width * 0.72, py + height * 0.3, Math.max(1, s * 0.025), '#2e3830');
      circle(ctx, x + width * 0.63, py + height * 0.17, width * 0.06, '#d95f50');
      circle(ctx, x + width * 0.72, py + height * 0.14, width * 0.06, '#d95f50');
      polygon(ctx, [[x + width * 0.25, py + height * 0.48], [x + width * 0.08, py + height * 0.35], [x + width * 0.18, py + height * 0.62]], '#f5e5c9');
    } else if (object.type === 'cow') {
      ctx.fillStyle = '#f4ead7';
      ctx.fillRect(x + width * 0.28, py + height * 0.62, width * 0.1, height * 0.25);
      ctx.fillRect(x + width * 0.62, py + height * 0.62, width * 0.1, height * 0.25);
      ellipse(ctx, x + width * 0.46, py + height * 0.48, width * 0.34, height * 0.25, '#f7f0df');
      ellipse(ctx, x + width * 0.35, py + height * 0.42, width * 0.13, height * 0.13, '#4c5148', 0.3);
      ellipse(ctx, x + width * 0.58, py + height * 0.57, width * 0.12, height * 0.1, '#4c5148', -0.2);
      circle(ctx, x + width * 0.78, py + height * 0.35, width * 0.17, '#f7f0df');
      ellipse(ctx, x + width * 0.86, py + height * 0.43, width * 0.13, height * 0.09, '#e7b4a5');
      circle(ctx, x + width * 0.83, py + height * 0.41, Math.max(1, s * 0.018), '#6e4b42');
      circle(ctx, x + width * 0.9, py + height * 0.41, Math.max(1, s * 0.018), '#6e4b42');
      circle(ctx, x + width * 0.75, py + height * 0.3, Math.max(1, s * 0.022), '#2e3830');
      polygon(ctx, [[x + width * 0.67, py + height * 0.2], [x + width * 0.72, py + height * 0.06], [x + width * 0.77, py + height * 0.2]], '#e7d5a7');
      line(ctx, x + width * 0.14, py + height * 0.4, x + width * 0.06, py + height * 0.62, '#4c5148', Math.max(1, s * 0.025));
    } else if (object.type === 'sheep') {
      ctx.fillStyle = '#625c50';
      ctx.fillRect(x + width * 0.32, py + height * 0.63, width * 0.08, height * 0.23);
      ctx.fillRect(x + width * 0.62, py + height * 0.63, width * 0.08, height * 0.23);
      circle(ctx, x + width * 0.32, py + height * 0.48, width * 0.2, '#f4f0e2');
      circle(ctx, x + width * 0.52, py + height * 0.38, width * 0.24, '#fff8e9');
      circle(ctx, x + width * 0.68, py + height * 0.52, width * 0.2, '#e9e3d4');
      circle(ctx, x + width * 0.45, py + height * 0.6, width * 0.22, '#f8f2e5');
      circle(ctx, x + width * 0.78, py + height * 0.36, width * 0.14, '#625c50');
      circle(ctx, x + width * 0.82, py + height * 0.33, Math.max(1, s * 0.02), '#fff8e9');
      ellipse(ctx, x + width * 0.68, py + height * 0.28, width * 0.1, height * 0.05, '#625c50', -0.4);
    } else if (object.type === 'pig') {
      ctx.fillStyle = '#d98f8d';
      ctx.fillRect(x + width * 0.3, py + height * 0.64, width * 0.1, height * 0.2);
      ctx.fillRect(x + width * 0.62, py + height * 0.64, width * 0.1, height * 0.2);
      ellipse(ctx, x + width * 0.46, py + height * 0.5, width * 0.34, height * 0.24, '#e9a3a0');
      circle(ctx, x + width * 0.76, py + height * 0.4, width * 0.18, '#e9a3a0');
      polygon(ctx, [[x + width * 0.65, py + height * 0.25], [x + width * 0.7, py + height * 0.1], [x + width * 0.78, py + height * 0.26]], '#c77d7d');
      ellipse(ctx, x + width * 0.87, py + height * 0.43, width * 0.12, height * 0.08, '#f2b4ae');
      circle(ctx, x + width * 0.85, py + height * 0.43, Math.max(1, s * 0.018), '#9e6262');
      circle(ctx, x + width * 0.92, py + height * 0.43, Math.max(1, s * 0.018), '#9e6262');
      circle(ctx, x + width * 0.74, py + height * 0.34, Math.max(1, s * 0.022), '#3e3530');
      ctx.strokeStyle = '#c77d7d';
      ctx.lineWidth = Math.max(1, s * 0.025);
      ctx.beginPath();
      ctx.arc(x + width * 0.12, py + height * 0.42, width * 0.09, 0.3, Math.PI * 1.8);
      ctx.stroke();
    } else {
      circle(ctx, x + width * 0.5, py + height * 0.5, s * 0.3, '#e9c46a');
    }
    ctx.restore();
    if (object.readyProducts > 0) {
      const definition = options.config.animals[object.type];
      const bubbleX = x + width * 0.82;
      const bubbleY = y + height * 0.08;
      circle(ctx, bubbleX, bubbleY, Math.max(7, s * 0.18), '#fff9e9');
      ctx.strokeStyle = '#d8b96a';
      ctx.lineWidth = Math.max(1, s * 0.02);
      ctx.beginPath();
      ctx.arc(bubbleX, bubbleY, Math.max(7, s * 0.18), 0, TAU);
      ctx.stroke();
      drawProduct(ctx, definition.product, bubbleX, bubbleY, Math.max(12, s * 0.25));
    }
    if (object.hunger < 30 || object.thirst < 30 || object.happiness < 30) {
      const warningX = x + width * 0.16;
      const warningY = y + height * 0.16;
      circle(ctx, warningX, warningY, Math.max(5, s * 0.1), '#e76f51');
      ctx.fillStyle = 'white';
      ctx.font = `bold ${Math.max(7, s * 0.14)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', warningX, warningY);
    }
  }

  function drawObject(ctx, object, box, options) {
    const x = box.x;
    const y = box.y;
    const width = box.width;
    const height = box.height;
    ctx.save();
    if (options.selected) {
      ctx.strokeStyle = '#fff3a6';
      ctx.lineWidth = Math.max(2, 4 * (box.zoom || 1));
      ctx.setLineDash([8 * (box.zoom || 1), 5 * (box.zoom || 1)]);
      ctx.strokeRect(x - 4, y - 4, width + 8, height + 8);
      ctx.setLineDash([]);
    }
    if (object.kind === 'animal') drawAnimal(ctx, object, x, y, width, height, options);
    else if (options.config.fields && options.config.fields[object.type]) drawField(ctx, object, x, y, width, height, options);
    else drawStructure(ctx, object, x, y, width, height, options);
    ctx.restore();
  }

  function drawPlayer(ctx, player, x, y, zoom, options) {
    const z = zoom || 1;
    const own = options.own;
    const time = options.time || 0;
    ctx.save();
    ellipse(ctx, x, y + 19 * z, (player.ridingTractor ? 31 : 18) * z, 7 * z, 'rgba(36,81,47,.24)');
    if (own) {
      ctx.strokeStyle = '#fff3a6';
      ctx.lineWidth = 3 * z;
      ctx.beginPath();
      ctx.ellipse(x, y + 19 * z, 23 * z, 9 * z, 0, 0, TAU);
      ctx.stroke();
    }
    if (player.ridingTractor) {
      fillRound(ctx, x - 29 * z, y - 3 * z, 56 * z, 22 * z, 6 * z, '#3f8751');
      fillRound(ctx, x - 8 * z, y - 22 * z, 25 * z, 23 * z, 4 * z, '#63a85b');
      polygon(ctx, [[x - 12 * z, y - 22 * z], [x + 20 * z, y - 22 * z], [x + 16 * z, y - 29 * z], [x - 9 * z, y - 29 * z]], '#f4d35e');
      drawWindow(ctx, x - 3 * z, y - 18 * z, 13 * z, 11 * z);
      circle(ctx, x - 18 * z, y + 18 * z, 11 * z, '#2e3b35');
      circle(ctx, x + 19 * z, y + 18 * z, 9 * z, '#2e3b35');
      circle(ctx, x - 18 * z, y + 18 * z, 5 * z, '#d7c36a');
      circle(ctx, x + 19 * z, y + 18 * z, 4 * z, '#d7c36a');
      line(ctx, x + 22 * z, y - 5 * z, x + 22 * z, y - 25 * z, '#4b514b', 3 * z);
      circle(ctx, x - 1 * z, y - 35 * z, 7 * z, '#f4c79b');
      polygon(ctx, [[x - 10 * z, y - 38 * z], [x + 8 * z, y - 38 * z], [x + 4 * z, y - 45 * z], [x - 6 * z, y - 45 * z]], '#f4d35e');
    } else {
      const step = Math.sin(time * 5 + x) * 2 * z;
      line(ctx, x - 6 * z, y + 8 * z, x - 7 * z + step, y + 20 * z, '#49566a', 5 * z);
      line(ctx, x + 6 * z, y + 8 * z, x + 7 * z - step, y + 20 * z, '#49566a', 5 * z);
      fillRound(ctx, x - 12 * z, y - 10 * z, 24 * z, 24 * z, 7 * z, player.color);
      line(ctx, x - 11 * z, y - 4 * z, x - 19 * z, y + 7 * z + step, '#f4c79b', 4 * z);
      line(ctx, x + 11 * z, y - 4 * z, x + 19 * z, y + 7 * z - step, '#f4c79b', 4 * z);
      circle(ctx, x, y - 18 * z, 10 * z, '#f4c79b');
      circle(ctx, x - 3.5 * z, y - 19 * z, 1.2 * z, '#3e3530');
      circle(ctx, x + 3.5 * z, y - 19 * z, 1.2 * z, '#3e3530');
      ctx.strokeStyle = '#a96f52';
      ctx.lineWidth = 1.2 * z;
      ctx.beginPath();
      ctx.arc(x, y - 15 * z, 4 * z, 0.15, Math.PI - 0.15);
      ctx.stroke();
      polygon(ctx, [[x - 13 * z, y - 25 * z], [x + 13 * z, y - 25 * z], [x + 8 * z, y - 34 * z], [x - 8 * z, y - 34 * z]], '#f4d35e');
      ellipse(ctx, x, y - 25 * z, 16 * z, 4 * z, '#e9bd4e');
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.fillRect(x - 7 * z, y - 7 * z, 4 * z, 15 * z);
      ctx.fillRect(x + 3 * z, y - 7 * z, 4 * z, 15 * z);
    }
    const label = player.name + (player.online ? '' : ' (offline)');
    ctx.font = `700 ${Math.max(9, 12 * z)}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const labelWidth = ctx.measureText(label).width + 12 * z;
    const labelY = y - (player.ridingTractor ? 57 : 46) * z;
    fillRound(ctx, x - labelWidth / 2, labelY, labelWidth, 20 * z, 7 * z, 'rgba(36,81,47,.82)');
    ctx.fillStyle = 'white';
    ctx.fillText(label, x, labelY + 16 * z);
    if (player.emote) {
      circle(ctx, x + 27 * z, labelY - 4 * z, 13 * z, '#fff9e9');
      ctx.font = `${18 * z}px "Apple Color Emoji", sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#24512f';
      ctx.fillText(player.emote, x + 27 * z, labelY - 3 * z);
    }
    ctx.restore();
  }

  function drawMarketStall(ctx, x, y, width, height, options) {
    const color = options.color || '#e76f51';
    const time = options.time || 0;
    shadow(ctx, x, y, width, height);
    ctx.fillStyle = '#795239';
    ctx.fillRect(x + width * 0.1, y + height * 0.28, width * 0.035, height * 0.62);
    ctx.fillRect(x + width * 0.865, y + height * 0.28, width * 0.035, height * 0.62);
    fillRound(ctx, x + width * 0.08, y + height * 0.58, width * 0.84, height * 0.3, 4, '#b97b4e');
    ctx.fillStyle = '#d99a5b';
    ctx.fillRect(x + width * 0.08, y + height * 0.58, width * 0.84, height * 0.07);
    for (let index = 0; index < 6; index += 1) {
      const sx = x + width * (0.04 + index * 0.153);
      ctx.fillStyle = index % 2 ? '#fff1d2' : color;
      ctx.fillRect(sx, y + height * 0.18, width * 0.153, height * 0.25);
      circle(ctx, sx + width * 0.0765, y + height * 0.43, width * 0.0765, index % 2 ? '#fff1d2' : color);
    }
    polygon(ctx, [[x + width * 0.04, y + height * 0.18], [x + width * 0.5, y + height * 0.02], [x + width * 0.96, y + height * 0.18]], color);
    for (let index = 0; index < 3; index += 1) {
      const px = x + width * (0.25 + index * 0.25);
      fillRound(ctx, px - width * 0.09, y + height * 0.67, width * 0.18, height * 0.16, 2, '#8b5e3c');
      drawProduct(ctx, ['carrot', 'strawberry', 'pumpkin'][index], px, y + height * 0.65 + Math.sin(time * 2 + index) * height * 0.01, Math.min(width, height) * 0.2);
    }
    ctx.fillStyle = '#fff8e7';
    ctx.font = `800 ${Math.max(7, width * 0.055)}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MARKT', x + width * 0.5, y + height * 0.29);
  }

  global.FarmArt = {
    drawGroundTile,
    drawProduct,
    drawObject,
    drawPlayer,
    drawMarketStall
  };
}(window));
