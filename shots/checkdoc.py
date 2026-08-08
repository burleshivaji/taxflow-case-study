"""Check the quick-reference tables against the capabilities in the seed.

A permissions document that has drifted from the code is worse than no
document, because it is the thing a reader trusts instead of reading the code.
"""

import json

SEED = "frontend/src/data/seed.json"

# table row -> the capability behind it, per the column order
#   Client, Seasonal, Preparer, Reviewer, Admin
ROLES = ["individual", "seasonal", "preparer", "reviewer", "admin"]

ROWS = {
    "Open and read it": "open_document",
    "Download original": "download_documents",
    "Upload": "upload_documents",
    "Replace with newer": "replace_document",
    "Write to a client": "message_client",
    "Write to your tax team": "message_firm",
    "Read internal notes": "read_internal_notes",
    "Write internal notes": "write_internal_notes",
    "See confidence and reasoning": "view_ai_internals",
    "Edit the working value": "edit_working_value",
    "Accept / reject / flag AI output": "decide_ai_output",
    "Mark verified": "verify_value",
    "Reopen a locked value": "reopen_value",
    "Answer the questionnaire": "answer_questionnaire",
}

# "own" and "assigned" are row-level scope, so they still mean the capability
# is held. Only "No" means it is not.
HELD = {"Yes", "own", "assigned"}


def main() -> None:
    data = json.load(open(SEED, encoding="utf-8"))
    roles = {k: set(v["can"]) for k, v in data["meta"]["roles"].items()}
    doc = open("docs/PERMISSIONS.md", encoding="utf-8").read().split("\n")

    problems = 0
    for line in doc:
        if not line.startswith("| "):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        label = cells[0]
        if label not in ROWS or len(cells) != 6:
            continue
        cap = ROWS[label]
        for role, cell in zip(ROLES, cells[1:]):
            says = cell in HELD
            really = cap in roles[role]
            if says != really:
                problems += 1
                print(f"  {label!r} / {role}: doc says {cell!r}, "
                      f"the seed says {'yes' if really else 'no'}  ({cap})")

    print(f"\n{len(ROWS)} rows checked, {problems} mismatch(es)")


if __name__ == "__main__":
    main()
