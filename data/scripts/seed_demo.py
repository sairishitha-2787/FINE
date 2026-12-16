"""Generate 3 weeks of realistic demo spending for FINE (tracker task A2).

The rows have clear patterns so Patterns, the nudge, the check-in card and the
weekly report all have a story to tell:

- Stressed or Anxious shopping on weekday nights (21:00-00:30), mostly regretted (3 of 4).
- Celebratory or Happy dining on Friday and Saturday evenings, mostly worth it.
- Tired food delivery after 21:00, mixed answers.
- Bored entertainment, neutral or regretted.
- Calm groceries on weekend mornings.
- Transport most days, 2-3 bills and 1-2 health spends, with no answer (not discretionary).
- The last 7 days spend about 15% less on stressed shopping than the 7 days before.
- 3-4 discretionary spends from 1-3 days ago left unanswered for the check-in card.
- A few planted rows that look risky (a 3 AM order, a burst of near-identical
  orders within minutes, one amount far above the usual) for fraud_check.py.

Usage:
    python data/scripts/seed_demo.py --out seed.json
    FINE_API=http://127.0.0.1:8000 python data/scripts/seed_demo.py --email demo@x.com --password ...

Options: --weeks 3, --seed 42, --no-risk (skip the planted risky rows).
There is no delete endpoint, so use a fresh demo account for each upload.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from collections import Counter
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fine_constants import CATEGORIES, DISCRETIONARY, MOODS, REFLECTIONS, TZ  # noqa: E402

IST = ZoneInfo(TZ)
MIN_ROWS, MAX_ROWS = 55, 70
TRANSPORT_MOODS = ["Calm", "Tired", "Happy", "Bored", "Excited"]

NOTES = {
    "stressed_shopping": ["Myntra sale", "Amazon cart after a long day", "Ajio late night",
                          "Nykaa haul", "Shoes I didn't need", "Flipkart flash deal"],
    "happy_dining": ["Team dinner", "Birthday dinner", "Friday drinks", "Brunch with Ananya",
                     "Toit with college friends", "Weekend biryani"],
    "tired_delivery": ["Swiggy after late meeting", "Zomato, too tired to cook",
                       "Late night pizza", "Swiggy dinner"],
    "bored_fun": ["Movie tickets", "BookMyShow", "Gaming top-up", "Netflix extra screen"],
    "groceries": ["Weekly groceries", "BigBasket order", "Zepto run", "Farmers market"],
    "transport": ["Uber to office", "Rapido", "Metro card top-up", "Ola home"],
    "bills": ["Electricity bill", "Phone recharge", "Wi-Fi bill"],
    "health": ["Pharmacy", "Doctor visit"],
}


class Gen:
    """Small wrapper around a seeded NumPy generator."""

    def __init__(self, seed: int):
        self.rng = np.random.default_rng(seed)

    def amount(self, lo: float, hi: float, step: int = 10) -> float:
        return float(round(self.rng.uniform(lo, hi) / step) * step)

    def choice(self, items):
        return items[int(self.rng.integers(len(items)))]

    def chance(self, p: float) -> bool:
        return bool(self.rng.random() < p)

    def minutes(self, span: int) -> int:
        """A random offset of 0 to `span` minutes."""
        return int(self.rng.integers(0, span + 1))


def at(day: date, hour: int, minute: int = 0, extra_minutes: int = 0) -> datetime:
    return datetime.combine(day, time(hour, minute), IST) + timedelta(minutes=extra_minutes)


def row(dt: datetime, amount: float, category: str, mood: str, note: str | None,
        reflection: str | None, tag: str) -> dict:
    return {
        "amount": round(float(amount), 2),
        "category": category,
        "mood": mood,
        "note": note,
        "date_time": dt.isoformat(timespec="seconds"),
        "reflection": reflection,
        "tag": tag,  # pattern this row belongs to; not sent to the API
    }


def maybe_note(g: Gen, key: str, p: float = 0.5) -> str | None:
    return g.choice(NOTES[key]) if g.chance(p) else None


def generate(weeks: int = 3, seed: int = 42, today: date | None = None,
             now: datetime | None = None, risky: bool = True) -> list[dict]:
    """Return demo rows, oldest first. `now` defaults to the current time in IST."""
    g = Gen(seed)
    now = now or datetime.now(IST)
    today = today or now.astimezone(IST).date()
    if now.date() != today:
        now = datetime.combine(today, time(20, 0), IST)
    first = today - timedelta(days=weeks * 7 - 1)
    days = [first + timedelta(days=i) for i in range(weeks * 7)]
    rows: list[dict] = []

    # Stressed/Anxious shopping on weekday nights, 4 per 7-day window, newest window
    # about 15% cheaper than the one before it.
    windows = [days[max(0, len(days) - 7 * (k + 1)):len(days) - 7 * k] for k in range(weeks)][::-1]
    base_amounts = [g.amount(1100, 2500) for _ in range(4)]
    stressed_count = 0
    for w, window in enumerate(windows):
        weekdays = [d for d in window if d.weekday() < 5 and d < today]
        picks = sorted(g.rng.choice(len(weekdays), size=min(4, len(weekdays)), replace=False))
        if w == len(windows) - 1:
            amounts = [round(a * 0.85 / 10) * 10 for a in base_amounts][:len(picks)]
        elif w == len(windows) - 2:
            amounts = base_amounts[:len(picks)]
        else:
            amounts = [g.amount(900, 2500) for _ in picks]
        for i, p in enumerate(picks):
            dt = at(weekdays[p], 21, 0, g.minutes(210))  # 21:00 to 00:30
            reflection = "regret"  # evened out to about 3 of 4 in spread_answers()
            mood = "Anxious" if stressed_count % 4 == 3 else "Stressed"
            stressed_count += 1
            rows.append(row(dt, amounts[i], "Shopping", mood,
                            maybe_note(g, "stressed_shopping", 0.7), reflection, "stressed_shopping"))

    for d in days:
        if d > today:
            continue
        wd = d.weekday()
        # Celebratory or Happy dining, Friday and Saturday evenings.
        if wd in (4, 5) and g.chance(0.85):
            rows.append(row(at(d, 19, 0, g.minutes(210)), g.amount(600, 2200),
                            "Food & Dining", g.choice(["Celebratory", "Happy"]),
                            maybe_note(g, "happy_dining", 0.7),
                            "worth_it", "happy_dining"))
        # Calm groceries on weekend mornings.
        if wd == 6 or (wd == 5 and g.chance(0.3)):
            rows.append(row(at(d, 9, 0, g.minutes(150)), g.amount(500, 1500),
                            "Groceries", "Calm", maybe_note(g, "groceries"),
                            "worth_it" if g.chance(0.8) else "neutral", "groceries"))
        # Transport most days, never answered.
        if g.chance(0.55):
            rows.append(row(at(d, 8, 0, g.minutes(660)), g.amount(80, 400),
                            "Transport", g.choice(TRANSPORT_MOODS),
                            maybe_note(g, "transport", 0.4), None, "transport"))

    # Tired delivery after 21:00 (about 1.5 a week) and bored entertainment
    # (about 1.5 a week), on fixed counts so no seed lets them outnumber the
    # stressed shopping story.
    past = [d for d in days if d < today]
    for d in sorted(g.rng.choice(past, size=int(1.5 * weeks), replace=False)):
        rows.append(row(at(d, 21, 0, g.minutes(120)), g.amount(300, 600),
                        "Food & Dining", "Tired", maybe_note(g, "tired_delivery", 0.6),
                        g.choice(["worth_it", "neutral", "regret"]), "tired_delivery"))
    for d in sorted(g.rng.choice(past, size=int(1.5 * weeks), replace=False)):
        rows.append(row(at(d, 15, 0, g.minutes(420)), g.amount(200, 1000),
                        "Entertainment", "Bored", maybe_note(g, "bored_fun"),
                        g.choice(["neutral", "regret", "regret"]), "bored_fun"))

    # Bills (2-3) and health (1-2), not discretionary, no answer.
    for _ in range(int(g.rng.integers(2, 4))):
        d = g.choice(days[:-1])
        rows.append(row(at(d, 10, 0, g.minutes(480)), g.amount(300, 2400),
                        "Bills & Utilities", "Calm", g.choice(NOTES["bills"]), None, "bills"))
    for _ in range(int(g.rng.integers(1, 3))):
        d = g.choice(days[:-1])
        rows.append(row(at(d, 11, 0, g.minutes(420)), g.amount(150, 1200),
                        "Health", g.choice(["Anxious", "Tired"]), g.choice(NOTES["health"]),
                        None, "health"))

    if risky:
        rows.extend(planted_risk_rows(today))

    rows = [r for r in rows if datetime.fromisoformat(r["date_time"]) <= now]
    rows = leave_check_ins_open(g, rows, now)
    spread_answers(rows)
    rows = fit_row_count(g, rows, days, today)
    rows.sort(key=lambda r: r["date_time"])
    return rows


def planted_risk_rows(today: date) -> list[dict]:
    """Rows that a basic fraud-risk check should flag. Answered, so they don't
    crowd the check-in card, and not Stressed, so they don't skew the regret story."""
    d5, d9, d12 = (today - timedelta(days=n) for n in (5, 9, 12))
    return [
        row(at(d5, 3, 12), 1899, "Shopping", "Anxious", "Late night app order", "regret", "risk_odd_hour"),
        row(at(d9, 14, 2), 499, "Shopping", "Bored", "Same card, 3 orders", "neutral", "risk_burst"),
        row(at(d9, 14, 5), 499, "Shopping", "Bored", None, "neutral", "risk_burst"),
        row(at(d9, 14, 7), 650, "Shopping", "Bored", None, "neutral", "risk_burst"),
        row(at(d12, 13, 40), 9999, "Shopping", "Happy", "Phone upgrade", "worth_it", "risk_outlier"),
    ]


