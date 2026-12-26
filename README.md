# Orbit Watch

A browser-based 3D viewer for the Solar System and the satellites orbiting Earth, with live positions for active
satellites, debris, and a set of deep-space missions.

![status](https://img.shields.io/badge/status-prototype-orange)

## Features

- **Earth and its satellites:** live positions for active, brightest, weather, navigation, science and geostationary
  satellites, plus Starlink and tracked debris from major breakup events. Positions come from CelesTrak TLEs propagated
  with SGP4.
- **Solar System:** the Sun and eight planets with photographic textures, Rayleigh/Mie-style atmospheres, a soft
  terminator, ocean glints, Earth cloud shadows, city lights and auroras, moon eclipse shadows, and Saturn ring shadows.
  Sun glare is occluded by planets; stars vary in brightness, and the scene uses consistent ACES tone mapping.
- **Moons and rings:** 19 moons with surface photos, tidally locked to their planets, and Saturn's rings.
- **Dwarf planets and belts:** Ceres, Pluto, Haumea, Makemake and Eris, plus particle clouds for the asteroid belt and the
  Kuiper belt (toggle with **Belts**).
- **Spacecraft:** live positions for about twenty missions from NASA JPL Horizons, including Mars orbiters, Juno, Voyager 1
  and 2, New Horizons, and missions from ISRO, JAXA and CNSA. Spacecraft with short orbits draw their orbit line.
- **Surface markers:** rovers and landers on Mars and the Moon, including Curiosity, Perseverance, Zhurong, Chandrayaan-3 and
  the Apollo 11 site.
- **Real 3D models:** NASA models for the ISS, Hubble, JWST, Juno, Mars Reconnaissance Orbiter, Voyager and Perseverance.
  Other spacecraft use a simplified stand-in.
- **Search:** find satellites, planets, moons, spacecraft, rovers and dwarf planets by name, or jump to any object by NORAD ID.

## Quick start

Requirements: Python 3.8 or newer. No packages to install; the server uses only the standard library.

```bash
git clone https://github.com/<your-username>/orbit-watch.git
cd orbit-watch
python server.py
```

Then open <http://localhost:8000>.

On first run the server downloads textures and 3D models into `textures/` and `models/` in the background. This takes a few
minutes and a few hundred MB. Log lines show each download; a `FAILED` line means that file was skipped and the page falls back
to a lower resolution.

Add `?lq` to the address (for example `http://localhost:8000/?lq`) to use 2K textures on weaker graphics cards.

## Controls

| Action | Input |
| --- | --- |
| Rotate | Drag |
| Zoom | Scroll wheel, or pinch on touch screens |
| Select an object | Click it |
| Search | Type, use ↑/↓ to select a result, then press Enter (NORAD IDs jump straight to the object) |
| Satellite groups and layers | Use the collapsible panel on the left |
| Follow a selected object | Select it, then use **Follow** in the object panel |
| Simulation time | Use the bottom controls to pause, change rate, choose a date, or return to **Now** |
| Hide/show the interface | Press **H** |
| Go back to the wider view | Scroll out, or use the **Zoom out** button |
| Jump to a body | Use the bottom bar or the **Go to** menu |

Satellite TLEs and short spacecraft ephemerides become unreliable when simulated far from their source dates; the interface shows a warning when the simulation is more than a day from current time or outside an available spacecraft trajectory.

## Project layout

```
orbit-watch/
├── index.html              page layout and styling
├── app.js                  rendering, orbit maths, UI
├── server.py               local server: static files, texture/model cache, JPL Horizons proxy
├── netlify.toml            Netlify configuration
├── netlify/functions/sc.js JPL Horizons proxy for Netlify
├── textures/               created at first run (not in the repository)
└── models/                 created at first run (not in the repository)
```

## Deploying to Netlify

Netlify serves static files and runs short serverless functions, but not `server.py`.

1. Run `python server.py` locally once so that `textures/` and `models/` are fully populated.
2. Commit `textures/` and `models/` along with the other files.
3. Connect the repository in Netlify (**Add new site → Import from Git**). Leave the build command empty; the publish
   directory is set to `.` in `netlify.toml`.

The spacecraft positions are served by `netlify/functions/sc.js`. Satellite positions around Earth are fetched directly from
CelesTrak in the browser.

## Data sources and credits

| Data | Source | Licence / terms |
| --- | --- | --- |
| Planet and Sun textures | [Solar System Scope](https://www.solarsystemscope.com/textures/) | CC BY 4.0 |
| Moon textures | [Celestia content](https://github.com/CelestiaProject/CelestiaContent) | CC BY-NC-SA: non-commercial use only |
| 3D spacecraft models | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) | Public domain (NASA media guidelines) |
| Earth satellite orbits (TLEs) | [CelesTrak](https://celestrak.org) | Free for public use |
| Spacecraft positions | [NASA JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) | Public domain |
| Orbit shapes, dwarf planets | [JPL Small-Body Database](https://ssd.jpl.nasa.gov/sb/) | Public domain |
| Satellite metadata | [SatNOGS DB](https://db.satnogs.org) | Open database |

The Celestia moon textures are licensed for non-commercial use. If you deploy this commercially, replace them.

## Known limitations

- Most spacecraft use a generic stand-in model, not the real hardware.
- Dwarf planets have plain coloured surfaces, and their current positions along the orbit are approximate.
- The asteroid and Kuiper belts are particle clouds, not individual objects.
- Only spacecraft with short orbits (Mars and Moon orbiters) get an orbit line. Deep-space and cruise missions do not.
- Some non-NASA spacecraft IDs were entered without a live check and may not resolve; those entries are silently skipped.
- Moon-surface features are placed approximately, and tidal locking is modelled, but the exact orientation of each
  feature has not been checked against selenographic data.
- Testing has been limited to logic checks and the server; the visuals should be checked in a browser with a real GPU.

## Contributing

Issues and pull requests are welcome. Please run `node --check app.js` and `python -m py_compile server.py` before
submitting.

## Licence

Code: no licence has been chosen yet. Third-party data and textures are licensed as listed above.
