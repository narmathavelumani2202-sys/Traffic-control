(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // Logical canvas dimensions (CSS pixels)
  let viewWidth = 0;
  let viewHeight = 0;

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewWidth = window.innerWidth;
    viewHeight = window.innerHeight;

    canvas.width = Math.floor(viewWidth * dpr);
    canvas.height = Math.floor(viewHeight * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Traffic light states: 'red' | 'yellow' | 'green'
  const trafficLights = {
    north: { state: 'green', yellowTimer: 0 }, // Controls southbound traffic (from top)
    south: { state: 'green', yellowTimer: 0 }, // Controls northbound traffic (from bottom)
    west: { state: 'red', yellowTimer: 0 },    // Controls eastbound traffic (from left)
    east: { state: 'red', yellowTimer: 0 }     // Controls westbound traffic (from right)
  };

  const DIRECTIONS = ['north', 'south', 'west', 'east'];
  const CAR_COLORS = ['#e63946', '#457b9d', '#f4a261', '#2a9d8f', '#e9c46a', '#a8dadc'];
  const VEHICLE_SPECS = {
    bike:  { length: 22, width: 10, speedMult: 1.25 },
    car:   { length: 34, width: 18, speedMult: 1.0 },
    truck: { length: 48, width: 20, speedMult: 0.78 },
    bus:   { length: 54, width: 20, speedMult: 0.82 }
  };
  const cars = [];
  const crashEffects = [];
  let spawnTimer = 0.6;

  const LEVEL_CONFIG = {
    1: {
      targetCars: 10,
      minSpeed: 85,
      maxSpeed: 105,
      minSpawnInterval: 1.8,
      maxSpawnInterval: 2.8,
      timeLimit: null
    },
    2: {
      targetCars: 25,
      minSpeed: 125,
      maxSpeed: 155,
      minSpawnInterval: 0.9,
      maxSpawnInterval: 1.5,
      timeLimit: 90
    }
  };

  // Game HUD & win/lose state
  let score = 0;
  let carsPassed = 0;
  let level = 1;
  let targetCars = LEVEL_CONFIG[1].targetCars;
  let elapsedTime = 0;
  let gameState = 'start'; // 'start' | 'playing' | 'won' | 'lost'
  let loseReason = 'collision'; // 'collision' | 'timeout'

  // Level 2 dynamic lane closure state
  let closedDir = null;
  let pendingClosedDir = null;
  let laneEventTimer = 25;
  let laneWarningTimer = 0;

  // Road geometry derived from current viewport
  function getRoadLayout() {
    const cx = viewWidth / 2;
    const cy = viewHeight / 2;
    const minDim = Math.min(viewWidth, viewHeight);
    const roadWidth = Math.max(96, Math.min(180, Math.round(minDim * 0.24)));
    const halfRoad = roadWidth / 2;
    const stopOffset = halfRoad + 14;

    return { cx, cy, roadWidth, halfRoad, stopOffset };
  }

  function drawIntersection() {
    const { cx, cy, roadWidth, halfRoad, stopOffset } = getRoadLayout();

    // Grass background
    ctx.fillStyle = '#2f5e3b';
    ctx.fillRect(0, 0, viewWidth, viewHeight);

    // Road shoulders / curbs
    const curbPad = 6;
    ctx.fillStyle = '#525b63';
    ctx.fillRect(0, cy - halfRoad - curbPad, viewWidth, roadWidth + curbPad * 2);
    ctx.fillRect(cx - halfRoad - curbPad, 0, roadWidth + curbPad * 2, viewHeight);

    // Asphalt roads
    ctx.fillStyle = '#333940';
    ctx.fillRect(0, cy - halfRoad, viewWidth, roadWidth);
    ctx.fillRect(cx - halfRoad, 0, roadWidth, viewHeight);

    // Dashed center lane markings (stop before intersection box)
    ctx.save();
    ctx.strokeStyle = '#f2c94c';
    ctx.lineWidth = 3;
    ctx.setLineDash([16, 14]);

    // West arm
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(cx - stopOffset, cy);
    ctx.stroke();

    // East arm
    ctx.beginPath();
    ctx.moveTo(cx + stopOffset, cy);
    ctx.lineTo(viewWidth, cy);
    ctx.stroke();

    // North arm
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, cy - stopOffset);
    ctx.stroke();

    // South arm
    ctx.beginPath();
    ctx.moveTo(cx, cy + stopOffset);
    ctx.lineTo(cx, viewHeight);
    ctx.stroke();
    ctx.restore();

    // White stop lines (incoming lanes: right-hand traffic)
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.lineCap = 'butt';

    // Northbound incoming (bottom, right half)
    ctx.beginPath();
    ctx.moveTo(cx + 3, cy + stopOffset);
    ctx.lineTo(cx + halfRoad - 3, cy + stopOffset);
    ctx.stroke();

    // Southbound incoming (top, left half)
    ctx.beginPath();
    ctx.moveTo(cx - halfRoad + 3, cy - stopOffset);
    ctx.lineTo(cx - 3, cy - stopOffset);
    ctx.stroke();

    // Eastbound incoming (left, bottom half)
    ctx.beginPath();
    ctx.moveTo(cx - stopOffset, cy + 3);
    ctx.lineTo(cx - stopOffset, cy + halfRoad - 3);
    ctx.stroke();

    // Westbound incoming (right, top half)
    ctx.beginPath();
    ctx.moveTo(cx + stopOffset, cy - halfRoad + 3);
    ctx.lineTo(cx + stopOffset, cy - 3);
    ctx.stroke();
  }

  function getLightPosition(dir, layout) {
    const { cx, cy, halfRoad, stopOffset } = layout;
    const offset = halfRoad + 22;
    const armOffset = stopOffset + 10;

    switch (dir) {
      case 'north':
        return { x: cx - offset, y: cy - armOffset };
      case 'south':
        return { x: cx + offset, y: cy + armOffset };
      case 'west':
        return { x: cx - armOffset, y: cy + offset };
      case 'east':
        return { x: cx + armOffset, y: cy - offset };
    }
  }

  function drawTrafficLight(x, y, state) {
    const w = 24;
    const h = 58;
    const r = 6;

    // Pole & base plate
    ctx.fillStyle = '#495057';
    ctx.fillRect(x - 3, y + h / 2 - 2, 6, 16);
    ctx.fillStyle = '#343a40';
    ctx.beginPath();
    ctx.roundRect(x - 8, y + h / 2 + 12, 16, 4, 2);
    ctx.fill();

    // Dark housing box
    ctx.fillStyle = '#121518';
    ctx.strokeStyle = '#3e454d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, 6);
    ctx.fill();
    ctx.stroke();

    const lights = [
      { key: 'red', dy: -17, on: '#ff3b30', off: '#3d1414' },
      { key: 'yellow', dy: 0, on: '#ffcc00', off: '#3d320d' },
      { key: 'green', dy: 17, on: '#34c759', off: '#12381c' }
    ];

    for (const light of lights) {
      const isActive = state === light.key;
      const ly = y + light.dy;

      if (isActive) {
        // Soft outer glow halo
        const glow = ctx.createRadialGradient(x, ly, r * 0.4, x, ly, r * 2.6);
        glow.addColorStop(0, light.on + 'aa');
        glow.addColorStop(1, light.on + '00');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, ly, r * 2.6, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      if (isActive) {
        ctx.shadowColor = light.on;
        ctx.shadowBlur = 14;
      }
      ctx.fillStyle = isActive ? light.on : light.off;
      ctx.beginPath();
      ctx.arc(x, ly, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawTrafficLights() {
    const layout = getRoadLayout();
    for (const dir of Object.keys(trafficLights)) {
      const pos = getLightPosition(dir, layout);
      drawTrafficLight(pos.x, pos.y, trafficLights[dir].state);
    }
  }

  function startLevel(nextLevel) {
    level = nextLevel;
    targetCars = LEVEL_CONFIG[level].targetCars;
    cars.length = 0;
    crashEffects.length = 0;
    trafficLights.north = { state: 'green', yellowTimer: 0 };
    trafficLights.south = { state: 'green', yellowTimer: 0 };
    trafficLights.west = { state: 'red', yellowTimer: 0 };
    trafficLights.east = { state: 'red', yellowTimer: 0 };
    if (nextLevel === 1) {
      score = 0;
    }
    carsPassed = 0;
    elapsedTime = 0;
    spawnTimer = 0.6;
    loseReason = 'collision';
    closedDir = null;
    pendingClosedDir = null;
    laneEventTimer = 25;
    laneWarningTimer = 0;
    gameState = 'playing';
  }

  function getOverlayButtonRect() {
    const cardW = Math.min(viewWidth - 40, 340);
    const cardH = 200;
    const x = (viewWidth - cardW) / 2;
    const y = (viewHeight - cardH) / 2;
    const btnW = 150;
    const btnH = 40;
    return {
      x: (viewWidth - btnW) / 2,
      y: y + cardH - 56,
      w: btnW,
      h: btnH,
      cardX: x,
      cardY: y,
      cardW,
      cardH
    };
  }

  function handlePointerDown(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (gameState !== 'playing') {
      const btn = getOverlayButtonRect();
      if (
        x >= btn.x &&
        x <= btn.x + btn.w &&
        y >= btn.y &&
        y <= btn.y + btn.h
      ) {
        if (gameState === 'start') {
          startLevel(1);
        } else if (gameState === 'won') {
          startLevel(level === 1 ? 2 : 1);
        } else {
          startLevel(level);
        }
      }
      return;
    }
    const layout = getRoadLayout();

    // Generous hit area for mobile taps
    const hitHalfW = 24;
    const hitHalfH = 40;

    for (const dir of Object.keys(trafficLights)) {
      const pos = getLightPosition(dir, layout);
      if (
        Math.abs(x - pos.x) <= hitHalfW &&
        Math.abs(y - pos.y) <= hitHalfH
      ) {
        const light = trafficLights[dir];
        if (light.state === 'green') {
          light.state = 'yellow';
          light.yellowTimer = 1.0;
        } else if (light.state === 'red') {
          light.state = 'green';
          light.yellowTimer = 0;
        }
        break;
      }
    }
  }

  function spawnCar() {
    const openDirs = DIRECTIONS.filter(
      (d) => d !== closedDir && d !== pendingClosedDir
    );
    if (openDirs.length === 0) return;

    const dir = openDirs[Math.floor(Math.random() * openDirs.length)];
    const { cx, cy, halfRoad } = getRoadLayout();
    const laneOffset = halfRoad / 2;

    const roll = Math.random();
    const type = roll < 0.2 ? 'bike' : roll < 0.65 ? 'car' : roll < 0.85 ? 'truck' : 'bus';
    const spec = VEHICLE_SPECS[type];
    const length = spec.length;
    const width = spec.width;

    const cfg = LEVEL_CONFIG[level] || LEVEL_CONFIG[1];
    const baseSpeed = cfg.minSpeed + Math.random() * (cfg.maxSpeed - cfg.minSpeed);
    const speed = baseSpeed * spec.speedMult;
    const color =
      type === 'bus'
        ? '#f4b400'
        : CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)];

    let x, y, vx, vy;
    switch (dir) {
      case 'north': // Top -> moving down
        x = cx - laneOffset;
        y = -length;
        vx = 0;
        vy = 1;
        break;
      case 'south': // Bottom -> moving up
        x = cx + laneOffset;
        y = viewHeight + length;
        vx = 0;
        vy = -1;
        break;
      case 'west': // Left -> moving right
        x = -length;
        y = cy + laneOffset;
        vx = 1;
        vy = 0;
        break;
      case 'east': // Right -> moving left
        x = viewWidth + length;
        y = cy - laneOffset;
        vx = -1;
        vy = 0;
        break;
    }

    // Avoid spawning on top of another car in the same lane
    const minSpawnGap = length * 1.8;
    for (const car of cars) {
      if (car.dir === dir && Math.hypot(car.x - x, car.y - y) < minSpawnGap) {
        return;
      }
    }

    cars.push({ type, dir, x, y, vx, vy, length, width, speed, color, crashed: false });
  }

  function drawCars() {
    for (const car of cars) {
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(Math.atan2(car.vy, car.vx));

      if (car.type === 'bike') {
        // Wheels
        ctx.fillStyle = '#1b1f24';
        ctx.fillRect(-car.length / 2, -2, 6, 4);
        ctx.fillRect(car.length / 2 - 6, -2, 6, 4);
        // Frame
        ctx.fillStyle = car.color;
        ctx.beginPath();
        ctx.roundRect(-car.length / 2 + 3, -car.width / 2 + 1, car.length - 6, car.width - 2, 3);
        ctx.fill();
        // Rider helmet
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-1, 0, 3.5, 0, Math.PI * 2);
        ctx.fill();
        // Headlight
        ctx.fillStyle = '#fff3b0';
        ctx.fillRect(car.length / 2 - 2, -2, 2, 4);
      } else if (car.type === 'truck') {
        // Cargo trailer
        ctx.fillStyle = '#dee2e6';
        ctx.beginPath();
        ctx.roundRect(-car.length / 2, -car.width / 2, car.length - 14, car.width, 3);
        ctx.fill();
        // Cab
        ctx.fillStyle = car.color;
        ctx.beginPath();
        ctx.roundRect(car.length / 2 - 13, -car.width / 2 + 1, 13, car.width - 2, 4);
        ctx.fill();
        // Windshield
        ctx.fillStyle = '#1d2d44';
        ctx.fillRect(car.length / 2 - 6, -car.width / 2 + 3, 4, car.width - 6);
        // Headlights
        ctx.fillStyle = '#fff3b0';
        ctx.fillRect(car.length / 2 - 2, -car.width / 2 + 2, 2, 4);
        ctx.fillRect(car.length / 2 - 2, car.width / 2 - 6, 2, 4);
      } else if (car.type === 'bus') {
        // Bus body
        ctx.fillStyle = car.color;
        ctx.beginPath();
        ctx.roundRect(-car.length / 2, -car.width / 2, car.length, car.width, 5);
        ctx.fill();
        // Front windshield
        ctx.fillStyle = '#1d2d44';
        ctx.fillRect(car.length / 2 - 7, -car.width / 2 + 2, 5, car.width - 4);
        // Roof AC unit
        ctx.fillStyle = '#e9ecef';
        ctx.beginPath();
        ctx.roundRect(-6, -car.width / 2 + 4, 14, car.width - 8, 2);
        ctx.fill();
        // Headlights
        ctx.fillStyle = '#fff3b0';
        ctx.fillRect(car.length / 2 - 2, -car.width / 2 + 2, 2, 4);
        ctx.fillRect(car.length / 2 - 2, car.width / 2 - 6, 2, 4);
      } else {
        // Standard car
        ctx.fillStyle = car.color;
        ctx.beginPath();
        ctx.roundRect(-car.length / 2, -car.width / 2, car.length, car.width, 5);
        ctx.fill();

        // Windshield
        ctx.fillStyle = '#1d2d44';
        ctx.beginPath();
        ctx.roundRect(2, -car.width / 2 + 3, 8, car.width - 6, 2);
        ctx.fill();

        // Headlights
        ctx.fillStyle = '#fff3b0';
        ctx.fillRect(car.length / 2 - 2, -car.width / 2 + 2, 2, 4);
        ctx.fillRect(car.length / 2 - 2, car.width / 2 - 6, 2, 4);
      }

      ctx.restore();
    }
  }

  function getCarAxisPos(car) {
    return car.vx !== 0 ? car.x * car.vx : car.y * car.vy;
  }

  function getStopLineAxisPos(dir, layout) {
    const { cx, cy, stopOffset } = layout;
    switch (dir) {
      case 'north': return cy - stopOffset;
      case 'south': return -(cy + stopOffset);
      case 'west':  return cx - stopOffset;
      case 'east':  return -(cx + stopOffset);
    }
  }

  function shouldCarStop(car, layout) {
    if (car.crashed) {
      return true;
    }

    const myPos = getCarAxisPos(car);
    const frontPos = myPos + car.length / 2;

    // 1. Stop at red or yellow light if not yet past the stop line
    const lightState = trafficLights[car.dir].state;
    if (lightState === 'red' || lightState === 'yellow') {
      const stopPos = getStopLineAxisPos(car.dir, layout);
      const distToStop = stopPos - frontPos;
      if (distToStop >= -2 && distToStop <= 10) {
        return true;
      }
    }

    // 2. Queue behind the nearest car ahead in the same lane
    const minFollowingGap = car.length + 12;
    for (const other of cars) {
      if (other === car || other.dir !== car.dir) continue;
      const otherPos = getCarAxisPos(other);
      const gap = otherPos - myPos;
      if (gap > 0 && gap <= minFollowingGap) {
        return true;
      }
    }

    return false;
  }

  function getCarBounds(car) {
    const w = car.vx !== 0 ? car.length : car.width;
    const h = car.vy !== 0 ? car.length : car.width;
    const pad = 2;
    return {
      left: car.x - w / 2 + pad,
      right: car.x + w / 2 - pad,
      top: car.y - h / 2 + pad,
      bottom: car.y + h / 2 - pad
    };
  }

  function checkCollisions() {
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i];
      if (a.crashed) continue;
      const boxA = getCarBounds(a);

      for (let j = i + 1; j < cars.length; j++) {
        const b = cars[j];
        if (b.crashed) continue;

        // Only check crossing cars (perpendicular directions)
        const isCrossing = (a.vx !== 0 && b.vy !== 0) || (a.vy !== 0 && b.vx !== 0);
        if (!isCrossing) continue;

        const boxB = getCarBounds(b);
        const overlaps =
          boxA.left < boxB.right &&
          boxA.right > boxB.left &&
          boxA.top < boxB.bottom &&
          boxA.bottom > boxB.top;

        if (overlaps) {
          a.crashed = true;
          b.crashed = true;
          loseReason = 'collision';
          gameState = 'lost';
          crashEffects.push({
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
            age: 0,
            duration: 1.2
          });
        }
      }
    }
  }

  function drawCrashEffects() {
    for (const fx of crashEffects) {
      const t = Math.min(fx.age / fx.duration, 1);
      const alpha = 1 - t;
      const radius = 10 + t * 28;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Outer shockwave ring
      ctx.strokeStyle = '#ff9f1c';
      ctx.lineWidth = 4 * (1 - t) + 1;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, radius, 0, Math.PI * 2);
      ctx.stroke();

      // Inner starburst
      ctx.fillStyle = '#ff3b30';
      ctx.beginPath();
      const spikes = 8;
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? radius * 0.75 : radius * 0.35;
        const angle = (i * Math.PI) / spikes;
        const px = fx.x + Math.cos(angle) * r;
        const py = fx.y + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  function formatTime(seconds) {
    const total = Math.floor(seconds);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function drawHUD() {
    const pad = 12;
    const barHeight = 44;
    const barWidth = Math.min(viewWidth - pad * 2, 520);
    const startX = (viewWidth - barWidth) / 2;

    ctx.save();
    ctx.fillStyle = 'rgba(18, 21, 24, 0.82)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(startX, pad, barWidth, barHeight, 10);
    ctx.fill();
    ctx.stroke();

    const cfg = LEVEL_CONFIG[level];
    const displayTime = cfg.timeLimit
      ? Math.max(0, cfg.timeLimit - elapsedTime)
      : elapsedTime;

    const items = [
      { label: 'SCORE', value: String(score) },
      { label: 'PASSED', value: `${carsPassed}/${targetCars}` },
      { label: 'LEVEL', value: String(level) },
      { label: 'TIME', value: formatTime(displayTime) }
    ];

    const colWidth = barWidth / items.length;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    items.forEach((item, idx) => {
      const cx = startX + colWidth * (idx + 0.5);
      ctx.fillStyle = '#9aa5b1';
      ctx.font = '600 10px system-ui, -apple-system, sans-serif';
      ctx.fillText(item.label, cx, pad + 14);

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 15px system-ui, -apple-system, sans-serif';
      ctx.fillText(item.value, cx, pad + 30);
    });

    ctx.restore();
  }

  function drawTutorialHint() {
    if (gameState !== 'playing' || level !== 1 || elapsedTime > 12) return;

    const hint =
      elapsedTime < 6
        ? 'Tip: Tap any traffic light to switch Red / Green'
        : 'Tip: Stop crossing traffic before it enters the intersection';

    const pad = 12;
    const boxW = Math.min(viewWidth - pad * 2, 420);
    const boxH = 34;
    const x = (viewWidth - boxW) / 2;
    const y = viewHeight - boxH - 16;

    ctx.save();
    ctx.fillStyle = 'rgba(18, 21, 24, 0.78)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, boxW, boxH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e6edf3';
    ctx.font = '500 13px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hint, viewWidth / 2, y + boxH / 2);
    ctx.restore();
  }

  function drawLaneClosure() {
    if (level !== 2) return;
    const layout = getRoadLayout();
    const { cx, cy, halfRoad, stopOffset } = layout;

    // Draw warning banner during 3-second countdown
    if (pendingClosedDir && laneWarningTimer > 0) {
      const secs = Math.ceil(laneWarningTimer);
      const boxW = Math.min(viewWidth - 24, 360);
      const boxH = 32;
      const x = (viewWidth - boxW) / 2;
      const y = 64;

      ctx.save();
      ctx.fillStyle = 'rgba(255, 193, 7, 0.92)';
      ctx.beginPath();
      ctx.roundRect(x, y, boxW, boxH, 8);
      ctx.fill();

      ctx.fillStyle = '#181c20';
      ctx.font = '700 13px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        `Warning: ${pendingClosedDir.toUpperCase()} lane shifting in ${secs}s`,
        viewWidth / 2,
        y + boxH / 2
      );
      ctx.restore();
    }

    // Draw orange cones/barrier on the closed lane's outer edge
    if (!closedDir) return;
    const coneOffset = halfRoad - 10;
    const conePositions = [];

    for (let i = 0; i < 3; i++) {
      const dist = stopOffset + 28 + i * 26;
      if (closedDir === 'north') conePositions.push({ x: cx - coneOffset, y: cy - dist });
      if (closedDir === 'south') conePositions.push({ x: cx + coneOffset, y: cy + dist });
      if (closedDir === 'west') conePositions.push({ x: cx - dist, y: cy + coneOffset });
      if (closedDir === 'east') conePositions.push({ x: cx + dist, y: cy - coneOffset });
    }

    for (const pos of conePositions) {
      ctx.save();
      ctx.fillStyle = '#ff6b00';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawOverlay() {
    if (gameState === 'playing') return;

    const isStart = gameState === 'start';
    const isWin = gameState === 'won';
    const btn = getOverlayButtonRect();

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(0, 0, viewWidth, viewHeight);

    ctx.fillStyle = '#181c20';
    ctx.strokeStyle = isStart ? '#457b9d' : isWin ? '#34c759' : '#ff3b30';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(btn.cardX, btn.cardY, btn.cardW, btn.cardH, 14);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (isStart) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 26px system-ui, -apple-system, sans-serif';
      ctx.fillText('Traffic Control', viewWidth / 2, btn.cardY + 46);

      ctx.fillStyle = '#d0d7de';
      ctx.font = '500 13px system-ui, -apple-system, sans-serif';
      ctx.fillText('Tap lights to keep cars moving safely.', viewWidth / 2, btn.cardY + 86);
      ctx.fillText(`Pass ${targetCars} cars without a collision!`, viewWidth / 2, btn.cardY + 108);
    } else {
      const title = isWin
        ? level === 1
          ? 'Level 1 Complete!'
          : 'You Win!'
        : loseReason === 'timeout'
          ? "Time's Up!"
          : 'Collision!';

      const subtitle = isWin
        ? level === 1
          ? `${targetCars} cars passed safely`
          : 'All levels complete!'
        : loseReason === 'timeout'
          ? `Passed ${carsPassed}/${targetCars} cars in time`
          : 'A crash occurred at the intersection';

      ctx.fillStyle = isWin ? '#34c759' : '#ff3b30';
      ctx.font = '700 26px system-ui, -apple-system, sans-serif';
      ctx.fillText(title, viewWidth / 2, btn.cardY + 44);

      ctx.fillStyle = '#d0d7de';
      ctx.font = '500 14px system-ui, -apple-system, sans-serif';
      ctx.fillText(subtitle, viewWidth / 2, btn.cardY + 80);

      ctx.fillStyle = '#9aa5b1';
      ctx.font = '600 13px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        `Score: ${score}  •  Time: ${formatTime(elapsedTime)}`,
        viewWidth / 2,
        btn.cardY + 112
      );
    }

    // Start / Next Level / Restart button
    const btnLabel = isStart
      ? 'Start Game'
      : isWin
        ? level === 1
          ? 'Next Level'
          : 'Play Again'
        : 'Restart';

    ctx.fillStyle = isStart ? '#2a9d8f' : isWin ? '#34c759' : '#ff3b30';
    ctx.beginPath();
    ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 8);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(btnLabel, viewWidth / 2, btn.y + btn.h / 2);

    ctx.restore();
  }

  function update(dt) {
    for (let i = crashEffects.length - 1; i >= 0; i--) {
      crashEffects[i].age += dt;
      if (crashEffects[i].age >= crashEffects[i].duration) {
        crashEffects.splice(i, 1);
      }
    }

    if (gameState !== 'playing') return;

    elapsedTime += dt;

    const levelCfg = LEVEL_CONFIG[level];
    if (levelCfg.timeLimit && elapsedTime >= levelCfg.timeLimit) {
      loseReason = 'timeout';
      gameState = 'lost';
      return;
    }

    // Level 2: every 25s warn for 3s, then close/shift one lane
    if (level === 2) {
      if (laneWarningTimer > 0) {
        laneWarningTimer -= dt;
        if (laneWarningTimer <= 0) {
          closedDir = pendingClosedDir;
          pendingClosedDir = null;
          laneWarningTimer = 0;
        }
      } else {
        laneEventTimer -= dt;
        if (laneEventTimer <= 0) {
          const candidates = DIRECTIONS.filter((d) => d !== closedDir);
          pendingClosedDir = candidates[Math.floor(Math.random() * candidates.length)];
          laneWarningTimer = 3.0;
          laneEventTimer = 25.0;
        }
      }
    }
    for (const dir of Object.keys(trafficLights)) {
      const light = trafficLights[dir];
      if (light.state === 'yellow') {
        light.yellowTimer -= dt;
        if (light.yellowTimer <= 0) {
          light.state = 'red';
          light.yellowTimer = 0;
        }
      }
    }

    // Spawn cars periodically
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnCar();
      const cfg = LEVEL_CONFIG[level] || LEVEL_CONFIG[1];
      spawnTimer = cfg.minSpawnInterval + Math.random() * (cfg.maxSpawnInterval - cfg.minSpawnInterval);
    }

    // Move cars and remove off-screen ones
    const layout = getRoadLayout();
    const margin = 60;
    for (let i = cars.length - 1; i >= 0; i--) {
      const car = cars[i];
      if (!shouldCarStop(car, layout)) {
        car.x += car.vx * car.speed * dt;
        car.y += car.vy * car.speed * dt;

        // Smoothly shift cars in a closed lane onto the inner detour path
        if (car.dir === closedDir) {
          const { cx, cy, halfRoad } = layout;
          const shiftedOffset = halfRoad * 0.28;
          const shiftRate = 60 * dt;
          if (car.dir === 'north') car.x += Math.sign(cx - shiftedOffset - car.x) * Math.min(shiftRate, Math.abs(cx - shiftedOffset - car.x));
          if (car.dir === 'south') car.x += Math.sign(cx + shiftedOffset - car.x) * Math.min(shiftRate, Math.abs(cx + shiftedOffset - car.x));
          if (car.dir === 'west') car.y += Math.sign(cy + shiftedOffset - car.y) * Math.min(shiftRate, Math.abs(cy + shiftedOffset - car.y));
          if (car.dir === 'east') car.y += Math.sign(cy - shiftedOffset - car.y) * Math.min(shiftRate, Math.abs(cy - shiftedOffset - car.y));
        }
      }

      if (
        car.x < -margin ||
        car.x > viewWidth + margin ||
        car.y < -margin ||
        car.y > viewHeight + margin
      ) {
        if (!car.crashed) {
          carsPassed += 1;
          score += 10;
          if (carsPassed >= targetCars) {
            gameState = 'won';
          }
        }
        cars.splice(i, 1);
      }
    }

    checkCollisions();
  }

  function render() {
    drawIntersection();
    drawLaneClosure();
    drawCars();
    drawCrashEffects();
    drawTrafficLights();
    drawHUD();
    drawTutorialHint();
    drawOverlay();
  }

  let lastTime = 0;
  function gameLoop(timestamp) {
    if (!lastTime) {
      lastTime = timestamp;
    }

    // Clamp delta time to avoid huge jumps when tab is inactive
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
    lastTime = timestamp;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
  }

  canvas.addEventListener('pointerdown', handlePointerDown);
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();
  requestAnimationFrame(gameLoop);
})();
