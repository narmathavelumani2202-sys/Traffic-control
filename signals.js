window.TC = window.TC || {};

window.TC.trafficLights = {
  north: { state: 'green', yellowTimer: 0 },
  south: { state: 'green', yellowTimer: 0 },
  west: { state: 'red', yellowTimer: 0 },
  east: { state: 'red', yellowTimer: 0 }
};

window.TC.resetTrafficLights = function resetTrafficLights() {
  const lights = window.TC.trafficLights;
  lights.north = { state: 'green', yellowTimer: 0 };
  lights.south = { state: 'green', yellowTimer: 0 };
  lights.west = { state: 'red', yellowTimer: 0 };
  lights.east = { state: 'red', yellowTimer: 0 };
};

window.TC.getLightPosition = function getLightPosition(dir, layout) {
  const { cx, cy, halfRoad, stopOffset } = layout;
  const offset = halfRoad + 22;
  const armOffset = stopOffset + 10;

  switch (dir) {
    case 'north': return { x: cx - offset, y: cy - armOffset };
    case 'south': return { x: cx + offset, y: cy + armOffset };
    case 'west':  return { x: cx - armOffset, y: cy + offset };
    case 'east':  return { x: cx + armOffset, y: cy - offset };
  }
};

window.TC.handleSignalTap = function handleSignalTap(x, y, layout) {
  const hitHalfW = 24;
  const hitHalfH = 40;
  const lights = window.TC.trafficLights;

  for (const dir of Object.keys(lights)) {
    const pos = window.TC.getLightPosition(dir, layout);
    if (Math.abs(x - pos.x) <= hitHalfW && Math.abs(y - pos.y) <= hitHalfH) {
      const light = lights[dir];
      if (light.state === 'green') {
        light.state = 'yellow';
        light.yellowTimer = 1.0;
      } else if (light.state === 'red') {
        light.state = 'green';
        light.yellowTimer = 0;
      }
      return true;
    }
  }
  return false;
};

window.TC.updateTrafficLights = function updateTrafficLights(dt) {
  const lights = window.TC.trafficLights;
  for (const dir of Object.keys(lights)) {
    const light = lights[dir];
    if (light.state === 'yellow') {
      light.yellowTimer -= dt;
      if (light.yellowTimer <= 0) {
        light.state = 'red';
        light.yellowTimer = 0;
      }
    }
  }
};

window.TC.drawTrafficLights = function drawTrafficLights(ctx, layout) {
  const lights = window.TC.trafficLights;
  for (const dir of Object.keys(lights)) {
    const pos = window.TC.getLightPosition(dir, layout);
    drawSingleTrafficLight(ctx, pos.x, pos.y, lights[dir].state);
  }
};

function drawSingleTrafficLight(ctx, x, y, state) {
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

  const lamps = [
    { key: 'red', dy: -17, on: '#ff3b30', off: '#3d1414' },
    { key: 'yellow', dy: 0, on: '#ffcc00', off: '#3d320d' },
    { key: 'green', dy: 17, on: '#34c759', off: '#12381c' }
  ];

  for (const lamp of lamps) {
    const isActive = state === lamp.key;
    const ly = y + lamp.dy;

    if (isActive) {
      const glow = ctx.createRadialGradient(x, ly, r * 0.4, x, ly, r * 2.6);
      glow.addColorStop(0, lamp.on + 'aa');
      glow.addColorStop(1, lamp.on + '00');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, ly, r * 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    if (isActive) {
      ctx.shadowColor = lamp.on;
      ctx.shadowBlur = 14;
    }
    ctx.fillStyle = isActive ? lamp.on : lamp.off;
    ctx.beginPath();
    ctx.arc(x, ly, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
