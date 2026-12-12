"""Fill .cache/ with the textures already embedded in house.glb.

build_house.py downloads its CC0 textures from ambientCG on first run. Where
that site cannot be reached, this takes the same images back out of the
committed .glb, so the model can be rebuilt offline:

    python tools/house-model/seed_cache.py apps/web/src/house/house.glb

The images in the .glb are already downscaled to the size the build uses.
"""

from __future__ import annotations

import json
import struct
import sys
from pathlib import Path

CACHE = Path(__file__).resolve().parent / ".cache"


def main(glb_path: str) -> None:
    data = Path(glb_path).read_bytes()
    json_length = struct.unpack("<I", data[12:16])[0]
    gltf = json.loads(data[20 : 20 + json_length])
    binary = data[20 + json_length + 8 :]
    for image in gltf.get("images", []):
        name = image["name"]  # e.g. WoodFloor051_1K-JPG_Color
        asset = name.split("_", 1)[0]
        view = gltf["bufferViews"][image["bufferView"]]
        start = view.get("byteOffset", 0)
        folder = CACHE / asset
        folder.mkdir(parents=True, exist_ok=True)
        # Blender reads the image by its content, so a PNG may keep the .jpg name
        # build_house.py looks for
        (folder / f"{name}.jpg").write_bytes(binary[start : start + view["byteLength"]])
        print(f"{asset}: {name}")


if __name__ == "__main__":
    main(sys.argv[1])
