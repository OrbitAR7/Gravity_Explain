# Exports

These scripts made the files in `public/` and the reference numbers in `tests/`. Their output is committed, so the
site builds and tests without them.

```bash
python3 -m venv .venv
.venv/bin/pip install -r export/requirements.txt
.venv/bin/python export/fields.py FOLDER                                 # a second or two
.venv/bin/python export/pictures.py BLUE_MARBLE.jpg ne_50m_land.shp      # about 15 seconds
.venv/bin/python export/pair_check.py                                    # under a minute
```

| Script | Writes | Contents |
|---|---|---|
| `fields.py` | `public/data/geoid.bin` | height of the geoid, 3,721 coefficients in metres (float32) |
| | `public/data/water.bin` | 261 months × 3,721 coefficients of water height, in units of 0.001 cm (int16) |
| | `public/data/months.json` | the date of each month and the settings |
| | `tests/reference.json` | values at chosen places and rings, summed in Python |
| `pictures.py` | `public/textures/` | the land, and the distance from the shore |
| `pair_check.py` | `tests/pair.json` | the change of the gap, from Newton's equations for both satellites |

`fields.py` expects this folder:

| Folder | Files | From GFZ's [public server](https://isdc-data.gfz.de/) |
|---|---|---|
| `grace/` | 163 `GSM-2_*_GRAC_JPLEM_BA01_0600.gz` | JPL's GRACE fields, RL06 |
| `grace-fo/` | 98 `GSM-2_*_GRFO_JPLEM_BA01_0603.gz` | JPL's GRACE-FO fields, RL06.3 |
| `corrections/` | `TN-13_GEOC_JPL_RL06.3.txt`, `TN-14_C30_C20_SLR_GSFC.txt`, `GRAVIS-2B_GIA_ICE-6G_D_VM5a_0004.gz` | degree 1, C20 and C30, and the ice age rebound |

Coefficients are stored by degree: C(n,0), C(n,1), S(n,1), C(n,2), S(n,2) and so on, fully normalised.
