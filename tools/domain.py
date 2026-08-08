"""Shared vocabulary: roles, capabilities, stages, value states.

`docs/PERMISSIONS.md` is the prose version of this file. If they disagree, one of
them is a bug.

Two rules shape everything here:
  1. Clients propose, the firm decides. A client can dispute a number and attach
     proof; only firm staff change an official value.
  2. Nothing is deleted. Documents are superseded, values are corrected, and the
     previous version stays visible.
"""

# --------------------------------------------------------------------------
# Roles
# --------------------------------------------------------------------------
ROLE_INDIVIDUAL = "individual"
ROLE_BUSINESS_OWNER = "business_owner"
ROLE_PREPARER = "preparer"
ROLE_REVIEWER = "reviewer"
ROLE_ADMIN = "admin"
ROLE_SEASONAL = "seasonal"

CLIENT_ROLES = {ROLE_INDIVIDUAL, ROLE_BUSINESS_OWNER}
FIRM_ROLES = {ROLE_PREPARER, ROLE_REVIEWER, ROLE_ADMIN, ROLE_SEASONAL}

# --------------------------------------------------------------------------
# Capabilities
#
# Each one maps to something a user can actually press. A capability with no
# endpoint behind it is decoration, so the list stays short on purpose.
# --------------------------------------------------------------------------
CAPABILITIES: dict[str, str] = {
    # documents
    "upload_documents": "Upload a document",
    "open_document": "Open a document and read its contents",
    "download_documents": "Download the original file",
    "replace_document": "Replace a document with a newer copy",
    "archive_document": "Archive a document",
    # conversations
    "read_internal_notes": "Read internal firm notes",
    "write_internal_notes": "Write internal firm notes",
    "message_client": "Send a message to a client",
    # AI + values, client side
    "answer_questionnaire": "Answer the taxpayer's questionnaire",
    "confirm_value": "Confirm a value looks correct",
    "dispute_value": "Report that a value is wrong",
    "propose_correction": "Suggest a corrected value",
    # AI + values, firm side
    "view_ai_internals": "See confidence scores and model reasoning",
    "edit_working_value": "Change a working value",
    "verify_value": "Mark a value verified",
    "decide_ai_output": "Accept, reject or flag an AI suggestion",
    "resolve_proposal": "Accept or reject a proposed correction",
    "request_clarification": "Ask the client a tracked question",
    # sign-off
    "sign_off_return": "Sign a return off for filing",
    "lock_value": "Lock a value after approval",
    "reopen_value": "Reopen a locked value",
    "approve_return": "Approve your own return for filing",
    "export_return": "Export a completed return",
    # firm administration
    "create_client_account": "Open a new client account",
    "manage_client_account": "Edit client contact and business details",
    "manage_users": "Invite, deactivate and re-role users",
    "reset_account_access": "Reset someone's sign-in access",
    "reassign_staff": "Assign or reassign a preparer, reviewer or task",
    "send_reminder": "Send a client a document reminder",
    "view_sensitive_identifiers": "See the last four digits of an SSN or EIN",
    "manage_firm_settings": "Change firm-wide settings",
    "switch_entity": "Switch between the entities you own",
}

