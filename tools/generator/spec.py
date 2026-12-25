"""Reads the font's spec, font/sauuna.json, in the format font/README.md describes, and refuses anything else."""

import json
import math
import re

FORMAT = 1


class SpecError(ValueError):
    """The file is not a spec this generator knows."""


def _fail(what):
    raise SpecError(what)


def _keys(value, names, where):
    """An object with exactly these keys: one more would be something this reader does not draw."""
    if not isinstance(value, dict):
        _fail(f"{where} is not an object")
    for name in names:
        if name not in value:
            _fail(f'{where} lacks "{name}"')
    for name in value:
        if name not in names:
            _fail(f'{where} has "{name}", which the format does not know')


def _number(value, where):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        _fail(f"{where} is not a number")


def _points(value, least, size, where):
    if not isinstance(value, list) or len(value) < least:
        _fail(f"{where} is not a list of at least {least}")
    for point in value:
        if not isinstance(point, list) or len(point) != size:
            _fail(f"{where} holds something else than {size} numbers")
        for number in point:
            _number(number, where)


def _once(pairs):
    """An object's keys, each there once (JSON itself lets the last one win)."""
    if len({key for key, _ in pairs}) != len(pairs):
        _fail("an object holds a key twice")
    return dict(pairs)


def read_spec(text):
    """The spec from its text, checked; the numbers stay as in the file, in cap heights."""
    try:
        spec = json.loads(text, object_pairs_hook=_once)
    except json.JSONDecodeError as error:
        _fail(f"the spec is not JSON: {error}")
    if isinstance(spec, dict) and spec.get("format", FORMAT) != FORMAT:
        _fail(f"the spec's format is {spec['format']}, not {FORMAT}")
    _keys(spec, ["format", "licence", "pen", "metrics", "glyphs", "parameters"], "the spec")

    pen = spec["pen"]
    _keys(pen, ["weight", "cap", "join"], "the pen")
    _number(pen["weight"], "the pen's weight")
    if pen["weight"] <= 0:
        _fail("the pen's weight is not above 0")
    if pen["cap"] != "round" or pen["join"] != "round":
        _fail(f"the pen's cap and join are {pen['cap']} and {pen['join']}, not round")

    metrics = spec["metrics"]
    _keys(metrics, ["capHeight", "xHeight", "ascender", "descender"], "the metrics")
    for name, value in metrics.items():
        _number(value, f"the metrics' {name}")
    if metrics["capHeight"] != 1:
        _fail("the cap height is not 1")
    if not metrics["descender"] < 0 < metrics["xHeight"] <= 1 <= metrics["ascender"]:
        _fail("the metrics are out of order: "
              + ", ".join(f"{name} {metrics[name]}" for name in ("descender", "xHeight", "capHeight", "ascender")))

    if not isinstance(spec["glyphs"], list) or not spec["glyphs"]:
        _fail("the glyphs are not a list, or an empty one")
    seen = set()
    for glyph in spec["glyphs"]:
        name = f"the glyph \"{glyph.get('char') if isinstance(glyph, dict) else glyph}\""
        _keys(glyph, ["char", "code", "advance", "open", "closed", "dots"], name)
        char, code = glyph["char"], glyph["code"]
        if (not isinstance(char, str) or len(char) != 1 or not isinstance(code, str)
                or not re.fullmatch(r"U\+[0-9A-F]{4,6}", code) or int(code[2:], 16) != ord(char)):
            _fail(f"{name} has the code {code}")
        if code in seen:
            _fail(f"{name} is there twice")
        seen.add(code)
        _number(glyph["advance"], f"{name}'s advance")
        if glyph["advance"] <= 0:
            _fail(f"{name}'s advance is not above 0")
        for kind, least in (("open", 2), ("closed", 3)):
            if not isinstance(glyph[kind], list):
                _fail(f'{name}\'s "{kind}" is not a list')
            for line in glyph[kind]:
                _points(line, least, 2, f'{name}, a stroke of "{kind}"')
                after = line[1:] + (line[:1] if kind == "closed" else [])
                if any(a == b for a, b in zip(line, after)):
                    _fail(f'{name} repeats a point in "{kind}"')
        _points(glyph["dots"], 0, 3, f"{name}'s dots")
        if any(dot[2] <= 0 for dot in glyph["dots"]):
            _fail(f"{name} has a dot without a radius")
    return spec
