window.TC = window.TC || {};

window.TC.DIRECTIONS = ['north', 'south', 'west', 'east'];
window.TC.CAR_COLORS = ['#e63946', '#457b9d', '#f4a261', '#2a9d8f', '#e9c46a', '#a8dadc'];

window.TC.VEHICLE_SPECS = {
  bike:      { length: 22, width: 10, speedMult: 1.25 },
  car:       { length: 34, width: 18, speedMult: 1.0 },
  truck:     { length: 48, width: 20, speedMult: 0.78 },
  bus:       { length: 54, width: 20, speedMult: 0.82 },
  ambulance: { length: 40, width: 19, speedMult: 1.35 }
};

window.TC.LEVEL_CONFIG = {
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

window.TC.getRoadLayout = function getRoadLayout(viewWidth, viewHeight) {
  const cx = viewWidth / 2;
  const cy = viewHeight / 2;
  const minDim = Math.min(viewWidth, viewHeight);
  const roadWidth = Math.max(96, Math.min(180, Math.round(minDim * 0.24)));
  const halfRoad = roadWidth / 2;
  const stopOffset = halfRoad + 14;

  return { cx, cy, roadWidth, halfRoad, stopOffset };
};