ROLES: dict[str, dict] = {
    ROLE_INDIVIDUAL: {
        "key": ROLE_INDIVIDUAL,
        "label": "Individual taxpayer",
        "side": "client",
        "home": "/home",
        "summary": "Files a personal return. Sees only their own return, in plain language.",
        "can": [
            "answer_questionnaire",
            "upload_documents",
            "open_document",
            "download_documents",
            "replace_document",
            "confirm_value",
            "dispute_value",
            "propose_correction",
            "approve_return",
            "export_return",
        ],
    },
    ROLE_BUSINESS_OWNER: {
        "key": ROLE_BUSINESS_OWNER,
        "label": "Business owner",
        "side": "client",
        "home": "/home",
        "summary": "Files for one or more entities, often alongside a personal return.",
        "can": [
            "answer_questionnaire",
            "upload_documents",
            "open_document",
            "download_documents",
            "replace_document",
            "confirm_value",
            "dispute_value",
            "propose_correction",
            "approve_return",
            "export_return",
            "switch_entity",
        ],
    },
    ROLE_SEASONAL: {
        "key": ROLE_SEASONAL,
        "label": "Seasonal staff",
        "side": "firm",
        "home": "/dashboard",
        "summary": "Temporary help. Data entry on assigned returns, and nothing else.",
        # Deliberately narrow: can key data and raise concerns, but cannot
        # download client files, verify anything, or contact clients.
        "can": [
            "upload_documents",
            "open_document",
            "view_ai_internals",
            "edit_working_value",
            "propose_correction",
            "read_internal_notes",
            "write_internal_notes",
        ],
    },
    ROLE_PREPARER: {
        "key": ROLE_PREPARER,
        "label": "Tax preparer",
        "side": "firm",
        "home": "/dashboard",
        "summary": "Owns a book of returns end to end, up to review.",
        # No `answer_questionnaire`. The questionnaire is the taxpayer's own
        # statement about their circumstances — a preparer filling it in creates
        # a record saying the client told them something they may never have
        # said. If the answer came over the phone, it belongs in a message.
        "can": [
            "upload_documents",
            "open_document",
            "download_documents",
            "replace_document",
            "view_ai_internals",
            "edit_working_value",
            "verify_value",
            "decide_ai_output",
            "resolve_proposal",
            "request_clarification",
            "read_internal_notes",
            "write_internal_notes",
            "message_client",
            "export_return",
        ],
    },
    ROLE_REVIEWER: {
        "key": ROLE_REVIEWER,
        "label": "Reviewer",
        "side": "firm",
        "home": "/dashboard",
        "summary": "Second pair of eyes. The only role that signs a return off.",
        "can": [
            "upload_documents",
            "open_document",
            "download_documents",
            "replace_document",
            "view_ai_internals",
            "edit_working_value",
            "verify_value",
            "decide_ai_output",
            "resolve_proposal",
            "request_clarification",
            "read_internal_notes",
            "write_internal_notes",
            "message_client",
            "export_return",
            "sign_off_return",
            "lock_value",
            "reopen_value",
        ],
    },
    ROLE_ADMIN: {
        "key": ROLE_ADMIN,
        "label": "Firm administrator",
        "side": "firm",
        "home": "/dashboard",
        "summary": "Runs the firm: people, assignments and workload. Not tax numbers.",
        # Running the firm is not the same as being licensed to approve tax work.
        # An admin who is also a CPA holds the reviewer role as well.
        # No `open_document` and no `download_documents`. Running the firm does
        # not come with a reason to read a client's W-2. She can see that a
        # document exists, who sent it and whether it's been processed — which
        # is all an operational view needs.
        "can": [
            "archive_document",
            "read_internal_notes",
            "write_internal_notes",
            "export_return",
            "create_client_account",
            "manage_client_account",
            "manage_users",
            "reset_account_access",
            "reassign_staff",
            "send_reminder",
            "view_sensitive_identifiers",
            "manage_firm_settings",
        ],
    },
}

# Plain-English refusals. The API returns these verbatim so the UI never has to
# invent its own wording — and never shows a bare 403.
CAPABILITY_REASONS = {
    "upload_documents": "Your role can’t add documents to this return.",
    "open_document": "Your role manages the account, not the contents of client documents.",
    "download_documents": "Seasonal staff work inside the app and can’t download client files.",
    "replace_document": "Only the client or assigned firm staff can replace a document.",
    "archive_document": "Only a firm administrator can archive a document.",
    "read_internal_notes": "Internal notes are visible to firm staff only.",
    "write_internal_notes": "Internal notes are written by firm staff only.",
    "message_client": "Seasonal staff raise questions internally; your preparer contacts the client.",
    "answer_questionnaire": "Only the taxpayer can answer these — they’re about their own circumstances.",
    "confirm_value": "Only the taxpayer can confirm their own information.",
    "dispute_value": "Only the taxpayer can report an error on their return.",
    "propose_correction": "Your role can’t propose a correction here.",
    "view_ai_internals": "Confidence scores and model reasoning are shown to tax staff.",
    "edit_working_value": "Only assigned firm staff can change return values.",
    "verify_value": "Verifying a value requires a preparer or reviewer.",
    "decide_ai_output": "Deciding on AI suggestions requires a preparer or reviewer.",
    "resolve_proposal": "Only a preparer or reviewer can act on a proposed correction.",
    "request_clarification": "Only staff who can contact clients may request clarification.",
    "sign_off_return": "Only a reviewer can sign a return off for filing.",
    "lock_value": "Only a reviewer can lock a value.",
    "reopen_value": "Only a reviewer can reopen a locked value.",
    "approve_return": "Only the taxpayer can approve their own return.",
    "export_return": "Your role can’t export this return.",
    "create_client_account": "Only a firm administrator can open a new account.",
    "manage_client_account": "Only a firm administrator can change account details.",
    "manage_users": "User management is restricted to firm administrators.",
    "reset_account_access": "Only a firm administrator can reset sign-in access.",
    "reassign_staff": "Only a firm administrator can reassign work.",
    "send_reminder": "Only a firm administrator can send account reminders.",
    "view_sensitive_identifiers": "Taxpayer identifiers are restricted.",
    "manage_firm_settings": "Firm settings are managed by an administrator.",
    "switch_entity": "You don’t have more than one entity on file.",
}


