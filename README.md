# RYNX — Open Road

RYNX is a browser-based countryside driving game built with Three.js. It uses a procedural winding road and rolling terrain, layered hills, forests, shrubs, rocks, atmospheric sky and clouds, a custom red sports car, and moving traffic.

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

Touch controls appear on small screens and touch devices.

