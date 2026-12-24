window.TC = window.TC || {};

window.TC.state = {
  score: 0,
  highScore: Number(localStorage.getItem('tc_high_score')) || 0,
  combo: 0,
  carsPassed: 0,
  level: 1,
  targetCars: window.TC.LEVEL_CONFIG[1].targetCars,
  elapsedTime: 0,
  spawnTimer: 0.6,
  slowMoTimer: 0,
  gameState: 'start', // 'start' | 'playing' | 'won' | 'lost'
  loseReason: 'collision', // 'collision' | 'timeout'
  closedDir: null,
  pendingClosedDir: null,
  laneEventTimer: 25,
  laneWarningTimer: 0
};

window.TC.startLevel = function startLevel(nextLevel) {
  const s = window.TC.state;
  s.level = nextLevel;
  s.targetCars = window.TC.LEVEL_CONFIG[nextLevel].targetCars;
  window.TC.cars.length = 0;
  window.TC.crashEffects.length = 0;
  window.TC.resetTrafficLights();
  if (nextLevel === 1) {
    s.score = 0;
  }
  s.combo = 0;
  s.carsPassed = 0;
  s.elapsedTime = 0;
  s.spawnTimer = 0.6;
  s.slowMoTimer = 0;
  s.loseReason = 'collision';
  s.closedDir = null;
  s.pendingClosedDir = null;
  s.laneEventTimer = 25;
  s.laneWarningTimer = 0;
  s.gameState = 'playing';
};

window.TC.updateLevelTimers = function updateLevelTimers(dt) {
  const s = window.TC.state;
  const levelCfg = window.TC.LEVEL_CONFIG[s.level];

  s.elapsedTime += dt;
  if (levelCfg.timeLimit && s.elapsedTime >= levelCfg.timeLimit) {
    s.loseReason = 'timeout';
    s.gameState = 'lost';
    return false;
  }

  if (s.level === 2) {
    if (s.laneWarningTimer > 0) {
      s.laneWarningTimer -= dt;
      if (s.laneWarningTimer <= 0) {
        s.closedDir = s.pendingClosedDir;
        s.pendingClosedDir = null;
        s.laneWarningTimer = 0;
      }
    } else {
      s.laneEventTimer -= dt;
      if (s.laneEventTimer <= 0) {
        const candidates = window.TC.DIRECTIONS.filter((d) => d !== s.closedDir);
        s.pendingClosedDir = candidates[Math.floor(Math.random() * candidates.length)];
        s.laneWarningTimer = 3.0;
        s.laneEventTimer = 25.0;
      }
    }
  }

  return true;
};
