# RYNX — Open Road

RYNX is a browser-based countryside driving game built with Three.js. It has a two-way road with double yellow center lines, traffic in both directions, and a different winding route each session. Signed scenic exits branch away from the main road and rejoin it. The landscape includes rolling terrain, forests, shrubs, rocks, atmospheric sky and clouds, and a custom red sports car.

Choose **Free Drive** or **Police Pursuit** on the start screen. Pursuit mode sends flashing police cars from ahead and behind. They drive faster than the player and steer toward the player's lane to intercept.

To take a signed exit, steer toward its branch as you reach the split. The branch follows its own curve before returning to the main road.

## Run it locally

Serve this folder with any static web server. For example, with Python installed:

```sh
python -m http.server 4173
```

Then open `http://localhost:4173` in a modern browser. Three.js is loaded from esm.sh, so an internet connection is needed on first load.

## Controls

- **W / ↑** accelerate
- **S / ↓** brake and reverse
- **A / ←**, **D / →** steer
- **Space** handbrake
- **R** reset car
- **C** switch between chase and hood camera
- **Esc** pause or resume

Traffic collisions damage the car. The health bar drains on impact; at 0%, the car stops until reset with **R** or the reset button.

Stay in the right lane and watch for oncoming traffic.

Runs are scored from distance, top speed, and pursuit time. The top five runs are saved in the browser's local storage, so the scoreboard is local to that browser.

Touch controls appear on small screens and touch devices.

