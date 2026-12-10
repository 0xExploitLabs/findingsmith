# /// script
# dependencies = ["fonttools==4.60.1"]
# ///
"""
Cuts the report's italic faces: 0x Sans and JetBrains Mono slanted by 10
degrees. 0x Sans has no italic master, and react-pdf cannot slant text
itself, so emphasis needs a face of its own.

    uv run scripts/slant-fonts.py

Reads public/fonts/pdf-{sans-400,sans-600,sans-700,mono-400}.ttf and writes
each as ...-italic.ttf beside it.
"""

import math
from pathlib import Path

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

ANGLE = 10
FONTS = Path(__file__).resolve().parent.parent / "public" / "fonts"


def slant(name: str) -> None:
    font = TTFont(FONTS / f"{name}.ttf")
    skew = math.tan(math.radians(ANGLE))
    glyphs = font.getGlyphSet()
    glyf = font["glyf"]
    hmtx = font["hmtx"]
    # Every outline is drawn first, composites as plain outlines, from the upright parts.
    drawn = {}
    for glyph_name in font.getGlyphOrder():
        recording = DecomposingRecordingPen(glyphs)
        glyphs[glyph_name].draw(recording)
        pen = TTGlyphPen(None)
        recording.replay(TransformPen(pen, (1, 0, skew, 1, 0, 0)))
        drawn[glyph_name] = pen.glyph()
    for glyph_name, glyph in drawn.items():
        glyph.recalcBounds(glyf)
        glyf[glyph_name] = glyph
        advance, _ = hmtx[glyph_name]
        hmtx[glyph_name] = (advance, getattr(glyph, "xMin", 0))
    # Hints were written for the upright outlines.
    for tag in ("fpgm", "prep", "cvt ", "gasp"):
        if tag in font:
            del font[tag]
    font["post"].italicAngle = -ANGLE
    font["hhea"].caretSlopeRise = 1000
    font["hhea"].caretSlopeRun = round(1000 * skew)
    font["OS/2"].fsSelection = (font["OS/2"].fsSelection | 0x01) & ~0x40
    font["head"].macStyle |= 0x02
    for record in font["name"].names:
        if record.nameID in (2, 17):
            record.string = "Italic"
        elif record.nameID in (4, 6, 3):
            text = record.toUnicode()
            record.string = f"{text}Italic" if record.nameID == 6 else f"{text} Italic"
    font.save(FONTS / f"{name}-italic.ttf")


for face in ("pdf-sans-400", "pdf-sans-600", "pdf-sans-700", "pdf-mono-400"):
    slant(face)
    print(f"{face}-italic.ttf")
