"""DEVELOPMENT EXAMPLE validation thresholds.

NONE of these numbers were supplied or approved by the carpentry business (PRD section 16).
They exist so the rule engine can be built and tested. Replace them here, in this one file,
and change RULES_VERSION when approved values arrive. Construction sizes (board thickness,
gaps, clearances) stay in the catalog.
"""

RULES_VERSION = "rules-example-v1"

# Interior spacing, millimetres.
MIN_ITEM_GAP_MM = 3            # between two interior components stacked in one bay (error)
MIN_RAIL_HEADROOM_MM = 40      # between a hanging rail and whatever is above it (error)
MIN_HANGING_HEIGHT_MM = 850    # free height below a hanging rail (warning)

# Panels.
MAX_SHELF_SPAN_MM = 900        # unsupported shelf width (warning)

# Doors, per mechanism (errors). A missing limit is not checked.
DOOR_LIMITS = {
    "hinged": {"max_width_mm": 600, "max_height_mm": 2750, "max_weight_kg": 20},
    "sliding": {"max_width_mm": 1200, "max_weight_kg": 45},
}
DOOR_BOARD_DENSITY_KG_M3 = 680  # to estimate door weight from its size

# Hardware.
MIN_DRAWER_RUNNER_DEPTH_MM = 250           # drawer depth needed to fit a runner (error)
MAX_SLIDING_DOOR_OBSTRUCTION_MM = 10       # door overlap in front of a drawer: warning up to this, error above
