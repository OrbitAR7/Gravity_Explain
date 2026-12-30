# Gravity Explain

[![CI](https://github.com/OrbitAR7/Gravity_Explain/actions/workflows/CI.yml/badge.svg)](https://github.com/OrbitAR7/Gravity_Explain/actions/workflows/CI.yml)

**A guided 3D tour that starts from zero: can you weigh a river from space?**

**[Open the live app →](https://orbitar7.github.io/Gravity_Explain/)** (runs in the browser; no install)

[![Gravity Explain, step 4: the Earth coloured by the height of a calm sea, its lumps drawn 10,000 times too tall, with the dip south of India marked 105 m lower](docs/screenshot.jpg)](https://orbitar7.github.io/Gravity_Explain/)

Every year about 2,000 billion tonnes of water come and go around the Amazon. Two satellites, GRACE-FO, weigh it by measuring the distance between each other. The tour explains how in 16 short steps. Each step shows one idea and gives you one thing to try, and none of them assumes you know any physics.

The lumpy Earth and the water maps are real: 261 monthly gravity fields from GRACE and GRACE-FO, April 2002 to September 2026. Your browser holds them as spherical harmonics and works out every map, ring and line as you watch, so in step 15 you can put a ring anywhere on Earth and weigh the water inside it.

Every step also has a "Go deeper" section with the terms, equations, limits and sources. In step 5 it can put a single spherical harmonic on the globe.

## The steps

**Gravity is not the same everywhere**

1. Can you weigh a river from space?
2. Everything with mass pulls.
3. A bag of sugar gains five grams between the equator and the North Pole.
4. A calm sea has hills and dips, up to 105 metres deep.
5. That shape can be built from simple bumps and kept as a list of numbers.

**Feeling it from orbit**

6. A satellite is always falling.
7. A heavy place on the ground changes its speed by a few millionths of a metre a second.
8. Fly two satellites, and the gap between them shows it.
9. More water under them makes a bigger change, so the gap is a scale.
10. From 490 km up the picture is blurred.

**Weighing water**

11. The tracks of one month cover the whole Earth.
12. Take the average map away from each month's map, and what is left is mostly water.
13. The Amazon breathes in and out by about 2,000 billion tonnes a year.
14. Greenland loses about 260 billion tonnes a year, and that does not come back.
15. Weigh any place yourself.

**Looking back**

16. The whole chain, from a distance to a weight.

`?step=amazon` opens a step directly, and `?step=amazon&deeper` opens it with "Go deeper" unfolded.

## Running

Requires **Node.js 22.12 or newer**.

```bash
npm install
npm run dev          # open the address it prints
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local development server. |
| `npm run build` | Type-check and build a static site in `dist/`. |
| `npm test` | Run the tests. |
| `npm run lint` | Run ESLint. |

The data in `public/data/` is committed, so none of this needs Python. [export/README.md](export/README.md) says how it was made.

## How the numbers are made

- **Geoid.** The mean of all 261 fields, to degree and order 60, as a height above the WGS 84 ellipsoid.
- **Water maps.** Each month minus the 2004 to 2009 average. C20 (and C30 for GRACE-FO) comes from satellite laser ranging and degree 1 from TN-13. The ice age rebound (ICE-6G_D) is removed, then the stripes (Swenson and Wahr, 2006), and the maps are smoothed with a 300 km Gaussian filter.
- **Rings.** The water inside a circle is summed directly from the harmonics, without a grid.
- **Two satellites.** Hill's equations around a round orbit 490 km up, with the satellites 220 km apart and a disc of water on a ground that gives way under it.

## What the tests check

- The browser's geoid, water maps and ring sums match the Python export script.
- The change of the gap matches a separate Python program that flies both satellites in Newton's equations. The two agree to within one per cent.
- The lowest and highest points of the geoid are where they are known to be.
- Gravity at the equator and the poles, the time a ball takes to fall, the speed of a round orbit and the spacing of the tracks.

CI runs the tests, lint and build on every push, then deploys `main` to GitHub Pages.

## Limits

- The maps cannot show anything much smaller than 300 km, and near a coast land and sea mix. The rings are plain circles with no correction for that, so their numbers are for learning. For research use the mission teams' own products.
- For the ring around Greenland the trend is −257 billion tonnes a year. [NASA gives 264](https://science.nasa.gov/svs/greenland-ice-mass-loss-2002-2025/) lost for Greenland alone (2002 to 2025). The ring also holds some ice of Arctic Canada and Iceland, and loses some of Greenland's to the blur.
- The heavy place and the lakes in steps 7 to 10 are made up. Their pull is calculated.
- Tides, air, sunlight, the Moon and the Sun are left out of the orbits. The mission teams have to deal with all of them, and that is the hard part of the real work.

A note on the picture says when something is not drawn to scale.

## Project layout

```text
src/
  steps/        the 16 steps
  physics/      spherical harmonics, the smooth Earth and its orbits, the two satellites
  scene/        three.js scene, globe, satellites, lines, labels
  ui/           text panel, graphs, colour bar, controls
export/         Python scripts that made the data, the pictures and one of the checks
public/data/    the geoid and 261 monthly water fields
tests/          Vitest tests and their reference numbers
```

## Related

[caspian-sea-two-ways](https://github.com/OrbitAR7/caspian-sea-two-ways) uses the same kind of gravity fields for research: the falling Caspian Sea, by height and by mass. The other tours are [GNSS Explain](https://github.com/OrbitAR7/GNSS_Explain), [Saturn Explain](https://github.com/OrbitAR7/Saturn_Explain) and [Cislunar Explain](https://github.com/OrbitAR7/Cislunar_Explain).

## Sources

- Gravity fields: GRACE ([RL06](https://doi.org/10.5067/GRGSM-20J06)) and GRACE-FO ([RL06.3](https://doi.org/10.5067/GFL20-MJ063)), NASA Jet Propulsion Laboratory.
- J. Wahr, M. Molenaar, F. Bryan (1998), [Time variability of the Earth's gravity field](https://doi.org/10.1029/98JB02844), J. Geophys. Res. 103(B12).
- S. Swenson, J. Wahr (2006), [Post-processing removal of correlated errors in GRACE data](https://doi.org/10.1029/2005GL025285), Geophys. Res. Lett. 33.
- J. W. Crowley et al. (2008), [Annual variations in water storage and precipitation in the Amazon Basin](https://doi.org/10.1007/s00190-007-0153-1), J. Geodesy 82.

Every data file, picture, font and library is listed in [ATTRIBUTION.md](ATTRIBUTION.md).

## License

MIT, see [LICENSE](LICENSE). This covers the source code; the data, pictures, fonts and libraries keep their own terms.

## Author

**Hamoud Alshammari**  
Aerospace Engineer
