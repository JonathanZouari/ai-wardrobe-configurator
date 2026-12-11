import pytest
from fastapi.testclient import TestClient

from app.catalog import example_v1 as catalog
from app.core.config import Settings
from app.domain.design_factory import build_design
from app.domain.operations import DomainError, apply_operations
from app.domain.validation import new_errors, validate
from app.main import create_app
from app.rules import example_v1 as rules
from app.schemas.design import Dimensions

DIMS = Dimensions(width=2400, height=2400, depth=600)
client = TestClient(create_app(Settings(environment="test")))


def wardrobe(wardrobe_type="hinged", template="empty", dims=DIMS):
    return build_design(wardrobe_type, dims, template=template)


def with_items(*items, wardrobe_type="hinged", dims=DIMS):
    """A wardrobe with (type, bay, height) items placed directly, without any blocking."""
    operations = [{"op": "add_component", "type": t, "bay": bay, "y_mm": y} for t, bay, y in items]
    return apply_operations(wardrobe(wardrobe_type, dims=dims), operations)


def tamper(design, component_id, position=None, size=None, **changes):
    parts = []
    for part in design.components:
        if part.id == component_id:
            if position:
                changes["position_mm"] = part.position_mm.model_copy(update=position)
            if size:
                changes["size_mm"] = part.size_mm.model_copy(update=size)
            part = part.model_copy(update=changes)
        parts.append(part)
    return design.model_copy(update={"components": parts})


def rules_hit(design, severity="error"):
    return {f.rule_id for f in validate(design) if f.severity == severity}


# ---------- valid wardrobes ----------

@pytest.mark.parametrize("wardrobe_type", ["hinged", "sliding"])
@pytest.mark.parametrize("template", list(catalog.TEMPLATES))
@pytest.mark.parametrize("height,depth", [(1800, 450), (2400, 600), (2800, 750)])
def test_every_template_is_free_of_errors_across_the_size_range(wardrobe_type, template, height, depth):
    for width in range(1200, 3601, 100):
        design = wardrobe(wardrobe_type, template, Dimensions(width=width, height=height, depth=depth))

        errors = [f for f in validate(design) if f.severity == "error"]

        assert errors == [], (width, errors[:3])


def test_a_default_hinged_wardrobe_has_no_findings_at_all():
    assert validate(wardrobe("hinged", "mixed")) == []


def test_the_same_design_always_gives_the_same_findings_in_the_same_order():
    design = with_items(("shelf", 0, 500), ("shelf", 0, 500), ("rail", 1, 300), ("shelf", 1, 330))
    shuffled = design.model_copy(update={"components": list(reversed(design.components))})

    assert validate(design) == validate(design) == validate(shuffled)


# ---------- broken wardrobes ----------

def test_overlapping_components_are_named_in_the_finding():
    design = with_items(("shelf", 0, 500), ("drawer", 0, 400))

    [finding] = [f for f in validate(design) if f.rule_id == "collision.overlap"]

    assert finding.severity == "error"
    assert finding.component_ids == ("drawer-2", "shelf-1")
    assert "חפיפה" in finding.message


def test_a_part_outside_the_wardrobe_is_out_of_bounds():
    design = tamper(with_items(("shelf", 0, 500)), "shelf-1", position={"y": 5000})

    assert {"bounds.outside_envelope", "geometry.mismatch"} <= rules_hit(design)


def test_geometry_that_differs_from_the_construction_is_reported():
    design = tamper(wardrobe(), "door-0", size={"x": 100})

    [finding] = validate(design)

    assert (finding.rule_id, finding.component_ids) == ("geometry.mismatch", ("door-0",))


@pytest.mark.parametrize("lower,upper_y,rule", [
    ("shelf", 500 + catalog.BOARD_THICKNESS_MM + rules.MIN_ITEM_GAP_MM - 1, "spacing.min_gap"),
    ("rail", 500 + catalog.RAIL_DIAMETER_MM + rules.MIN_RAIL_HEADROOM_MM - 1, "spacing.rail_headroom"),
])
def test_items_closer_than_the_minimum_gap_are_errors(lower, upper_y, rule):
    assert rules_hit(with_items((lower, 0, 500), ("shelf", 0, upper_y))) == {rule}
    assert rules_hit(with_items((lower, 0, 500), ("shelf", 0, upper_y + 1))) == set()


def test_a_rail_against_the_ceiling_leaves_no_room_for_hangers():
    assert rules_hit(with_items(("rail", 0, 99999))) == {"spacing.rail_headroom"}


def test_short_hanging_height_and_a_wide_shelf_are_only_warnings():
    narrow_bays = with_items(("rail", 0, rules.MIN_HANGING_HEIGHT_MM - 1))
    wide = with_items(("shelf", 0, 500), dims=Dimensions(width=2000, height=2400, depth=600))

    assert rules_hit(narrow_bays, "warning") == {"spacing.hanging_height"} and rules_hit(narrow_bays) == set()
    assert rules_hit(wide, "warning") == {"shelf.max_span"} and rules_hit(wide) == set()


@pytest.mark.parametrize("size,rule", [
    ({"x": 700}, "door.max_width"),
    ({"y": 2760}, "door.max_height"),
    ({"x": 590, "y": 2700}, "door.max_weight"),
])
def test_oversized_doors_exceed_their_hardware(size, rule):
    assert rule in rules_hit(tamper(wardrobe(), "door-0", size=size))


