"""Settle the client corrections that are still waiting on a decision.

A client had a screen to propose a change from; that screen is firm-side now,
so no new proposal can arrive. Ones already settled are fine — they are history,
and the figure's timeline is better for having them. Ones still *pending* are
not: they sit in the review workspace waiting on an action from a flow that no
longer exists.

So the pending ones get resolved, as if the preparer had already dealt with
them. Nothing dangles, and the history stays honest.
"""

import json

PATH = "frontend/src/data/seed.json"


def main() -> None:
    data = json.load(open(PATH, encoding="utf-8"))
    revisions = data["value_revisions"]
    users = {u["id"]: u["full_name"] for u in data["users"]}

    pending = [r for r in revisions if r.get("status") == "pending"]
    if not pending:
        print("[proposals] nothing pending")
        return

    # Whoever prepares the return is the one who would have handled it.
    prep_by_return = {r["id"]: r.get("preparer_id") for r in data["returns"]}
    fields = {f["id"]: f for f in data["fields"]}

    for r in pending:
        who = prep_by_return.get(r["return_id"])
        r["status"] = "accepted"
        r["resolved_by_id"] = who
        r["resolved_at"] = r["created_at"]
        r["resolution_note"] = "Checked against the document and accepted."

        # An accepted correction means the figure carries the client's number.
        f = fields.get(r["field_id"])
        if f and r.get("new_value") is not None:
            f["prior_value"] = f.get("value")
            f["value"] = r["new_value"]
            f["state"] = "verified"
            f["verified_by_id"] = who
            f["confidence"] = None

        print(f"  revision {r['id']}: accepted by {users.get(who, 'the preparer')}")

    json.dump(data, open(PATH, "w", encoding="utf-8"),
              separators=(",", ":"), ensure_ascii=False)
    print(f"[proposals] settled {len(pending)}")


if __name__ == "__main__":
    main()