def role_can(role: str, capability: str) -> bool:
    return capability in ROLES.get(role, {}).get("can", [])


def role_cannot(role: str) -> list[str]:
    """Everything this role is *not* granted — used by the permissions screen."""
    granted = set(ROLES.get(role, {}).get("can", []))
    return sorted(c for c in CAPABILITIES if c not in granted)


# --------------------------------------------------------------------------
# Return visibility
#
# Named here rather than buried in a query so "who sees what" is answerable
# without reading SQL.
# --------------------------------------------------------------------------
SCOPE_OWN = "own"            # clients: returns for entities they are contact for
SCOPE_ASSIGNED = "assigned"  # preparer, seasonal: only what is assigned to them
SCOPE_FIRM = "firm"          # reviewer, admin: the firm's whole caseload

ROLE_SCOPE = {
    ROLE_INDIVIDUAL: SCOPE_OWN,
    ROLE_BUSINESS_OWNER: SCOPE_OWN,
    ROLE_SEASONAL: SCOPE_ASSIGNED,
    ROLE_PREPARER: SCOPE_ASSIGNED,
    ROLE_REVIEWER: SCOPE_FIRM,
    ROLE_ADMIN: SCOPE_FIRM,
}

SCOPE_DESCRIPTION = {
    SCOPE_OWN: "Your own returns",
    SCOPE_ASSIGNED: "Returns assigned to you",
    SCOPE_FIRM: "Every return in the firm",
}

# Reviewers and administrators share the same *visibility* and differ entirely in
# *authority*. A reviewer is responsible for quality across the firm, so hiding
# returns from them would stop them helping a preparer who is stuck — and it is
# authority, not visibility, that separation of duties is actually about. The
# administrator sees the same list but holds none of the tax capabilities, and
# the serializers strip confidence and model reasoning from their responses.

# --------------------------------------------------------------------------
# Return stages
# --------------------------------------------------------------------------
STAGE_INTAKE = "intake"
STAGE_DOCS = "documents"
STAGE_PREP = "preparation"
STAGE_OPEN_ITEMS = "open_items"
STAGE_REVIEW = "review"
STAGE_APPROVAL = "client_approval"
STAGE_FILING = "filing"
STAGE_FILED = "filed"

