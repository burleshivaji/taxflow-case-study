"""Drop the last capability with no screen behind it.

`clientcaps.py` took confirm / dispute / propose off the two client roles when
the line-by-line figures moved firm-side. It missed seasonal staff, who still
carried `propose_correction`.

It was never reachable for her either. Seasonal staff are firm-side, so they
get the staff controls, and they already have `edit_working_value` — they change
the number directly rather than suggesting one. All the capability did was
appear on the "who can do what" matrix as something Jess could do and no screen
offered.

With this removed, no role holds it, which is what lets the client-side value
actions come out of the code entirely.
"""

import json

PATH = "frontend/src/data/seed.json"
DROP = ["confirm_value", "dispute_value", "propose_correction"]


def main() -> None:
    data = json.load(open(PATH, encoding="utf-8"))
    roles = data["meta"]["roles"]

    for key, role in roles.items():
        before = list(role["can"])
        role["can"] = [c for c in before if c not in DROP]
        removed = [c for c in before if c not in role["can"]]
        if removed:
            print(f"[caps] {role['label']}: removed {', '.join(removed)}")

    # A capability nobody holds should not sit in the catalogue either, or the
    # matrix grows three rows of six crosses that explain nothing. The refusal
    # messages go with them: there is no longer a call that can be refused.
    for bucket in ("capabilities", "capability_reasons"):
        table = data["meta"].get(bucket) or {}
        gone = [k for k in DROP if k in table]
        for k in gone:
            table.pop(k)
        print(f"[caps] {bucket}: dropped {len(gone)}, {len(table)} left")

    json.dump(data, open(PATH, "w", encoding="utf-8"),
              separators=(",", ":"), ensure_ascii=False)

    print("\n[caps] nobody now holds:", ", ".join(DROP))


if __name__ == "__main__":
    main()
