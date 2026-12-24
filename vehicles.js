window.TC = window.TC || {};

window.TC.cars = [];
window.TC.crashEffects = [];

window.TC.spawnCar = function spawnCar(layout, viewWidth, viewHeight, level, closedDir, pendingClosedDir) {
  const { DIRECTIONS, CAR_COLORS, VEHICLE_SPECS, LEVEL_CONFIG, cars } = window.TC;
  const openDirs = DIRECTIONS.filter((d) => d !== closedDir && d !== pendingClosedDir);
  if (openDirs.length === 0) return;

  const dir = openDirs[Math.floor(Math.random() * openDirs.length)];
  const { cx, cy, halfRoad } = layout;
  const laneOffset = halfRoad / 2;

  const roll = Math.random();
  const type =
    roll < 0.1
      ? 'ambulance'
      : roll < 0.28
        ? 'bike'
        : roll < 0.68
          ? 'car'
          : roll < 0.85
            ? 'truck'
            : 'bus';
  const spec = VEHICLE_SPECS[type];
  const length = spec.length;
  const width = spec.width;

  const cfg = LEVEL_CONFIG[level] || LEVEL_CONFIG[1];
  const baseSpeed = cfg.minSpeed + Math.random() * (cfg.maxSpeed - cfg.minSpeed);
  const speed = baseSpeed * spec.speedMult;
  const color =
    type === 'ambulance'
      ? '#ffffff'
      : type === 'bus'
        ? '#f4b400'
        : CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)];

  let x, y, vx, vy;
  switch (dir) {
    case 'north':
      x = cx - laneOffset;
      y = -length;
      vx = 0;
      vy = 1;
      break;
    case 'south':
      x = cx + laneOffset;
      y = viewHeight + length;
      vx = 0;
      vy = -1;
      break;
    case 'west':
      x = -length;
      y = cy + laneOffset;
      vx = 1;
      vy = 0;
      break;
    case 'east':
      x = viewWidth + length;
      y = cy - laneOffset;
      vx = -1;
      vy = 0;
      break;
  }

  const minSpawnGap = length * 1.8;
  for (const car of cars) {
    if (car.dir === dir && Math.hypot(car.x - x, car.y - y) < minSpawnGap) {
      return;
    }
  }

  cars.push({
    type,
    dir,
    x,
    y,
    vx,
    vy,
    length,
    width,
    speed,
    currentSpeed: speed,
    color,
    crashed: false,
    age: 0,
    waitTime: 0,
    honked: false,
    jumpedRed: false,
    urgencyLimit: type === 'ambulance' ? 10 : 0
  });

  if (type === 'ambulance' && window.TC.audio) {
    window.TC.audio.playSiren();
  }
};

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
  if (car.crashed) return true;

  const myPos = getCarAxisPos(car);
  const frontPos = myPos + car.length / 2;

  const lightState = window.TC.trafficLights[car.dir].state;
  if (!car.jumpedRed && (lightState === 'red' || lightState === 'yellow')) {
    const stopPos = getStopLineAxisPos(car.dir, layout);
    const distToStop = stopPos - frontPos;
    if (distToStop >= -2 && distToStop <= 10) {
      return true;
    }
  }

  const minFollowingGap = car.length + 12;
  for (const other of window.TC.cars) {
    if (other === car || other.dir !== car.dir) continue;
    const gap = getCarAxisPos(other) - myPos;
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

window.TC.updateVehicles = function updateVehicles(dt, layout, viewWidth, viewHeight, closedDir, onCarPassed, onCollision) {
  const { cars } = window.TC;
  const margin = 60;

  const isRain = window.TC.state.level === 2;

  for (let i = cars.length - 1; i >= 0; i--) {
    const car = cars[i];
    car.age += dt;
    const mustStop = shouldCarStop(car, layout);

    if (car.crashed) {
      car.currentSpeed = 0;
    } else if (mustStop) {
      car.waitTime += dt;
      if (car.waitTime >= 8 && !car.honked) {
        car.honked = true;
        if (window.TC.audio) window.TC.audio.playHorn();
      }
      if (car.waitTime >= 11) {
        car.jumpedRed = true;
      }
      // Rain makes cars brake more slowly
      car.currentSpeed = isRain
        ? Math.max(0, car.currentSpeed - 150 * dt)
        : 0;
    } else {
      car.waitTime = 0;
      car.honked = false;
      car.currentSpeed = isRain
        ? Math.min(car.speed, car.currentSpeed + 180 * dt)
        : car.speed;
    }

    if (car.currentSpeed > 0) {
      car.x += car.vx * car.currentSpeed * dt;
      car.y += car.vy * car.currentSpeed * dt;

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
        onCarPassed(car);
      }
      cars.splice(i, 1);
    }
  }

  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    if (a.crashed) continue;
    const boxA = getCarBounds(a);

    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j];
      if (b.crashed) continue;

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
        window.TC.crashEffects.push({
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          age: 0,
          duration: 1.2
        });
        onCollision();
      }
    }
  }
};

