"""The font's characters, design.md section 12.1's, in its order: what the spec must hold, no more and no less. A release that
adds one adds it here."""

from string import ascii_lowercase, ascii_uppercase, digits

CHARACTERS = ascii_uppercase + ascii_lowercase + "ÄÖÜäöü" + digits + " :·-+/%°.,;!?'\"()′×…–"

# What the font maps besides, to a glyph it has: the no-break space, which is the space.
ALSO = {"\u00a0": " "}


def wrong_characters(chars):
    """What is wrong with these, in words, or None."""
    lacking, unknown = [[f'"{c}"' for c in a if c not in b] for a, b in ((CHARACTERS, chars), (chars, CHARACTERS))]
    if lacking or unknown:
        return "; ".join(f"{what} {' '.join(names)}" for what, names in (("lacks", lacking), ("has the unknown", unknown)) if names)
    return None if "".join(chars) == CHARACTERS else "has its characters in another order than design.md 12.1"