def leave_check_ins_open(g: Gen, rows: list[dict], now: datetime) -> list[dict]:
    """Make sure 3-4 discretionary rows from 1-3 days ago are unanswered, and
    clear answers on anything newer than a day (too new to have been asked)."""
    def age_hours(r):
        return (now - datetime.fromisoformat(r["date_time"])).total_seconds() / 3600

    for r in rows:
        if r["category"] in DISCRETIONARY and age_hours(r) < 24:
            r["reflection"] = None

    window = [r for r in rows if r["category"] in DISCRETIONARY and 24 <= age_hours(r) <= 72
              and not r["tag"].startswith("risk")]
    fillers = [("Food & Dining", "Tired", "tired_delivery", 300, 600, 21),
               ("Personal Care", "Happy", None, 400, 1500, 17),
               ("Shopping", "Bored", "stressed_shopping", 500, 1200, 16),
               ("Entertainment", "Bored", "bored_fun", 200, 800, 19)]
    i = 0
    while len(window) < 3:
        cat, mood, note_key, lo, hi, hour = fillers[i % len(fillers)]
        day = (now - timedelta(hours=30 + 12 * i)).date()
        dt = at(day, hour, 0, g.minutes(60))
        if not 24 <= (now - dt).total_seconds() / 3600 <= 72:
            dt = now - timedelta(hours=30 + 10 * i)
        new = row(dt, g.amount(lo, hi), cat, mood,
                  maybe_note(g, note_key) if note_key else "Salon", None, "check_in")
        rows.append(new)
        window.append(new)
        i += 1

    window.sort(key=lambda r: r["date_time"], reverse=True)
    for k, r in enumerate(window):
        r["reflection"] = None if k < 4 else (r["reflection"] or "neutral")
    return rows


