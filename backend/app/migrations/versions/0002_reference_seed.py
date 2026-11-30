"""reference seed: semester types, unit rules, programs

Idempotent: each row is inserted only when its live natural key is absent.
Values come from frontend/mock-server/seed.json. No admin account (see `cli init-admin`, B1).

Revision ID: 0002
Revises: 0001
Create Date: 2026-11-30
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# (name, code, sort_order, aliases)
SEMESTER_TYPES = [
    ("1st Semester", "1", 1, "FIRST, 1ST, FIRST SEMESTER"),
    ("2nd Semester", "2", 2, "SECOND, 2ND, SECOND SEMESTER"),
    ("Summer", "S", 3, "SUMMER, MIDYEAR"),
]
# (unit_type, hours_per_unit)
UNIT_RULES = [("lecture", "1"), ("lab", "3")]
# (name, min_year, max_year)
PROGRAMS = [("SHS", 11, 12), ("College", 1, 4), ("TESDA", 1, 3)]


def upgrade() -> None:
    for name, code, sort_order, aliases in SEMESTER_TYPES:
        op.execute(
            sa.text(
                "INSERT INTO semester_types (name, code, sort_order, aliases) "
                f"SELECT '{name}', '{code}', {sort_order}, '{aliases}' "
                "WHERE NOT EXISTS (SELECT 1 FROM semester_types "
                f"WHERE lower(name) = lower('{name}') AND archived_at IS NULL)"
            )
        )
    for unit_type, hours in UNIT_RULES:
        op.execute(
            sa.text(
                "INSERT INTO unit_rules (unit_type, hours_per_unit) "
                f"SELECT '{unit_type}', {hours} "
                f"WHERE NOT EXISTS (SELECT 1 FROM unit_rules WHERE unit_type = '{unit_type}')"
            )
        )
    for name, min_year, max_year in PROGRAMS:
        op.execute(
            sa.text(
                "INSERT INTO programs (name, min_year, max_year) "
                f"SELECT '{name}', {min_year}, {max_year} "
                "WHERE NOT EXISTS (SELECT 1 FROM programs "
                f"WHERE lower(name) = lower('{name}') AND archived_at IS NULL)"
            )
        )


def downgrade() -> None:
    # Development only: removes exactly the seeded rows (fails on RESTRICT if they are in use).
    for name, _, _ in PROGRAMS:
        op.execute(sa.text(f"DELETE FROM programs WHERE name = '{name}'"))
    for unit_type, _ in UNIT_RULES:
        op.execute(sa.text(f"DELETE FROM unit_rules WHERE unit_type = '{unit_type}'"))
    for name, code, _, _ in SEMESTER_TYPES:
        op.execute(sa.text(f"DELETE FROM semester_types WHERE name = '{name}' AND code = '{code}'"))
