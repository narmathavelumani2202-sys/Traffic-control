(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const TC = window.TC;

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

  function handlePointerDown(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const s = TC.state;

    if (s.gameState !== 'playing') {
      const btn = TC.getOverlayButtonRect(viewWidth, viewHeight);
      if (x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h) {
        if (s.gameState === 'start') {
          TC.startLevel(1);
        } else if (s.gameState === 'won') {
          TC.startLevel(s.level === 1 ? 2 : 1);
        } else {
          TC.startLevel(s.level);
        }
      }
      return;
    }

    const layout = TC.getRoadLayout(viewWidth, viewHeight);
    TC.handleSignalTap(x, y, layout);
  }

  function update(dt) {
    TC.updateCrashEffects(dt);

    const s = TC.state;
    if (s.gameState !== 'playing') return;

    if (!TC.updateLevelTimers(dt)) return;
    TC.updateTrafficLights(dt);

    const layout = TC.getRoadLayout(viewWidth, viewHeight);

    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      TC.spawnCar(layout, viewWidth, viewHeight, s.level, s.closedDir, s.pendingClosedDir);
      const cfg = TC.LEVEL_CONFIG[s.level] || TC.LEVEL_CONFIG[1];
      s.spawnTimer = cfg.minSpawnInterval + Math.random() * (cfg.maxSpawnInterval - cfg.minSpawnInterval);
    }

    TC.updateVehicles(
      dt,
      layout,
      viewWidth,
      viewHeight,
      s.closedDir,
      (car) => {
        s.carsPassed += 1;
        if (car.type === 'ambulance') {
          if (car.age <= car.urgencyLimit) {
            s.score += 30; // +10 base + 20 quick bonus
          } else {
            s.score = Math.max(0, s.score - 10); // delayed penalty
          }
        } else {
          s.score += 10;
        }
        if (s.carsPassed >= s.targetCars) {
          s.gameState = 'won';
        }
      },
      () => {
        s.loseReason = 'collision';
        s.gameState = 'lost';
      }
    );
  }

  function render() {
    const layout = TC.getRoadLayout(viewWidth, viewHeight);
    TC.drawIntersection(ctx, layout, viewWidth, viewHeight);
    TC.drawLaneClosure(ctx, layout, viewWidth);
    TC.drawCars(ctx);
    TC.drawCrashEffects(ctx);
    TC.drawNightAndRain(ctx, viewWidth, viewHeight, performance.now() / 1000);
    TC.drawTrafficLights(ctx, layout);
    TC.drawHUD(ctx, viewWidth);
    TC.drawTutorialHint(ctx, viewWidth, viewHeight);
    TC.drawOverlay(ctx, viewWidth, viewHeight);
  }

  let lastTime = 0;
  function gameLoop(timestamp) {
    if (!lastTime) lastTime = timestamp;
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
