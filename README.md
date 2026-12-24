# Traffic Control

A 2D HTML5 Canvas & vanilla JavaScript traffic simulation game. Manage the four-way intersection signals so vehicles keep moving without collisions.

## How to Play

1. Open `index.html` in any modern desktop or mobile browser.
2. Tap or click **Start Game**.
3. **Tap or click any traffic light** to switch it:
   - **Red → Green** immediately.
   - **Green → Yellow (1s) → Red** so vehicles have time to clear the intersection.
4. Keep crossing traffic from colliding in the intersection.

## Levels

- **Level 1**: Slow, low-density traffic with on-screen tutorial hints. Pass **10 vehicles** to unlock Level 2.
- **Level 2**: Night & rain mode with headlights, slower braking on wet roads, faster traffic, and a **90-second** time limit. Every **25 seconds**, a lane shifts/closes after a **3-second** warning. Pass **25 vehicles** before time runs out to win.

## Vehicles & Scoring

- **Bikes, Cars, Trucks, Buses**: Different sizes and speeds; `+10` base points per safe exit.
- **Ambulance**: Flashing lights and a **10-second** urgency timer (`+30` base points if it passes in time, `-10` penalty if delayed).
- **Combo Multiplier**: Consecutive safe passes build up to a **4×** score multiplier.
- **Impatient Drivers**: Vehicles waiting too long show an angry icon, honk (`8s+`), and will **jump the red light** (`11s+`).
- **High Score**: Automatically saved in `localStorage`.