window.TC.updateCrashEffects = function updateCrashEffects(dt) {
  const { crashEffects } = window.TC;
  for (let i = crashEffects.length - 1; i >= 0; i--) {
    crashEffects[i].age += dt;
    if (crashEffects[i].age >= crashEffects[i].duration) {
      crashEffects.splice(i, 1);
    }
  }
};

window.TC.drawCars = function drawCars(ctx) {
  const isNight = window.TC.state.level === 2;

  for (const car of window.TC.cars) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(Math.atan2(car.vy, car.vx));

    // Headlight beams at night (Level 2)
    if (isNight && !car.crashed) {
      const beamLen = 58;
      const beamSpread = car.width * 0.85;
      const grad = ctx.createLinearGradient(car.length / 2, 0, car.length / 2 + beamLen, 0);
      grad.addColorStop(0, 'rgba(255, 243, 176, 0.42)');
      grad.addColorStop(1, 'rgba(255, 243, 176, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(car.length / 2, -car.width / 2 + 2);
      ctx.lineTo(car.length / 2 + beamLen, -beamSpread);
      ctx.lineTo(car.length / 2 + beamLen, beamSpread);
      ctx.lineTo(car.length / 2, car.width / 2 - 2);
      ctx.closePath();
      ctx.fill();
    }

    if (car.type === 'bike') {
      ctx.fillStyle = '#1b1f24';
      ctx.fillRect(-car.length / 2, -2, 6, 4);
      ctx.fillRect(car.length / 2 - 6, -2, 6, 4);
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.roundRect(-car.length / 2 + 3, -car.width / 2 + 1, car.length - 6, car.width - 2, 3);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-1, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3b0';
      ctx.fillRect(car.length / 2 - 2, -2, 2, 4);
    } else if (car.type === 'truck') {
      ctx.fillStyle = '#dee2e6';
      ctx.beginPath();
      ctx.roundRect(-car.length / 2, -car.width / 2, car.length - 14, car.width, 3);
      ctx.fill();
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.roundRect(car.length / 2 - 13, -car.width / 2 + 1, 13, car.width - 2, 4);
      ctx.fill();
      ctx.fillStyle = '#1d2d44';
      ctx.fillRect(car.length / 2 - 6, -car.width / 2 + 3, 4, car.width - 6);
      ctx.fillStyle = '#fff3b0';
      ctx.fillRect(car.length / 2 - 2, -car.width / 2 + 2, 2, 4);
      ctx.fillRect(car.length / 2 - 2, car.width / 2 - 6, 2, 4);
    } else if (car.type === 'bus') {
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.roundRect(-car.length / 2, -car.width / 2, car.length, car.width, 5);
      ctx.fill();
      ctx.fillStyle = '#1d2d44';
      ctx.fillRect(car.length / 2 - 7, -car.width / 2 + 2, 5, car.width - 4);
      ctx.fillStyle = '#e9ecef';
      ctx.beginPath();
      ctx.roundRect(-6, -car.width / 2 + 4, 14, car.width - 8, 2);
      ctx.fill();
      ctx.fillStyle = '#fff3b0';
      ctx.fillRect(car.length / 2 - 2, -car.width / 2 + 2, 2, 4);
      ctx.fillRect(car.length / 2 - 2, car.width / 2 - 6, 2, 4);
    } else if (car.type === 'ambulance') {
      // White ambulance body
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(-car.length / 2, -car.width / 2, car.length, car.width, 5);
      ctx.fill();

      // Red cross on roof
      ctx.fillStyle = '#e63946';
      ctx.fillRect(-10, -2, 8, 4);
      ctx.fillRect(-8, -4, 4, 8);

      // Windshield
      ctx.fillStyle = '#1d2d44';
      ctx.beginPath();
      ctx.roundRect(4, -car.width / 2 + 3, 7, car.width - 6, 2);
      ctx.fill();

      // Flashing red/blue roof lights
      const flashRed = Math.floor(car.age * 5) % 2 === 0;
      ctx.fillStyle = flashRed ? '#ff3b30' : '#007aff';
      ctx.beginPath();
      ctx.arc(0, -4, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = flashRed ? '#007aff' : '#ff3b30';
      ctx.beginPath();
      ctx.arc(0, 4, 3, 0, Math.PI * 2);
      ctx.fill();

      // Headlights
      ctx.fillStyle = '#fff3b0';
      ctx.fillRect(car.length / 2 - 2, -car.width / 2 + 2, 2, 4);
      ctx.fillRect(car.length / 2 - 2, car.width / 2 - 6, 2, 4);
    } else {
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.roundRect(-car.length / 2, -car.width / 2, car.length, car.width, 5);
      ctx.fill();
      ctx.fillStyle = '#1d2d44';
      ctx.beginPath();
      ctx.roundRect(2, -car.width / 2 + 3, 8, car.width - 6, 2);
      ctx.fill();
      ctx.fillStyle = '#fff3b0';
      ctx.fillRect(car.length / 2 - 2, -car.width / 2 + 2, 2, 4);
      ctx.fillRect(car.length / 2 - 2, car.width / 2 - 6, 2, 4);
    }

    ctx.restore();

    // Ambulance timer badge
    if (car.type === 'ambulance' && !car.crashed) {
      const remaining = Math.ceil(car.urgencyLimit - car.age);
      const isLate = remaining <= 0;
      ctx.save();
      ctx.fillStyle = isLate ? '#ff3b30' : remaining <= 3 ? '#ffcc00' : '#34c759';
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(isLate ? 'LATE' : `${remaining}s`, car.x, car.y - car.width / 2 - 8);
      ctx.restore();
    }

    // Angry / honk / red-light jump warning
    if (!car.crashed && !car.jumpedRed && car.waitTime >= 5) {
      const isWarning = car.waitTime >= 8;
      const pulse = Math.floor(car.age * 6) % 2 === 0;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = isWarning ? (pulse ? '#ff3b30' : '#ffcc00') : '#ff9f1c';
      const label = isWarning ? 'HONK! !!' : '😠';
      const offsetY = car.type === 'ambulance' ? 22 : 8;
      ctx.fillText(label, car.x, car.y - car.width / 2 - offsetY);
      ctx.restore();
    }
  }
};

window.TC.drawCrashEffects = function drawCrashEffects(ctx) {
  for (const fx of window.TC.crashEffects) {
    const t = Math.min(fx.age / fx.duration, 1);
    const alpha = 1 - t;
    const radius = 10 + t * 28;

    ctx.save();
    ctx.globalAlpha = alpha;

    ctx.strokeStyle = '#ff9f1c';
    ctx.lineWidth = 4 * (1 - t) + 1;
    ctx.beginPath();
    ctx.arc(fx.x, fx.y, radius, 0, Math.PI * 2);
    ctx.stroke();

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

    // Ambulance timer badge
    if (car.type === 'ambulance' && !car.crashed) {
      const remaining = Math.ceil(car.urgencyLimit - car.age);
      const isLate = remaining <= 0;
      ctx.save();
      ctx.fillStyle = isLate ? '#ff3b30' : remaining <= 3 ? '#ffcc00' : '#34c759';
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(isLate ? 'LATE' : `${remaining}s`, car.x, car.y - car.width / 2 - 8);
      ctx.restore();
    }

    // Angry / honk / red-light jump warning
    if (!car.crashed && !car.jumpedRed && car.waitTime >= 5) {
      const isWarning = car.waitTime >= 8;
      const pulse = Math.floor(car.age * 6) % 2 === 0;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = isWarning ? (pulse ? '#ff3b30' : '#ffcc00') : '#ff9f1c';
      const label = isWarning ? 'HONK! !!' : '😠';
      const offsetY = car.type === 'ambulance' ? 22 : 8;
      ctx.fillText(label, car.x, car.y - car.width / 2 - offsetY);
      ctx.restore();
    }
  }
};