def spread(rows: list[dict], main: str, other: str, share: float) -> None:
    """Give about `share` of `rows` the answer `main` and the rest `other`, oldest
    first, with the `other` answers spread out rather than bunched at one end."""
    rows = sorted(rows, key=lambda r: r["date_time"])
    n = len(rows)
    hits = int(n * share + 0.5)
    for i, r in enumerate(rows):
        r["reflection"] = main if (i + 1) * hits // n > i * hits // n else other


def spread_answers(rows: list[dict]) -> None:
    """Pin the headline patterns down so every seed tells the same story."""
    answered = [r for r in rows if r["reflection"]]
    spread([r for r in answered if r["tag"] == "stressed_shopping" and r["mood"] == "Stressed"],
           "regret", "neutral", 0.75)
    for r in answered:
        if r["tag"] == "stressed_shopping" and r["mood"] == "Anxious":
            r["reflection"] = "regret"
    spread([r for r in answered if r["tag"] == "happy_dining"], "worth_it", "neutral", 0.8)


def fit_row_count(g: Gen, rows: list[dict], days: list[date], today: date) -> list[dict]:
    """Keep the total between 55 and 70 by adding or dropping transport rows."""
    while len(rows) < MIN_ROWS:
        d = g.choice([x for x in days if x < today])
        rows.append(row(at(d, 8, 0, g.minutes(660)), g.amount(80, 400), "Transport",
                        g.choice(TRANSPORT_MOODS), maybe_note(g, "transport", 0.4),
                        None, "transport"))
    transport = [i for i, r in enumerate(rows) if r["tag"] == "transport"]
    drop = set()
    while len(rows) - len(drop) > MAX_ROWS and transport:
        drop.add(transport.pop(int(g.rng.integers(len(transport)))))
    return [r for i, r in enumerate(rows) if i not in drop]


