"""Builds the font from its spec: build/Sauuna-Regular.ttf and .woff2 from font/sauuna.json (`make font`).

    python tools/generator/build.py [--spec <file>] [--out <directory>]

The version is the file VERSION's, at the repository's root. The same spec, version and requirements.txt give the same bytes, on
macOS and Linux.
"""

import argparse
import sys
from pathlib import Path

from font import FAMILY, STYLE, build
from spec import SpecError, read_spec

ROOT = Path(__file__).resolve().parents[2]


def main():
    parser = argparse.ArgumentParser(description="Builds the font from its spec.")
    parser.add_argument("--spec", type=Path, default=ROOT / "font" / "sauuna.json")
    parser.add_argument("--out", type=Path, default=ROOT / "build")
    args = parser.parse_args()
    try:
        spec = read_spec(args.spec.read_text(encoding="utf-8"))
        font = build(spec, (ROOT / "VERSION").read_text(encoding="utf-8").strip())
    except (SpecError, OSError, ValueError) as error:
        sys.exit(f"font: FAIL {args.spec}: {error}")
    args.out.mkdir(parents=True, exist_ok=True)
    for flavor, suffix in ((None, "ttf"), ("woff2", "woff2")):
        path = args.out / f"{FAMILY}-{STYLE}.{suffix}"
        font.flavor = flavor
        font.save(path)
        print(f"font: wrote {path} ({path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
