"""Staff permissions: the fixed list, the default roles, and the contact-visibility rule.

The database stores each role's permissions (public.staff_roles); this module is the source of the
allowed keys, and the migration's check constraint repeats the same seven.
"""

PERMISSIONS: tuple[str, ...] = (
    "requests.view_all_contacts",
    "requests.assign",
    "requests.change_status",
    "requests.price",
    "customers.delete_personal",
    "users.manage",
    "audit.view",
)

DEFAULT_ROLES: dict[str, frozenset[str]] = {
    "owner": frozenset(PERMISSIONS),
    "manager": frozenset(PERMISSIONS) - {"users.manage"},
    "staff": frozenset({"requests.change_status", "requests.price"}),
}


def _known(key: str) -> str:
    if key not in PERMISSIONS:
        raise ValueError(f"Unknown permission: {key}")
    return key


def can(permissions: frozenset[str], key: str) -> bool:
    return _known(key) in permissions


def sees_contacts(permissions: frozenset[str], staff_id: str, assigned_to: str | None) -> bool:
    """Phone and email go to people who may see every customer, or to the person assigned."""
    return can(permissions, "requests.view_all_contacts") or (assigned_to is not None and assigned_to == staff_id)


def validate_role_permissions(role_key: str, permissions: list[str]) -> frozenset[str]:
    chosen = frozenset(_known(key) for key in permissions)
    if role_key == "owner" and "users.manage" not in chosen:
        raise ValueError("The owner role must keep users.manage")
    return chosen