def test_a_door_of_the_wrong_mechanism_does_not_fit_the_wardrobe():
    design = tamper(wardrobe("sliding"), "door-0", catalog_ref="hinged-door", params={"hinge": "left"})

    assert "door.type_mismatch" in rules_hit(design)


def test_a_drawer_too_shallow_for_a_runner_is_an_error():
    design = tamper(with_items(("drawer", 0, 0)), "drawer-1", size={"z": rules.MIN_DRAWER_RUNNER_DEPTH_MM - 1})

    assert "drawer.runner_depth" in rules_hit(design)


def test_sliding_door_overlap_in_front_of_a_drawer_warns_then_blocks():
    design = with_items(("drawer", 0, 0), wardrobe_type="sliding")
    drawer = next(p for p in design.components if p.id == "drawer-1")

    assert rules_hit(design, "warning") == {"drawer.door_obstruction"}
    wider = tamper(design, "drawer-1", size={"x": drawer.size_mm.x + 15})
    assert "drawer.door_obstruction" in rules_hit(wider)


@pytest.mark.parametrize("accessories,rule", [
    (["jacuzzi"], "accessory.unknown"),
    (["soft_close", "soft_close"], "accessory.duplicate"),
])
def test_incompatible_accessories_are_errors(accessories, rule):
    assert rules_hit(wardrobe().model_copy(update={"accessories": accessories})) == {rule}


# ---------- blocking changes ----------

def test_only_errors_that_a_change_introduces_block_it():
    broken = with_items(("shelf", 0, 500), ("shelf", 0, 500), ("shelf", 1, 500))
    fixed = apply_operations(broken, [{"op": "remove_component", "id": "shelf-2"}])
    worse = apply_operations(broken, [{"op": "add_component", "type": "shelf", "bay": 1, "y_mm": 505}])

    assert new_errors(broken, broken) == []
    assert new_errors(broken, fixed) == []
    assert [f.component_ids for f in new_errors(broken, worse)] == [("shelf-3", "shelf-4")]


def test_top_items_follow_the_ceiling_when_the_height_changes():
    design = wardrobe("hinged", "mixed")

    low = apply_operations(design, [{"op": "set_dimensions", "dimensions_mm": {"width": 2400, "height": 1800, "depth": 600}}])

    assert new_errors(design, low) == []
    drawers = [p.position_mm.y for p in low.components if p.type == "drawer"]
    assert drawers == [p.position_mm.y for p in design.components if p.type == "drawer"]


def test_nearest_free_placement_avoids_what_is_already_there():
    add = {"op": "add_component", "type": "shelf", "bay": 0, "y_mm": 1000, "nearest_free": True}

    design = apply_operations(wardrobe(), [add, add, add])

    heights = sorted(p.position_mm.y - design.layout.interior_floor_mm for p in design.components if p.type == "shelf")
    assert heights == [979, 1000, 1021]
    assert validate(design) == []


def test_nearest_free_placement_reports_a_full_bay():
    drawer = {"op": "add_component", "type": "drawer", "bay": 0, "y_mm": 0, "nearest_free": True}

    with pytest.raises(DomainError, match="no free space"):
        apply_operations(wardrobe(), [drawer] * 20)


# ---------- API ----------

def post_design(design, *operations):
    return client.post("/api/designs/operations",
                       json={"design": design.model_dump(mode="json"), "operations": list(operations)})


def test_validate_endpoint_returns_findings_and_the_rules_version():
    design = with_items(("shelf", 0, 500), ("shelf", 0, 500))

    data = client.post("/api/designs/validate", json={"design": design.model_dump(mode="json")}).json()["data"]

    assert data["rules_version"] == rules.RULES_VERSION
    assert data["example_rules"] is True and data["valid"] is False
    assert data["findings"][0]["rule_id"] == "collision.overlap"
    assert data["findings"][0]["component_ids"] == ["shelf-1", "shelf-2"]


def test_validate_endpoint_limits_the_number_of_findings():
    design = wardrobe()
    shelf = with_items(("shelf", 0, 500)).components
    shelf = next(p for p in shelf if p.id == "shelf-1")
    copies = [shelf.model_copy(update={"id": f"shelf-{i}"}) for i in range(40)]
    design = design.model_copy(update={"components": [*design.components, *copies]})

    data = client.post("/api/designs/validate", json={"design": design.model_dump(mode="json")}).json()["data"]

    assert len(data["findings"]) == 200


def test_operations_endpoint_blocks_a_change_that_breaks_a_rule():
    design = with_items(("shelf", 0, 500))

    response = post_design(design, {"op": "add_component", "type": "shelf", "bay": 0, "y_mm": 505})

    body = response.json()
    assert response.status_code == 422 and body["success"] is False
    assert body["data"]["findings"][0]["component_ids"] == ["shelf-1", "shelf-2"]


def test_operations_endpoint_allows_fixing_a_design_that_is_already_broken():
    design = with_items(("shelf", 0, 500), ("shelf", 0, 500))

    response = post_design(design, {"op": "move_component", "id": "shelf-2", "y_mm": 900})

    assert response.status_code == 200
