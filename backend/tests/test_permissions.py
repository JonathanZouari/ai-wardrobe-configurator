import pytest

from app.domain.permissions import DEFAULT_ROLES, PERMISSIONS, can, sees_contacts, validate_role_permissions

STAFF = DEFAULT_ROLES["staff"]
MANAGER = DEFAULT_ROLES["manager"]


def test_permission_keys_are_exactly_the_seven():
    assert PERMISSIONS == ("requests.view_all_contacts", "requests.assign", "requests.change_status",
                           "requests.price", "customers.delete_personal", "users.manage", "audit.view")
    assert DEFAULT_ROLES["owner"] == frozenset(PERMISSIONS)
    assert MANAGER == frozenset(PERMISSIONS) - {"users.manage"}
    assert STAFF == {"requests.change_status", "requests.price"}


def test_staff_sees_contacts_only_when_assigned():
    assert sees_contacts(STAFF, "s1", "s1")
    assert not sees_contacts(STAFF, "s1", "s2")
    assert not sees_contacts(STAFF, "s1", None)


def test_manager_sees_all_contacts():
    assert sees_contacts(MANAGER, "m1", None)
    assert sees_contacts(MANAGER, "m1", "s2")


def test_owner_cannot_lose_users_manage():
    with pytest.raises(ValueError):
        validate_role_permissions("owner", ["audit.view"])
    assert validate_role_permissions("manager", ["audit.view"]) == {"audit.view"}


def test_unknown_permission_rejected():
    with pytest.raises(ValueError):
        can(STAFF, "requests.fly")
    with pytest.raises(ValueError):
        validate_role_permissions("staff", ["requests.fly"])