STAGES: list[dict] = [
    {
        "key": STAGE_INTAKE,
        "order": 1,
        "staff_label": "Intake",
        "client_label": "Getting started",
        "meaning": "The engagement exists and the document checklist has been issued.",
        "client_meaning": "We've set up your return and sent you a checklist of what to gather.",
        "owner_side": "client",
        "next_action": "Upload your first documents",
    },
    {
        "key": STAGE_DOCS,
        "order": 2,
        "staff_label": "Document collection",
        "client_label": "Collecting your documents",
        "meaning": "We are still waiting on one or more source documents before work can start.",
        "client_meaning": "We're waiting on a few more documents before we can start.",
        "owner_side": "client",
        "next_action": "Upload the remaining documents on your checklist",
    },
    {
        "key": STAGE_PREP,
        "order": 3,
        "staff_label": "In preparation",
        "client_label": "We're preparing your return",
        "meaning": "A preparer is actively entering and reconciling figures. Nothing is needed from the client.",
        "client_meaning": "Your preparer is working through your figures. Nothing needed from you.",
        "owner_side": "firm",
        "next_action": "Preparer completes the return",
    },
    {
        "key": STAGE_OPEN_ITEMS,
        "order": 4,
        "staff_label": "Open items with client",
        "client_label": "We need a few answers from you",
        "meaning": "Preparation is paused on specific, listed questions or documents from the client.",
        "client_meaning": "We've got a few questions for you. Answering them lets us carry on.",
        "owner_side": "client",
        "next_action": "Answer the open questions",
    },
    {
        "key": STAGE_REVIEW,
        "order": 5,
        "staff_label": "In review",
        "client_label": "Quality review",
        "meaning": "The return is complete and a reviewer is checking it. Not yet approved.",
        "client_meaning": "Your return is complete and a second person is checking it over.",
        "owner_side": "firm",
        "next_action": "Reviewer signs off",
    },
    {
        "key": STAGE_APPROVAL,
        "order": 6,
        "staff_label": "Awaiting client approval",
        "client_label": "Ready for your approval",
        "meaning": "Review passed. The return is waiting on the taxpayer's e-signature.",
        "client_meaning": "Everything's checked. Have a read, and approve it when you're happy.",
        "owner_side": "client",
        "next_action": "Review the summary and approve",
    },
    {
        "key": STAGE_FILING,
        "order": 7,
        "staff_label": "Filing",
        "client_label": "Filing with the IRS",
        "meaning": "Approved and transmitted. Waiting on the acknowledgement.",
        "client_meaning": "Approved and sent to the IRS. We're waiting for their confirmation.",
        "owner_side": "firm",
        "next_action": "Await IRS acknowledgement",
    },
    {
        "key": STAGE_FILED,
        "order": 8,
        "staff_label": "Filed",
        "client_label": "Filed",
        "meaning": "Accepted by the IRS. Nothing further is required.",
        "client_meaning": "All done. Your return has been accepted by the IRS.",
        "owner_side": "none",
        "next_action": "Nothing — you're done",
    },
]

STAGE_BY_KEY = {s["key"]: s for s in STAGES}
STAGE_ORDER = [s["key"] for s in STAGES]


def stage_index(key: str) -> int:
    try:
        return STAGE_ORDER.index(key)
    except ValueError:
        return 0


# --------------------------------------------------------------------------
# Document status
#
# The database stores two raw flags — how far OCR got, and how far review got.
# Neither is a sentence anyone wants to read. "Extracted" says what the machine
# did; it doesn't say whether you need to do anything. So the two are collapsed
# into one status that answers the only question a reader has: is this document
# done with, or does it still want something from me?
# --------------------------------------------------------------------------
DOC_STATUSES: list[dict] = [
    {
        "key": "replaced",
        "label": "Replaced",
        "tone": "neutral",
        "meaning": "A newer copy of this document was uploaded. This one is kept for the record.",
    },
    {
        "key": "reading",
        "label": "Being read",
        "tone": "neutral",
        "meaning": "Just arrived. Values are being pulled off it now.",
    },
    {
        "key": "unreadable",
        "label": "Hard to read",
        "tone": "warn",
        "meaning": "The scan or photo wasn’t clean enough to trust. Check it by hand, or ask for a better copy.",
    },
    {
        "key": "needs_checking",
        "label": "Needs checking",
        "tone": "warn",
        "meaning": "Values have been read off it, but nobody has confirmed them against the document yet.",
    },
    {
        "key": "checked",
        "label": "Checked",
        "tone": "ok",
        "meaning": "Someone has confirmed the values on this document. Nothing further needed.",
    },
    {
        "key": "nothing_extracted",
        "label": "Nothing taken from it",
        "tone": "neutral",
        "meaning": (
            "No figure on the return comes from this document. Prior year returns, letters and "
            "duplicates are usually here for reference — there is nothing to check."
        ),
    },
]

DOC_STATUS_BY_KEY = {d["key"]: d for d in DOC_STATUSES}


# A document is only as checked as the return lines it produced. These are the
# states that mean "a human still has to look at this".
AWAITING_CHECK_STATES = ("ai_suggested", "needs_approval", "disputed")


def document_status(
    *, ocr_status: str, traced: bool, checked: bool, superseded_by_id: int | None = None
) -> str:
    """One status a reader can act on, in the order that matters.

    "Checked" is not stored anywhere. It is read off the figures this document
    produced: if every one of them has been settled by a human, the document has
    been checked, because checking it *is* settling them.

    A document that produced no figures is not "unchecked" — there is nothing to
    check it against. Saying otherwise asks for work that cannot be done, which
    is how a prior year return ends up nagging about a review nobody owes it.
    """
    if superseded_by_id:
        return "replaced"
    if ocr_status == "processing":
        return "reading"
    if ocr_status in ("needs_review", "failed"):
        return "unreadable"
    if not traced:
        return "nothing_extracted"
    return "checked" if checked else "needs_checking"


