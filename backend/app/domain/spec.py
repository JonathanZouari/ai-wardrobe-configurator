"""Reading a client's design back into the spec it was built from."""

from app.catalog import example_v1 as c
from app.domain.design_factory import Item, Spec, bay_range
from app.schemas import design as schema


class DomainError(Exception):
    """An operation that is well-formed but not allowed for this design."""


def spec_of(design: schema.Design) -> Spec:
    # The draft comes back from the client, so it is untrusted: refuse one that does not add up.
    bay_count = len(design.layout.bays)
    low, high = bay_range(design.dimensions_mm)
    editable = [p for p in design.components if p.type in c.COMPONENTS]
    if not low <= bay_count <= high or any(p.compartment is None or not 0 <= p.compartment < bay_count for p in editable):
        raise DomainError("The design is inconsistent; start a new design")
    floor = design.layout.interior_floor_mm
    return Spec(
        wardrobe_type=design.wardrobe_type,
        dimensions=design.dimensions_mm,
        materials=dict(design.material_selections),
        bays=len(design.layout.bays),
        items=tuple(Item(p.id, p.type, p.compartment, p.position_mm.y - floor) for p in editable),
        accessories=tuple(design.accessories),
        design_id=design.design_id,
        revision=design.revision,
        next_number=design.next_component_number,
    )
