"""Which side the coach says: the dancer's own left and right.

The server mirrors every camera frame before pose estimation, so the picture the
pose model sees is a mirror image of the dancer. The model names a limb by how it
looks in the picture, so its "left" is the dancer's physical right. Landmark
indices, reference data and scoring all stay in the model's naming; only the words
spoken or shown to the dancer are swapped here, once, when joint specs are loaded.
"""

from __future__ import annotations

import re

_SIDE = re.compile(r"(?<![a-z])(left|right)(?![a-z])", re.IGNORECASE)
_OTHER = {"left": "right", "right": "left"}


def spoken_side(name: str) -> str:
    """Swap left and right in a joint name so it matches the dancer's own body."""
    def swap(m: re.Match) -> str:
        word = _OTHER[m.group(1).lower()]
        return word.capitalize() if m.group(1)[0].isupper() else word
    return _SIDE.sub(swap, name)
