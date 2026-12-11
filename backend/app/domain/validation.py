"""Deterministic manufacturing checks (PRD FR-05). No AI, no clock, no randomness: the same
design always gives the same findings in the same order.

Callers outside the API (the AI agent, request submission) use `validate(design)` for the full
list and `new_errors(before, after)` to decide whether a change may be committed.
Passing these example rules is not a manufacturing approval.
"""

from itertools import combinations
from typing import Literal

from app.catalog import example_v1 as c
from app.domain.design_factory import render
from app.domain.spec import DomainError, spec_of
from app.rules import example_v1 as r
from app.schemas.design import Component, Design, Frozen

Severity = Literal["error", "warning"]
LABELS = {"shelf": "מדף", "rail": "מוט תלייה", "drawer": "מגירה", "door": "דלת", "partition": "מחיצה",
          "panel": "לוח", "back": "גב", "plinth": "צוקל"}


class Finding(Frozen):
    rule_id: str
    severity: Severity
    component_ids: tuple[str, ...]
    message: str


def _finding(rule_id: str, severity: Severity, parts: list[str], message: str) -> Finding:
    return Finding(rule_id=rule_id, severity=severity, component_ids=tuple(sorted(parts)), message=message)


def _name(part: Component) -> str:
    where = "" if part.compartment is None or part.type == "door" else f" בתא {part.compartment + 1}"
    return f"{LABELS[part.type]}{where}"


def _top(part: Component) -> int:
    return part.position_mm.y + part.size_mm.y


def _geometry(design: Design) -> list[Finding]:
    """The received parts must be exactly what the catalog's construction would produce."""
    try:
        expected = render(spec_of(design))
    except DomainError:
        return [_finding("geometry.inconsistent", "error", [], "מבנה התאים של העיצוב אינו עקבי")]
    received = {p.id: p for p in design.components}
    wanted = {p.id: p for p in expected.components}
    wrong = {i for i in received.keys() | wanted.keys() if received.get(i) != wanted.get(i)}
    ids = [p.id for p in design.components]
    wrong |= {i for i in ids if ids.count(i) > 1}
    if design.layout != expected.layout and not wrong:
        return [_finding("geometry.inconsistent", "error", [], "מבנה התאים של העיצוב אינו עקבי")]
    return [_finding("geometry.mismatch", "error", [i], f"הרכיב {i} אינו תואם את מבנה הארון הצפוי") for i in wrong]


def _bounds(design: Design) -> list[Finding]:
    d = design.dimensions_mm
    found = []
    for p in design.components:
        low, size = p.position_mm, p.size_mm
        inside = all(
            0 <= start and 0 < length and start + length <= limit
            for start, length, limit in ((low.x, size.x, d.width), (low.y, size.y, d.height), (low.z, size.z, d.depth))
        )
        if not inside:
            found.append(_finding("bounds.outside_envelope", "error", [p.id], f"{_name(p)} חורג ממידות הארון"))
    return found


def _overlaps(a: Component, b: Component) -> bool:
    return all(
        getattr(a.position_mm, axis) < getattr(b.position_mm, axis) + getattr(b.size_mm, axis)
        and getattr(b.position_mm, axis) < getattr(a.position_mm, axis) + getattr(a.size_mm, axis)
        for axis in "xyz"
    )


def _collisions(design: Design) -> list[Finding]:
    return [
        _finding("collision.overlap", "error", [a.id, b.id], f"חפיפה בין {_name(a)} ובין {_name(b)}")
        for a, b in combinations(design.components, 2) if _overlaps(a, b)
    ]


def _required_gap(lower_type: str) -> int:
    return r.MIN_RAIL_HEADROOM_MM if lower_type == "rail" else r.MIN_ITEM_GAP_MM


def _spacing(design: Design) -> list[Finding]:
    floor = design.layout.interior_floor_mm
    ceiling = floor + design.layout.interior_height_mm
    bays: dict[int, list[Component]] = {}
    for p in design.components:
        if p.type in c.COMPONENTS and p.compartment is not None:
            bays.setdefault(p.compartment, []).append(p)

    found = []
    for parts in bays.values():
        for first, second in combinations(parts, 2):
            low, high = sorted((first, second), key=lambda p: (p.position_mm.y, p.id))
            gap = high.position_mm.y - _top(low)
            if 0 <= gap < _required_gap(low.type):  # a negative gap is an overlap, reported above
                rule = "spacing.rail_headroom" if low.type == "rail" else "spacing.min_gap"
                found.append(_finding(rule, "error", [low.id, high.id],
                                      f"המרווח בין {_name(low)} ובין {_name(high)} הוא {gap} מ\"מ, "
                                      f"נדרשים לפחות {_required_gap(low.type)} מ\"מ"))
        for rail in (p for p in parts if p.type == "rail"):
            headroom = ceiling - _top(rail)
            if 0 <= headroom < r.MIN_RAIL_HEADROOM_MM:
                found.append(_finding("spacing.rail_headroom", "error", [rail.id],
                                      f"אין מקום לתלות מעל {_name(rail)}: {headroom} מ\"מ מתחת לתקרה"))
            below = max([_top(p) for p in parts if p.position_mm.y < rail.position_mm.y], default=floor)
            free = rail.position_mm.y - below
            if 0 <= free < r.MIN_HANGING_HEIGHT_MM:
                found.append(_finding("spacing.hanging_height", "warning", [rail.id],
                                      f"גובה התלייה מתחת ל{_name(rail)} הוא {free} מ\"מ, "
                                      f"מומלץ לפחות {r.MIN_HANGING_HEIGHT_MM} מ\"מ"))
    return found


