# Attribution

## Data

| What | From | Used for |
|---|---|---|
| Monthly gravity fields, GRACE [RL06](https://doi.org/10.5067/GRGSM-20J06) and GRACE-FO [RL06.3](https://doi.org/10.5067/GFL20-MJ063), to degree and order 60 | NASA Jet Propulsion Laboratory | the geoid and the water maps |
| TN-13, degree 1 | NASA Jet Propulsion Laboratory | the shift of the Earth's middle |
| TN-14, C20 and C30 from satellite laser ranging | NASA Goddard Space Flight Center | the two numbers GRACE measures poorly |
| Ice age rebound, ICE-6G_D (VM5a), Peltier, Argus and Drummond (2018) | [GravIS](https://gravis.gfz.de), GFZ Helmholtz Centre for Geosciences | taken out of the water maps |

All of them were downloaded from GFZ's [public server](https://isdc-data.gfz.de/). GRACE was a mission of NASA and the
German Aerospace Center (DLR). GRACE-FO is a mission of NASA and GFZ. The files in `public/data/` are my own processing
of these fields and are not a product of the mission teams.

## Pictures

| File in `public/textures/` | Source | Changes | SHA-256 |
|---|---|---|---|
| `earth_land.jpg` | [Blue Marble: Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/), September 2004, NASA Earth Observatory (Reto Stöckli, NASA GSFC) | resized; the sea filled in from the nearest land | `d09d39f5d74f202954ae508e7ea6ce8472dc25c3a14c2a82ad6fa0af272523ea` |
| `earth_shore.png` | [Natural Earth](https://www.naturalearthdata.com/), land at 1:50m, public domain | distance from the shore worked out on a grid | `ced1085050990273cd021978f6ccfbc59392e11d9272a9c5324ed1bd467a8139` |

The colour of the sea is painted. The stars are made up and are not a star catalogue.

## Fonts, software and icons

- IBM Plex Sans, SIL Open Font License 1.1, through the `@fontsource/ibm-plex-sans` package.
- [three.js](https://threejs.org), MIT.
- Lucide icon paths, ISC licence.