# ─── Summary ──────────────────────────────────────────────────────────────────

def summary(rows: list[dict]) -> str:
    cats = Counter(r["category"] for r in rows)
    moods = Counter(r["mood"] for r in rows)
    ss = [r for r in rows if r["mood"] == "Stressed" and r["category"] == "Shopping" and r["reflection"]]
    regret = sum(r["reflection"] == "regret" for r in ss)
    lines = [f"{len(rows)} rows", "By category:"]
    lines += [f"  {c:<18} {n}" for c, n in cats.most_common()]
    lines.append("By mood:")
    lines += [f"  {m:<18} {n}" for m, n in moods.most_common()]
    rate = f"{regret / len(ss):.0%}" if ss else "n/a"
    lines.append(f"Stressed + Shopping regret rate: {rate} ({regret} of {len(ss)} answered)")
    open_count = sum(1 for r in rows if r["category"] in DISCRETIONARY and r["reflection"] is None)
    lines.append(f"Unanswered discretionary rows: {open_count} (the check-in card asks about those over a day old)")
    return "\n".join(lines)


# ─── Upload ───────────────────────────────────────────────────────────────────

def _request(method: str, url: str, token: str | None = None, body: dict | None = None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(req, timeout=30) as res:
        return json.loads(res.read() or b"null")


def _key(amount, category, date_time) -> tuple:
    return (round(float(amount), 2), category,
            datetime.fromisoformat(date_time.replace("Z", "+00:00")).timestamp())


def upload(rows: list[dict], api: str, email: str, password: str) -> None:
    login = _request("POST", f"{api}/auth/login", body={"email": email, "password": password})
    token = (login or {}).get("access_token")
    if not token:
        sys.exit(f"Login failed: {login}")

    for i, r in enumerate(rows, 1):
        payload = {k: r[k] for k in ("amount", "category", "mood", "note", "date_time")}
        _request("POST", f"{api}/transactions", token, payload)
        print(f"\rAdded {i} of {len(rows)}", end="", flush=True)
    print()

    # POST /transactions doesn't return the new id, so match rows back by
    # amount, category and time to set their reflections.
    saved = _request("GET", f"{api}/transactions", token).get("transactions", [])
    ids = {}
    for t in saved:
        ids.setdefault(_key(t["amount"], t["category"], t["date_time"]), []).append(t["id"])

    wanted = [r for r in rows if r["reflection"]]
    saved_count = 0
    for r in wanted:
        matches = ids.get(_key(r["amount"], r["category"], r["date_time"]))
        if not matches:
            continue
        try:
            _request("PATCH", f"{api}/transactions/{matches.pop()}/reflection", token,
                     {"reflection": r["reflection"]})
            saved_count += 1
        except urllib.error.HTTPError as err:
            if err.code in (404, 405):
                print("The reflection endpoint isn't there yet (needs Dashwanth's B9).")
                break
            raise
    if saved_count < len(wanted):
        print(f"{len(wanted) - saved_count} of {len(wanted)} reflections could not be saved.")


def main(argv: list[str] | None = None) -> None:
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("--out", help="write rows to this JSON file instead of uploading")
    p.add_argument("--email")
    p.add_argument("--password")
    p.add_argument("--weeks", type=int, default=3)
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--no-risk", action="store_true", help="leave out the planted risky rows")
    args = p.parse_args(argv)

    if not args.out and not (args.email and args.password):
        p.error("give --out, or --email and --password to upload")

    rows = generate(weeks=args.weeks, seed=args.seed, risky=not args.no_risk)
    for r in rows:
        assert r["category"] in CATEGORIES and r["mood"] in MOODS
        assert r["reflection"] in (None, *REFLECTIONS)

    if args.out:
        with open(args.out, "w") as f:
            json.dump(rows, f, indent=2, ensure_ascii=False)
        print(f"Wrote {args.out}")
    if args.email and args.password:
        upload(rows, os.getenv("FINE_API", "http://127.0.0.1:8000").rstrip("/"),
               args.email, args.password)
    print(summary(rows))


if __name__ == "__main__":
    main()
