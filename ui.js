window.TC = window.TC || {};

window.TC.formatTime = function formatTime(seconds) {
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

window.TC.drawIntersection = function drawIntersection(ctx, layout, viewWidth, viewHeight) {
  const { cx, cy, roadWidth, halfRoad, stopOffset } = layout;

  ctx.fillStyle = '#2f5e3b';
  ctx.fillRect(0, 0, viewWidth, viewHeight);

  const curbPad = 6;
  ctx.fillStyle = '#525b63';
  ctx.fillRect(0, cy - halfRoad - curbPad, viewWidth, roadWidth + curbPad * 2);
  ctx.fillRect(cx - halfRoad - curbPad, 0, roadWidth + curbPad * 2, viewHeight);

  ctx.fillStyle = '#333940';
  ctx.fillRect(0, cy - halfRoad, viewWidth, roadWidth);
  ctx.fillRect(cx - halfRoad, 0, roadWidth, viewHeight);

  ctx.save();
  ctx.strokeStyle = '#f2c94c';
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 14]);

  ctx.beginPath();
  ctx.moveTo(0, cy);
  ctx.lineTo(cx - stopOffset, cy);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx + stopOffset, cy);
  ctx.lineTo(viewWidth, cy);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, cy - stopOffset);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, cy + stopOffset);
  ctx.lineTo(cx, viewHeight);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.lineCap = 'butt';

  ctx.beginPath();
  ctx.moveTo(cx + 3, cy + stopOffset);
  ctx.lineTo(cx + halfRoad - 3, cy + stopOffset);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - halfRoad + 3, cy - stopOffset);
  ctx.lineTo(cx - 3, cy - stopOffset);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - stopOffset, cy + 3);
  ctx.lineTo(cx - stopOffset, cy + halfRoad - 3);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx + stopOffset, cy - halfRoad + 3);
  ctx.lineTo(cx + stopOffset, cy - 3);
  ctx.stroke();
};

window.TC.drawLaneClosure = function drawLaneClosure(ctx, layout, viewWidth) {
  const s = window.TC.state;
  if (s.level !== 2) return;
  const { cx, cy, halfRoad, stopOffset } = layout;

  if (s.pendingClosedDir && s.laneWarningTimer > 0) {
    const secs = Math.ceil(s.laneWarningTimer);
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
      `Warning: ${s.pendingClosedDir.toUpperCase()} lane shifting in ${secs}s`,
      viewWidth / 2,
      y + boxH / 2
    );
    ctx.restore();
  }

  if (!s.closedDir) return;
  const coneOffset = halfRoad - 10;
  const conePositions = [];

  for (let i = 0; i < 3; i++) {
    const dist = stopOffset + 28 + i * 26;
    if (s.closedDir === 'north') conePositions.push({ x: cx - coneOffset, y: cy - dist });
    if (s.closedDir === 'south') conePositions.push({ x: cx + coneOffset, y: cy + dist });
    if (s.closedDir === 'west') conePositions.push({ x: cx - dist, y: cy + coneOffset });
    if (s.closedDir === 'east') conePositions.push({ x: cx + dist, y: cy - coneOffset });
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
};

window.TC.drawNightAndRain = function drawNightAndRain(ctx, viewWidth, viewHeight, time) {
  if (window.TC.state.level !== 2) return;

  ctx.save();

  // Night overlay
  ctx.fillStyle = 'rgba(8, 14, 28, 0.36)';
  ctx.fillRect(0, 0, viewWidth, viewHeight);

  // Diagonal rain streaks
  ctx.strokeStyle = 'rgba(180, 215, 255, 0.28)';
  ctx.lineWidth = 1.2;
  const dropCount = 70;
  for (let i = 0; i < dropCount; i++) {
    const seed = i * 97.3;
    const x = ((seed * 13 + time * 180) % (viewWidth + 40)) - 20;
    const y = ((seed * 29 + time * 520) % (viewHeight + 40)) - 20;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 6, y + 16);
    ctx.stroke();
  }

  ctx.restore();
};

window.TC.drawHUD = function drawHUD(ctx, viewWidth) {
  const s = window.TC.state;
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

  const cfg = window.TC.LEVEL_CONFIG[s.level];
  const displayTime = cfg.timeLimit
    ? Math.max(0, cfg.timeLimit - s.elapsedTime)
    : s.elapsedTime;

  const multiplier = Math.min(4, 1 + Math.floor(s.combo / 5));

  const items = [
    { label: 'SCORE', value: `${s.score}${multiplier > 1 ? ` (x${multiplier})` : ''}` },
    { label: 'PASSED', value: `${s.carsPassed}/${s.targetCars}` },
    { label: 'LEVEL', value: String(s.level) },
    { label: 'TIME', value: window.TC.formatTime(displayTime) }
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
};

window.TC.drawTutorialHint = function drawTutorialHint(ctx, viewWidth, viewHeight) {
  const s = window.TC.state;
  if (s.gameState !== 'playing' || s.level !== 1 || s.elapsedTime > 12) return;

  const hint =
    s.elapsedTime < 6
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
};

window.TC.getOverlayButtonRect = function getOverlayButtonRect(viewWidth, viewHeight) {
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
};

window.TC.drawOverlay = function drawOverlay(ctx, viewWidth, viewHeight) {
  const s = window.TC.state;
  if (s.gameState === 'playing') return;

  const isStart = s.gameState === 'start';
  const isWin = s.gameState === 'won';
  const btn = window.TC.getOverlayButtonRect(viewWidth, viewHeight);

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
    ctx.fillText('Tap lights to keep cars moving safely.', viewWidth / 2, btn.cardY + 84);
    ctx.fillText(`Pass ${s.targetCars} cars without a collision!`, viewWidth / 2, btn.cardY + 104);

    if (s.highScore > 0) {
      ctx.fillStyle = '#f4b400';
      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Best Score: ${s.highScore}`, viewWidth / 2, btn.cardY + 126);
    }
  } else {
    const title = isWin
      ? s.level === 1
        ? 'Level 1 Complete!'
        : 'You Win!'
      : s.loseReason === 'timeout'
        ? "Time's Up!"
        : 'Collision!';

    const subtitle = isWin
      ? s.level === 1
        ? `${s.targetCars} cars passed safely`
        : 'All levels complete!'
      : s.loseReason === 'timeout'
        ? `Passed ${s.carsPassed}/${s.targetCars} cars in time`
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
      `Score: ${s.score}  •  Best: ${s.highScore}  •  Time: ${window.TC.formatTime(s.elapsedTime)}`,
      viewWidth / 2,
      btn.cardY + 112
    );
  }

  const btnLabel = isStart
    ? 'Start Game'
    : isWin
      ? s.level === 1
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
};