# --------------------------------------------------------------------------
# Task status
# --------------------------------------------------------------------------
TASK_STATUSES: list[dict] = [
    {"key": "open", "label": "To do", "tone": "neutral", "meaning": "Nobody has started this yet."},
    {"key": "in_progress", "label": "In progress", "tone": "brand", "meaning": "Somebody is working on it."},
    {
        "key": "blocked",
        "label": "Can’t start yet",
        "tone": "danger",
        "meaning": "Waiting on something else — usually a document or an answer that hasn’t arrived.",
    },
    {"key": "done", "label": "Done", "tone": "ok", "meaning": "Finished."},
]

TASK_STATUS_BY_KEY = {t["key"]: t for t in TASK_STATUSES}


# --------------------------------------------------------------------------
# Field states (the affordance system)
# --------------------------------------------------------------------------
FIELD_STATES: list[dict] = [
    {
        "key": "ai_suggested",
        "label": "AI suggestion",
        "tone": "ai",
        "editable": True,
        "meaning": "Read from a document by the extraction model. Not yet checked by a person.",
        "affordance": "Dashed underline. Click to see the source; edit to override.",
    },
    {
        "key": "needs_approval",
        "label": "Review required",
        "tone": "warn",
        "editable": True,
        "meaning": "Changed or questioned. Someone has to accept it before the return moves on.",
        "affordance": "Amber rule down the left. Explicit accept or reject — never a silent save.",
    },
    {
        "key": "disputed",
        "label": "Disputed by client",
        "tone": "warn",
        "editable": True,
        "meaning": "The taxpayer says this is wrong. It cannot be filed until resolved.",
        "affordance": "Amber, with the client's reason attached.",
    },
    {
        "key": "verified",
        "label": "Verified",
        "tone": "ok",
        "editable": True,
        "meaning": "A named person confirmed this against its source document.",
        "affordance": "Tick and their name. Editing sends it back for review.",
    },
    {
        "key": "editable",
        "label": "Editable",
        "tone": "neutral",
        "editable": True,
        "meaning": "Ordinary preparer input with no AI involvement.",
        "affordance": "Input styling on hover.",
    },
    {
        "key": "calculated",
        "label": "Calculated",
        "tone": "neutral",
        "editable": False,
        "meaning": "Worked out from other lines. Change the inputs, not the result.",
        "affordance": "Monospace with a sum glyph. Click to see the formula.",
    },
    {
        "key": "locked",
        "label": "Locked",
        "tone": "neutral",
        "editable": False,
        "meaning": "Approved and frozen. Only a reviewer can reopen it, and only with a reason.",
        "affordance": "Muted with a padlock. Hovering says why.",
    },
]

FIELD_STATE_BY_KEY = {f["key"]: f for f in FIELD_STATES}

# --------------------------------------------------------------------------
# Value history
#
# The whole life of a number, not just its current value.
# --------------------------------------------------------------------------
REVISION_KINDS = {
    "ai_extracted": "AI extracted",
    "client_confirmed": "Client confirmed",
    "client_disputed": "Client disputed",
    "client_proposed": "Client proposed",
    "staff_proposed": "Staff proposed",
    "preparer_edited": "Preparer edited",
    "reviewer_verified": "Reviewer verified",
    "proposal_accepted": "Proposal accepted",
    "proposal_rejected": "Proposal rejected",
    "locked": "Locked",
    "reopened": "Reopened",
}

# --------------------------------------------------------------------------
# Confidence bands
# --------------------------------------------------------------------------
CONFIDENCE_BANDS = [
    {
        "key": "high",
        "label": "High confidence",
        "min": 0.90,
        "guidance": "Spot-check only. The value matched a clean, machine-readable field.",
    },
    {
        "key": "medium",
        "label": "Check this one",
        "min": 0.75,
        "guidance": "Readable, but something was ambiguous. Compare against the source.",
    },
    {
        "key": "low",
        "label": "Verify manually",
        "min": 0.0,
        "guidance": "The model is guessing. Treat this as a prompt to look, not an answer.",
    },
]


def confidence_band(score: float | None) -> str:
    if score is None:
        return "low"
    for band in CONFIDENCE_BANDS:
        if score >= band["min"]:
            return band["key"]
    return "low"
