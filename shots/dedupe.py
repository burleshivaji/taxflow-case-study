"""Remove tasks the seeder created twice on the same return.

The generator picked task titles independently per return, so a return could
end up with "Resolve the duplicate W-2" three times over, all open, with three
different due dates. On a dashboard that reads as a bug in the product rather
than a quirk of the data — nobody has the same job three times.

Rule: one task per (return, title). Keep the one that best represents where the
work actually is — a live task over a finished one, and the most urgent of the
live ones.
"""

import json
from collections import defaultdict

PATH = "frontend/src/data/seed.json"

# Live work outranks finished work; among live, the nearest deadline wins.
RANK = {"blocked": 0, "in_progress": 1, "open": 2, "done": 9}


def main() -> None:
    data = json.load(open(PATH, encoding="utf-8"))
    tasks = data["tasks"]

    groups = defaultdict(list)
    for t in tasks:
        groups[(t["return_id"], t["title"])].append(t)

    keep_ids, dropped = set(), []
    for rows in groups.values():
        rows.sort(key=lambda t: (RANK.get(t["status"], 5), str(t["due_date"] or "9999")))
        keep_ids.add(rows[0]["id"])
        dropped.extend(rows[1:])

    if not dropped:
        print("[dedupe] nothing to remove")
        return

    dropped_ids = {t["id"] for t in dropped}
    data["tasks"] = [t for t in tasks if t["id"] in keep_ids]

    # Anything pointing at a task that no longer exists has to let go of it.
    for thread in data.get("threads", []):
        if thread.get("task_id") in dropped_ids:
            thread["task_id"] = None

    json.dump(data, open(PATH, "w", encoding="utf-8"),
              separators=(",", ":"), ensure_ascii=False)

    print(f"[dedupe] removed {len(dropped)} duplicate task(s):")
    for t in dropped:
        print(f"  return {t['return_id']}  id={t['id']}  {t['status']:<12} {t['title']}")
    print(f"[dedupe] tasks: {len(tasks)} -> {len(data['tasks'])}")


if __name__ == "__main__":
    main()