def _shelf_spans(design: Design) -> list[Finding]:
    return [
        _finding("shelf.max_span", "warning", [p.id],
                 f"{_name(p)} ברוחב {p.size_mm.x} מ\"מ עלול לשקוע, מומלץ עד {r.MAX_SHELF_SPAN_MM} מ\"מ")
        for p in design.components if p.type == "shelf" and p.size_mm.x > r.MAX_SHELF_SPAN_MM
    ]


def _doors(design: Design) -> list[Finding]:
    kind = design.wardrobe_type
    limits = r.DOOR_LIMITS[kind]
    found = []
    for door in (p for p in design.components if p.type == "door"):
        size = door.size_mm
        marker = "hinge" if kind == "hinged" else "track"
        if door.catalog_ref != f"{kind}-door" or marker not in door.params:
            found.append(_finding("door.type_mismatch", "error", [door.id], "סוג הדלת אינו מתאים לסוג הארון"))
        for rule, key, value, what in (("door.max_width", "max_width_mm", size.x, "רוחב"),
                                       ("door.max_height", "max_height_mm", size.y, "גובה")):
            if key in limits and value > limits[key]:
                found.append(_finding(rule, "error", [door.id],
                                      f"{what} הדלת {value} מ\"מ, המותר הוא עד {limits[key]} מ\"מ"))
        # mm³ times kg/m³ gives billionths of a kilogram; compared as integers.
        weight = size.x * size.y * size.z * r.DOOR_BOARD_DENSITY_KG_M3
        if weight > limits["max_weight_kg"] * 10**9:
            found.append(_finding("door.max_weight", "error", [door.id],
                                  f"משקל הדלת המשוער {weight // 10**9} ק\"ג, "
                                  f"הפרזול מוגבל ל-{limits['max_weight_kg']} ק\"ג"))
    return found


def _drawers(design: Design) -> list[Finding]:
    drawers = [p for p in design.components if p.type == "drawer"]
    found = [
        _finding("drawer.runner_depth", "error", [p.id],
                 f"עומק {_name(p)} קטן מ-{r.MIN_DRAWER_RUNNER_DEPTH_MM} מ\"מ ואין מקום למסילה")
        for p in drawers if p.size_mm.z < r.MIN_DRAWER_RUNNER_DEPTH_MM
    ]
    if design.wardrobe_type != "sliding":
        return found

    leaves = sorted((p for p in design.components if p.type == "door"), key=lambda p: (p.position_mm.x, p.id))
    # Open windows: any one leaf slid fully onto its neighbour (every leaf is assumed movable).
    windows = []
    for left, right in zip(leaves, leaves[1:]):
        windows.append((left.position_mm.x, right.position_mm.x))
        windows.append((left.position_mm.x + left.size_mm.x, right.position_mm.x + right.size_mm.x))
    for drawer in drawers:
        start, end = drawer.position_mm.x, drawer.position_mm.x + drawer.size_mm.x
        blocked = min((max(0, a - start) + max(0, end - b) for a, b in windows), default=0)
        if blocked > 0:
            severity: Severity = "error" if blocked > r.MAX_SLIDING_DOOR_OBSTRUCTION_MM else "warning"
            found.append(_finding("drawer.door_obstruction", severity, [drawer.id],
                                  f"דלת ההזזה מסתירה {blocked} מ\"מ מפתח {_name(drawer)}"))
    return found


def _accessories(design: Design) -> list[Finding]:
    found = []
    for key in sorted(set(design.accessories)):
        if key not in c.ACCESSORIES:
            found.append(_finding("accessory.unknown", "error", [], f"אביזר שאינו בקטלוג: {key[:64]}"))
        elif design.accessories.count(key) > 1:
            found.append(_finding("accessory.duplicate", "error", [], f"האביזר {key} מופיע פעמיים"))
    return found


_CHECKS = (_geometry, _bounds, _collisions, _spacing, _shelf_spans, _doors, _drawers, _accessories)


def validate(design: Design) -> list[Finding]:
    """All findings: errors first, then by rule and component ids."""
    found = [finding for check in _CHECKS for finding in check(design)]
    return sorted(found, key=lambda f: (f.severity != "error", f.rule_id, f.component_ids, f.message))


def new_errors(before: Design, after: Design) -> list[Finding]:
    """Errors the change introduces. Errors the design already had do not block fixing it."""
    existing = {(f.rule_id, f.component_ids) for f in validate(before) if f.severity == "error"}
    return [f for f in validate(after) if f.severity == "error" and (f.rule_id, f.component_ids) not in existing]


def nearest_free_height(design: Design, bay: int, component_type: str, wanted: int, step: int = 10) -> int | None:
    """Height above the interior floor closest to `wanted` where a new item breaks no spacing rule."""
    floor, interior = design.layout.interior_floor_mm, design.layout.interior_height_mm
    height = c.COMPONENTS[component_type]["height_mm"]
    highest = interior - height - (r.MIN_RAIL_HEADROOM_MM if component_type == "rail" else 0)
    others = [(p.position_mm.y - floor, p.size_mm.y, p.type)
              for p in design.components if p.type in c.COMPONENTS and p.compartment == bay]

    def free(y: int) -> bool:
        return all(
            y - (other_y + other_height) >= _required_gap(other_type)
            or other_y - (y + height) >= _required_gap(component_type)
            for other_y, other_height, other_type in others
        )

    # Also try the exact positions touching each neighbour, which a coarse step could skip.
    wanted = max(0, min(wanted, highest))
    candidates = {wanted, *range(0, highest + 1, step)}
    for other_y, other_height, other_type in others:
        candidates |= {other_y + other_height + _required_gap(other_type), other_y - height - _required_gap(component_type)}
    return next((y for y in sorted(candidates, key=lambda y: (abs(y - wanted), y))
                 if 0 <= y <= highest and free(y)), None)
