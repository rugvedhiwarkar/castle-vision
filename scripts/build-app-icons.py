"""
Builds the logo (public/favicon.svg) and the installed app's icons (public/icons/) from one
drawing, the flat ivory rook described by LEVELS, so the browser tab, the top bar, the videos,
the posts and the installed app always match.

    python -P scripts/build-app-icons.py

"any" icons keep the rounded square. The maskable and Apple icons fill the whole square and keep
the rook inside the central circle that launchers never crop. Needs Pillow.
"""

from pathlib import Path

from PIL import Image, ImageDraw

PUBLIC = Path(__file__).resolve().parent.parent / "public"

# Raise it whenever the drawing changes, and rename the icons in the manifest, index.html and
# vite.precache.ts to match: Chrome keeps an installed app's old icon until the address changes.
VERSION = 2

GREEN = "#232f28"
# The left, middle and right faces of the tower under one light, for each direction a band faces.
UPRIGHT = ("#ffefd6", "#e5cfa8", "#a38e73")
UNDERSIDE = ("#c6ae8c", "#a49076", "#7e6d5b")
PLINTH = ("#f2dbbb", "#c6ae8c", "#85705d")

# The rook, top to bottom, in its own units around a vertical axis at x = 0. Each level is
# (y, half the full width, half the middle face's width, the tones of the band below it).
LEVELS = [
    (85, 211, 92, UPRIGHT),  # crown, under the battlements
    (228, 211, 92, UNDERSIDE),
    (267, 169, 75, UPRIGHT),  # collar
    (305, 169, 75, UNDERSIDE),
    (327, 141, 61, UPRIGHT),  # tower
    (698, 178, 76, UPRIGHT),
    (723, 216, 91, PLINTH),
    (763, 216, 91, UPRIGHT),
    (858, 296, 125, PLINTH),  # foot
    (974, 296, 125, None),
]
HEIGHT = LEVELS[-1][0]
# The battlements stand on the crown: (left, right, tone).
BATTLEMENTS = [(-211, -143, UPRIGHT[0]), (-64, 64, UPRIGHT[1]), (143, 211, UPRIGHT[2])]

# Fractions of the icon's side: the corner radius and the rook's height.
CORNER = 112 / 512
MARK = 0.8
# A launcher keeps a circle of 80% of the icon; at this height the foot's corners stay inside it.
SAFE_MARK = 0.66
SUPERSAMPLE = 8

Point = tuple[float, float]


def shapes() -> list[tuple[str, list[Point]]]:
    """Every coloured area of the rook, back to front."""
    crown = LEVELS[0][0]
    # A backing in the middle tone, so no background shows through the hairlines between areas;
    # drawn slightly narrower than the rook, so it never lightens the rook's own edge.
    outline = [(half - 5, y) for y, half, _, _ in LEVELS]
    result = [(UPRIGHT[1], outline + [(-x, y) for x, y in reversed(outline)])]
    for left, right, tone in BATTLEMENTS:
        # Reaching a little into the crown, for the same reason.
        result.append((tone, [(left, 0), (right, 0), (right, crown + 2), (left, crown + 2)]))
    for (top, outer, inner, tones), (bottom, next_outer, next_inner, _) in zip(LEVELS, LEVELS[1:]):
        if tones is None:
            continue
        left, middle, right = tones
        result += [
            (left, [(-outer, top), (-inner, top), (-next_inner, bottom), (-next_outer, bottom)]),
            (middle, [(-inner, top), (inner, top), (next_inner, bottom), (-next_inner, bottom)]),
            (right, [(inner, top), (outer, top), (next_outer, bottom), (next_inner, bottom)]),
        ]
    return result


def placed(points: list[Point], side: float, mark: float) -> list[Point]:
    """The rook's units turned into those of a square of `side`, with the rook centred in it."""
    scale = side * mark / HEIGHT
    top = side * (1 - mark) / 2
    return [(side / 2 + x * scale, top + y * scale) for x, y in points]


def write_logo() -> None:
    paths = "\n".join(
        f'  <path fill="{tone}" d="M{"L".join(f"{x:.2f} {y:.2f}" for x, y in placed(points, 512, MARK))}Z"/>'
        for tone, points in shapes()
    )
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">\n'
        "  <title>Castle Vision</title>\n"
        f'  <rect width="512" height="512" rx="112" fill="{GREEN}"/>\n{paths}\n</svg>\n'
    )
    (PUBLIC / "favicon.svg").write_text(svg, encoding="utf-8", newline="\n")


def write_icon(name: str, size: int, *, full_bleed: bool) -> None:
    # Drawn larger and scaled down, since Pillow does not smooth a shape's edges itself.
    large = size * SUPERSAMPLE
    icon = Image.new("RGB", (large, large), GREEN)
    draw = ImageDraw.Draw(icon)
    for tone, points in shapes():
        draw.polygon(placed(points, large, SAFE_MARK if full_bleed else MARK), fill=tone)
    icon = icon.resize((size, size), Image.Resampling.LANCZOS)
    # iOS shows transparency as black, so the icons that fill the square carry none.
    if not full_bleed:
        mask = Image.new("L", (large, large), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, large - 1, large - 1), large * CORNER, fill=255)
        icon.putalpha(mask.resize((size, size), Image.Resampling.LANCZOS))
    icon.save(PUBLIC / "icons" / f"{name}.v{VERSION}.png", optimize=True)


def main() -> None:
    write_logo()
    write_icon("icon-192", 192, full_bleed=False)
    write_icon("icon-512", 512, full_bleed=False)
    write_icon("icon-maskable-512", 512, full_bleed=True)
    write_icon("apple-touch-icon", 180, full_bleed=True)


if __name__ == "__main__":
    main()
