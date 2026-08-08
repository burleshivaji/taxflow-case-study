"""Export the seeded demo database as JSON for the browser to load.

This is the last thing the backend does. Once the frontend carries the data,
the server is no longer part of the product — the brief asks for the concept
proved end to end, not for infrastructure underneath it.

Run:  python -m app.db.dump > seed.json
"""

import json
import sys
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import inspect, select

from app.db.session import SessionLocal
from app.models import (
    AIOutput,
    AICitation,
    Client,
    Document,
    DocumentPage,
    FieldSource,
    FirmSetting,
    Message,
    OnboardingStep,
    QuestionnaireItem,
    ReturnEvent,
    ReturnField,
    Task,
    TaxReturn,
    Thread,
    User,
    UserRole,
    ValueRevision,
)

# Ordered so a reader can follow the shape: people, then work, then evidence.
TABLES = [
    ("users", User),
    ("user_roles", UserRole),
    ("clients", Client),
    ("returns", TaxReturn),
    ("fields", ReturnField),
    ("documents", Document),
    ("document_pages", DocumentPage),
    ("field_sources", FieldSource),
    ("ai_outputs", AIOutput),
    ("ai_citations", AICitation),
    ("value_revisions", ValueRevision),
    ("tasks", Task),
    ("threads", Thread),
    ("messages", Message),
    ("questionnaire", QuestionnaireItem),
    ("events", ReturnEvent),
    ("onboarding", OnboardingStep),
    ("firm_settings", FirmSetting),
]

# Never leave the building, even in fake data.
SKIP_COLUMNS = {"password_hash", "hashed_password"}


def encode(value):
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, Decimal):
        return float(value)
    return value


def row_to_dict(obj) -> dict:
    mapper = inspect(obj).mapper
    return {
        c.key: encode(getattr(obj, c.key))
        for c in mapper.column_attrs
        if c.key not in SKIP_COLUMNS
    }


def vocabulary() -> dict:
    """The product's wording and permission model, carried across verbatim.

    Retyping this into JavaScript is how a status label quietly comes to mean
    two things. Exporting it keeps one source of truth even after the Python
    that defined it is gone.
    """
    from app import domain

    return {
        "capabilities": domain.CAPABILITIES,
        "capability_reasons": domain.CAPABILITY_REASONS,
        "roles": domain.ROLES,
        "role_scope": domain.ROLE_SCOPE,
        "scope_description": domain.SCOPE_DESCRIPTION,
        "stages": domain.STAGES,
        "field_states": domain.FIELD_STATES,
        "doc_statuses": domain.DOC_STATUSES,
        "task_statuses": domain.TASK_STATUSES,
        "confidence_bands": domain.CONFIDENCE_BANDS,
        "revision_kinds": getattr(domain, "REVISION_KINDS", {}),
    }


def main() -> None:
    out = {}
    with SessionLocal() as db:
        for name, model in TABLES:
            rows = db.scalars(select(model)).unique().all()
            out[name] = [row_to_dict(r) for r in rows]
            print(f"[dump] {name}: {len(out[name])}", file=sys.stderr)

    out["meta"] = vocabulary()
    print(f"[dump] meta: {len(out['meta'])} vocabularies", file=sys.stderr)

    json.dump(out, sys.stdout, separators=(",", ":"), ensure_ascii=False)


if __name__ == "__main__":
    main()
