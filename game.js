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

  function handlePointerDown(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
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

  function update(dt) {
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
  }

  function render() {
    drawIntersection();
    drawTrafficLights();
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
