"""Create a staff account: a Supabase Auth user plus an active public.staff_profiles row.

Self sign-up is disabled (supabase/config.toml), so this is how staff get in. Run from backend/:

    SUPABASE_SECRET_KEY=sb_secret_... python -m app.staff_admin --email a@b.c --name "Dana Levi"

The secret key is read from the environment only and never stored; get it with
`supabase projects api-keys --project-ref <ref>`. SUPABASE_URL and DATABASE_URL come from backend/.env.
A temporary password is generated and printed once; the person should change it after first sign-in.
"""

import argparse
import os
import secrets
import string
import sys

import httpx
import psycopg

from app.core.config import get_settings

# Matches supabase/config.toml: minimum_password_length = 12, lower_upper_letters_digits.
PASSWORD_LENGTH = 20
ALPHABET = string.ascii_letters + string.digits


def temporary_password(length: int = PASSWORD_LENGTH) -> str:
    while True:
        password = "".join(secrets.choice(ALPHABET) for _ in range(length))
        if (any(c.islower() for c in password) and any(c.isupper() for c in password)
                and any(c.isdigit() for c in password)):
            return password


def create_auth_user(http: httpx.Client, supabase_url: str, secret_key: str, email: str, password: str) -> str:
    """Creates a confirmed user (no confirmation email) and returns its id."""
    response = http.post(
        f"{supabase_url.rstrip('/')}/auth/v1/admin/users",
        headers={"apikey": secret_key, "Authorization": f"Bearer {secret_key}"},
        json={"email": email, "password": password, "email_confirm": True},
        timeout=15,
    )
    if response.status_code not in (200, 201):
        message = response.json().get("msg") or response.json().get("message") or response.text
        raise SystemExit(f"Supabase Auth refused the user ({response.status_code}): {message}")
    return response.json()["id"]


def add_staff_profile(conn: psycopg.Connection, user_id: str, display_name: str) -> None:
    conn.execute(
        """insert into public.staff_profiles (id, display_name) values (%s, %s)
           on conflict (id) do update set display_name = excluded.display_name, is_active = true""",
        (user_id, display_name),
    )


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", required=True, help="display name shown in the staff dashboard")
    args = parser.parse_args(argv)

    settings = get_settings()
    secret_key = os.environ.get("SUPABASE_SECRET_KEY")
    if not (settings.supabase_url and settings.database_url and secret_key):
        raise SystemExit("Needs SUPABASE_URL and DATABASE_URL (backend/.env) and SUPABASE_SECRET_KEY (environment)")

    password = temporary_password()
    with httpx.Client() as http:
        user_id = create_auth_user(http, settings.supabase_url, secret_key, args.email.strip(), password)
    with psycopg.connect(settings.database_url, connect_timeout=10) as conn:  # commits on exit
        add_staff_profile(conn, user_id, args.name.strip())

    print(f"Staff account ready: {args.email}")
    print(f"Temporary password (shown once): {password}")


if __name__ == "__main__":
    sys.exit(main())
