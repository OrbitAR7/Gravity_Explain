"""Makes the two pictures the globe is painted with.

    python export/pictures.py BLUE_MARBLE.jpg ne_50m_land.shp

earth_land.jpg: NASA's Blue Marble with the sea filled in from the nearest land, so that the shader can put the
shore where it belongs. earth_shore.png: distance from the shore, black far out at sea, white far inland.
Needs numpy, scipy and pillow.
"""
import os
import struct
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import cKDTree

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "textures")
WIDTH, HEIGHT = 4096, 2048
REACH_KM = 254  # farther than this from the shore the picture is plain black or white


def rings(path):
    """All rings of a polygon shapefile, as arrays of longitude and latitude."""
    raw = open(path, "rb").read()
    at = 100
    while at < len(raw):
        size = struct.unpack(">i", raw[at + 4:at + 8])[0] * 2
        rec = raw[at + 8:at + 8 + size]
        at += 8 + size
        if struct.unpack("<i", rec[:4])[0] != 5:
            continue
        parts, points = struct.unpack("<2i", rec[36:44])
        starts = list(struct.unpack(f"<{parts}i", rec[44:44 + 4 * parts])) + [points]
        xy = np.frombuffer(rec, "<f8", 2 * points, 44 + 4 * parts).reshape(-1, 2)
        for a, b in zip(starts, starts[1:]):
            yield xy[a:b]


def on_sphere(lon, lat):
    lon, lat = np.radians(lon), np.radians(lat)
    return np.stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)], -1)


def main(marble, shapes):
    outlines = list(rings(shapes))
    # land or sea, on a grid four times finer than needed; clockwise rings are land, the others are inland seas
    big = Image.new("1", (2 * WIDTH, 2 * HEIGHT))
    pen = ImageDraw.Draw(big)
    clockwise = [((r[1:, 0] - r[:-1, 0]) * (r[1:, 1] + r[:-1, 1])).sum() > 0 for r in outlines]
    for land in (True, False):
        for r, c in zip(outlines, clockwise):
            if c == land:
                pen.polygon([((x + 180) / 360 * 2 * WIDTH, (90 - y) / 180 * 2 * HEIGHT) for x, y in r], fill=int(land))
    share = np.asarray(big, float).reshape(HEIGHT, 2, WIDTH, 2).mean((1, 3))

    # points every few km along the shore, without the edges where the map is cut at 180 degrees or the pole
    shore = []
    for r in outlines:
        a, b = r[:-1], r[1:]
        cut = ((np.abs(a[:, 0]) > 179.99) & (np.abs(b[:, 0]) > 179.99)) | ((a[:, 1] < -89.9) | (b[:, 1] < -89.9))
        for p, q in zip(a[~cut], b[~cut]):
            k = max(1, int(np.hypot(*(q - p)) / 0.03))
            shore.append(p + (q - p) * np.arange(k)[:, None] / k)
    tree = cKDTree(on_sphere(*np.concatenate(shore).T))
    lon = (np.arange(WIDTH) + .5) / WIDTH * 360 - 180
    lat = 90 - (np.arange(HEIGHT) + .5) / HEIGHT * 180
    km = tree.query(on_sphere(*np.meshgrid(lon, lat)), workers=4)[0] * 6371
    signed = np.where(share > .5, km, -km)
    Image.fromarray(np.uint8(np.clip(127.5 + signed / REACH_KM * 127.5, 0, 255) + .5)).save(os.path.join(OUT, "earth_shore.png"), optimize=True)

    photo = np.asarray(Image.open(marble).convert("RGB"), float)
    h, w = photo.shape[:2]
    inland = np.asarray(Image.fromarray(np.float32(signed)).resize((w, h), Image.BILINEAR)) > 12
    near = ndimage.distance_transform_edt(~inland, return_distances=False, return_indices=True)
    filled = photo[near[0], near[1]]
    soft = np.stack([ndimage.gaussian_filter(filled[..., k], 2.5, mode=("nearest", "wrap")) for k in range(3)], -1)
    out = np.where(inland[..., None], photo, soft)
    Image.fromarray(np.uint8(np.clip(out, 0, 255))).save(os.path.join(OUT, "earth_land.jpg"), quality=88)


if __name__ == "__main__":
    main(*sys.argv[1:3])
