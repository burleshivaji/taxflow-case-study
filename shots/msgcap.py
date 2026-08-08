"""Let a client write in their own conversation.

`message_client` means "start a conversation with a client". It is a firm-side
power, and it was the only thing guarding writes to a shared thread — so a
client could read their conversation and never answer it. The UI offered them
the Send button, the API refused it, and the refusal it gave was written for
seasonal staff.

That was survivable while a client had confirm, dispute and suggest-a-figure
buttons. Those are gone, so Messages is the only way a client can say anything
at all. It has to work.

So: a second capability, `message_firm`, held by the two client roles. A shared
thread now accepts a write from either side of it. The row-level check that
already runs decides *which* conversation, so a client still cannot post into
somebody else's.
"""

import json

PATH = "frontend/src/data/seed.json"
CLIENT_ROLES = ["individual", "business_owner"]


def main() -> None:
    data = json.load(open(PATH, encoding="utf-8"))
    meta = data["meta"]

    meta["capabilities"]["message_firm"] = "Message your tax team"
    meta["capability_reasons"]["message_firm"] = (
        "Only the taxpayer can write to their tax team from this side."
    )

    # The old refusal named seasonal staff, because they were the only role it
    # was ever shown to. Now anyone could hit it, so it has to say what it is.
    meta["capability_reasons"]["message_client"] = (
        "Your role can’t start or answer a conversation with a client. "
        "Internal notes stay open to you."
    )

    for key in CLIENT_ROLES:
        can = data["meta"]["roles"][key]["can"]
        if "message_firm" not in can:
            can.append("message_firm")
            print(f"[msg] {meta['roles'][key]['label']}: + message_firm")

    json.dump(data, open(PATH, "w", encoding="utf-8"),
              separators=(",", ":"), ensure_ascii=False)
    print(f"[msg] capabilities now: {len(meta['capabilities'])}")


if __name__ == "__main__":
    main()
