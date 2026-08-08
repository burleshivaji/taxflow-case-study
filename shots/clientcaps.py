"""Drop the client capabilities that no longer have a screen behind them.

Confirming, disputing and proposing a correction all lived on the line-by-line
review workspace. That screen is firm-only now, so those three capabilities are
unreachable for a client — and a permissions matrix that advertises something
a person cannot do is worse than one that admits the limit.

A client who thinks a figure is wrong still says so. They message their
preparer, which is where client-firm conversation belongs anyway.
"""

import json

PATH = "frontend/src/data/seed.json"
DROP = ["confirm_value", "dispute_value", "propose_correction"]
CLIENT_ROLES = ["individual", "business_owner"]


def main() -> None:
    data = json.load(open(PATH, encoding="utf-8"))
    roles = data["meta"]["roles"]

    for key in CLIENT_ROLES:
        role = roles.get(key)
        if not role:
            continue
        before = list(role["can"])
        role["can"] = [c for c in before if c not in DROP]
        removed = [c for c in before if c not in role["can"]]
        if removed:
            print(f"[caps] {role['label']}: removed {', '.join(removed)}")

    json.dump(data, open(PATH, "w", encoding="utf-8"),
              separators=(",", ":"), ensure_ascii=False)

    print("\n[caps] clients can now:")
    for key in CLIENT_ROLES:
        print(f"  {roles[key]['label']:<20} {', '.join(roles[key]['can'])}")


if __name__ == "__main__":
    main()
