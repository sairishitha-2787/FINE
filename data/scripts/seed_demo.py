#!/usr/bin/env python3
"""
seed_demo.py - fill ONE demo account with ~3 weeks of realistic transactions.

For demo mode and for testing Patterns, the nudge, the coach and the weekly report.

Usage
-----
  # seed an account through the API (FINE_API = base URL, e.g. http://localhost:4000)
  export FINE_API=http://localhost:4000
  python data/scripts/seed_demo.py --email demo@fine.app --password secret

  # only write the rows to a file (no network)
  python data/scripts/seed_demo.py --out seed.json

Options: --weeks 3  --seed 42  --api URL  --app-src path/to/LogScreen.jsx

What it does
------------
  * Generates 55-70 rows (for 3 weeks) ending now, in Asia/Kolkata, amounts in rupees.
  * Categories / moods are read from client/src/screens/LogScreen.jsx (CATEGORIES, MOODS)
    when that file is found, so the script never invents a value the app doesn't have.
  * POST /transactions for each row, then PATCH /transactions/{id}/reflection.
    If the PATCH endpoint is missing (404/405/501) the reflections that could not be
    saved are printed and B9 is flagged as needed.

There is NO --clear flag: it needs a delete endpoint, which does not exist yet.
Running the script twice on the same account duplicates the rows, so use a FRESH
demo account each time. (Add --clear here once Dashwanth ships a delete endpoint.)

Weeks are rolling 7-day blocks ending today (the last block = last 7 days). The
"15% less stressed shopping" is between the last block and the one before it.
"""

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
import random

try:
    from zoneinfo import ZoneInfo

    TZ = ZoneInfo("Asia/Kolkata")
except Exception:  # tzdata missing (e.g. some Windows installs)
    TZ = timezone(timedelta(hours=5, minutes=30), "IST")

# --------------------------------------------------------------------------------------
# Vocabulary. These are the logical names used by the generator; they are mapped to the
# exact strings found in LogScreen.jsx (CATEGORIES / MOODS) when that file is available.
# --------------------------------------------------------------------------------------
FOOD = "Food & Dining"
SHOP = "Shopping"
ENT = "Entertainment"
GROC = "Groceries"
TRANS = "Transport"
BILLS = "Bills & Utilities"
HEALTH = "Health"
CATEGORIES = [FOOD, SHOP, ENT, GROC, TRANS, BILLS, HEALTH]
NON_DISCRETIONARY = {TRANS, BILLS, HEALTH}

STRESSED, ANXIOUS, CELEB, HAPPY, TIRED, BORED, CALM = (
    "Stressed", "Anxious", "Celebratory", "Happy", "Tired", "Bored", "Calm",
)
MOODS = [STRESSED, ANXIOUS, CELEB, HAPPY, TIRED, BORED, CALM]

REGRET, WORTH, NEUTRAL = "regret", "worth_it", "neutral"

NOTES = {
    "stress_shop": ["Myntra sale", "Late night Amazon scroll", "Ajio haul", "Nykaa cart",
                    "Flipkart sale", "Impulse buy after a bad day", "Sneakers", "Retail therapy"],
    "party_food": ["Team dinner", "Birthday treat", "Dinner with friends", "Promotion celebration",
                   "Weekend dinner out", "Dessert run"],
    "tired_food": ["Swiggy after late meeting", "Zomato biryani", "Too tired to cook",
                   "Late-night Swiggy", "Dominos at 10pm"],
    "bored_ent": ["Movie tickets", "BookMyShow", "Game top-up", "Netflix add-on",
                  "Bowling", "Steam sale"],
    "calm_groc": ["BigBasket order", "Weekly veggies", "D-Mart run", "Zepto restock", "Fruits + milk"],
    "transport": ["Ola to office", "Metro top-up", "Auto to station", "Uber home",
                  "Rapido ride", "Cab in the rain"],
    "bills": ["Electricity bill", "Airtel broadband", "Mobile recharge", "Water bill"],
    "health": ["Pharmacy", "Doctor consultation", "Lab tests"],
}

REFLECTION_WEIGHTS = {  # (regret, worth_it, neutral)
    "party_food": (8, 80, 12),
    "tired_food": (35, 35, 30),
    "bored_ent": (40, 15, 45),
    "calm_groc": (5, 60, 35),
}


# --------------------------------------------------------------------------------------
# Read CATEGORIES / MOODS from LogScreen.jsx
# --------------------------------------------------------------------------------------
def extract_literals(src, name):
    m = re.search(r"\b%s\b\s*=\s*\[" % name, src)
    if not m:
        return None
    i = m.end() - 1
    depth, quote, j = 0, None, i
    while j < len(src):
        c = src[j]
        if quote:
            if c == "\\":
                j += 1
            elif c == quote:
                quote = None
        elif c in "'\"`":
            quote = c
        elif c == "[":
            depth += 1
        elif c == "]":
            depth -= 1
            if depth == 0:
                break
        j += 1
    block = src[i:j + 1]
    return [g[1] for g in re.findall(r"""(['"`])((?:\\.|(?!\1).)*)\1""", block)]


def resolve_vocab(path):
    ident_c = {c: c for c in CATEGORIES}
    ident_m = {m: m for m in MOODS}
    if not path or not Path(path).is_file():
        print(f"WARNING: {path} not found - using built-in category/mood names. "
              "Check them against LogScreen.jsx.", file=sys.stderr)
        return ident_c, ident_m
    src = Path(path).read_text(encoding="utf-8")
    out = []
    for const, names in (("CATEGORIES", CATEGORIES), ("MOODS", MOODS)):
        lits = extract_literals(src, const)
        if lits is None:
            print(f"WARNING: could not parse {const} in {path} - using built-in names.",
                  file=sys.stderr)
            out.append({n: n for n in names})
            continue
        mapping, missing = {}, []
        for n in names:
            exact = [l for l in lits if l == n]
            ci = [l for l in lits if l.lower() == n.lower()]
            pick = (exact or ci or [None])[0]
            if pick is None:
                missing.append(n)
            else:
                mapping[n] = pick
        if missing:
            raise SystemExit(f"{const} in {path} has no match for {missing}.\n"
                             f"Strings found there: {lits}\n"
                             f"Adjust the names at the top of seed_demo.py.")
        out.append(mapping)
    return out[0], out[1]


# --------------------------------------------------------------------------------------
# Generation
# --------------------------------------------------------------------------------------
def fit_total(amts, target, lo, hi):
    s = sum(amts)
    a = [min(hi, max(lo, round(x * target / s))) for x in amts]
    for _ in range(100):
        diff = target - sum(a)
        if abs(diff) <= 10:
            break
        room = [i for i, x in enumerate(a) if (diff > 0 and x < hi) or (diff < 0 and x > lo)]
        if not room:
            break
        step = int(diff / len(room)) or (1 if diff > 0 else -1)
        for i in room:
            a[i] = min(hi, max(lo, a[i] + step))
    return a


def generate(weeks, rng, now):
    today = now.date()
    n_days = 7 * weeks
    days = [today - timedelta(days=n_days - 1 - i) for i in range(n_days)]
    blocks = [days[7 * k:7 * k + 7] for k in range(weeks)]

    def midnight(d):
        return datetime(d.year, d.month, d.day, tzinfo=TZ)

    def latest(d):  # last minute-of-day (relative to d 00:00) that is safely in the past
        return int((now - timedelta(minutes=20) - midnight(d)).total_seconds() // 60)

    def slot(d, lo, hi):
        hi = min(hi, latest(d))
        if hi < lo:
            return None
        return midnight(d) + timedelta(minutes=rng.randint(lo, hi))

    def realistic(a, lo, hi):
        r = rng.random()
        if r < 0.35:
            a = round(a / 50) * 50
        elif r < 0.70:
            a = round(a / 100) * 100 - 1
        return int(min(hi, max(lo, a)))

    def refl(tag):
        return rng.choices([REGRET, WORTH, NEUTRAL], weights=REFLECTION_WEIGHTS[tag])[0]

    def row(dt, amount, cat, mood, tag, reflection=None):
        return {"dt": dt, "amount": int(amount), "category": cat, "mood": mood,
                "tag": tag, "reflection": reflection, "note": None}

    def make_tired(d):
        dt = slot(d, 21 * 60, 23 * 60 + 30)
        return dt and row(dt, realistic(rng.randint(300, 600), 300, 600), FOOD, TIRED,
                          "tired_food", refl("tired_food"))

    def make_bored(d):
        dt = slot(d, 13 * 60, 23 * 60)
        return dt and row(dt, realistic(rng.randint(200, 1000), 200, 1000), ENT, BORED,
                          "bored_ent", refl("bored_ent"))

    def rand_slot(lo, hi):
        while True:
            dt = slot(rng.choice(days), lo, hi)
            if dt:
                return dt

    rows = []

    # 1) Stressed/Anxious + Shopping, weekday nights 21:00-00:30, regret ~3 of 4.
    stress, prev = [], None
    for k, block in enumerate(blocks):
        while True:
            amts = [realistic(int(rng.triangular(900, 2500, 1500)), 900, 2500) for _ in range(4)]
            if 5600 <= sum(amts) <= 8400:
                break
        if k == weeks - 1 and weeks >= 2:  # most recent week: ~15% less than the week before
            amts = fit_total(amts, round(0.85 * sum(prev)), 900, 2500)
        prev = amts
        cands = [d for d in block if d.weekday() < 5 and latest(d) >= 21 * 60]
        chosen = rng.sample(cands, min(4, len(cands)))
        moods = [STRESSED, STRESSED, STRESSED, ANXIOUS]
        rng.shuffle(moods)
        for d, a, m in zip(chosen, amts, moods):
            hi = 24 * 60 + 30 if d != block[-1] else 24 * 60 - 1  # no spill into next block
            dt = slot(d, 21 * 60, hi)
            stress.append(row(dt, a, SHOP, m, "stress_shop"))
    n = len(stress)
    n_reg = round(0.75 * n)
    reflections = [REGRET] * n_reg + [(NEUTRAL, WORTH)[i % 2] for i in range(n - n_reg)]
    rng.shuffle(reflections)
    for r, f in zip(stress, reflections):
        r["reflection"] = f
    rows += stress

    # 2) Celebratory/Happy + Food & Dining on Fri/Sat evenings.
    toggle = rng.randint(0, 1)
    for block in blocks:
        for d in block:
            if d.weekday() in (4, 5):
                dt = slot(d, 18 * 60 + 30, 21 * 60 + 30)
                if dt:
                    mood = (CELEB, HAPPY)[toggle % 2]
                    toggle += 1
                    rows.append(row(dt, realistic(rng.randint(600, 2200), 600, 2200), FOOD, mood,
                                    "party_food", refl("party_food")))

    # 3) Tired + delivery after 21:00 (2/week, +1 in one week per 3 weeks).
    extra = set(rng.sample(range(weeks), min(weeks, max(1, weeks // 3))))
    for k, block in enumerate(blocks):
        need = 2 + (1 if k in extra else 0)
        for d in rng.sample(block, len(block)):
            if need == 0:
                break
            r = make_tired(d)
            if r:
                rows.append(r)
                need -= 1

    # 4) Bored + Entertainment (2/week, +1 in one week per 3 weeks).
    extra = set(rng.sample(range(weeks), min(weeks, max(1, weeks // 3))))
    for k, block in enumerate(blocks):
        need = 2 + (1 if k in extra else 0)
        for d in rng.sample(block, len(block)):
            if need == 0:
                break
            r = make_bored(d)
            if r:
                rows.append(r)
                need -= 1

    # 5) Calm + Groceries on weekend mornings.
    for block in blocks:
        sat = [d for d in block if d.weekday() == 5][0]
        sun = [d for d in block if d.weekday() == 6][0]
        for d in [sat] + ([sun] if rng.random() < 0.5 else []):
            dt = slot(d, 8 * 60, 11 * 60 + 30)
            if dt:
                rows.append(row(dt, realistic(rng.randint(500, 1500), 500, 1500), GROC, CALM,
                                "calm_groc", refl("calm_groc")))

    # 6) Non-discretionary, no reflection.
    def add_transport(d):
        if d.weekday() < 5:
            lo, hi = rng.choice([(8 * 60, 9 * 60 + 45), (17 * 60 + 45, 20 * 60 + 30)])
        else:
            lo, hi = 10 * 60, 21 * 60
        dt = slot(d, lo, hi)
        if dt:
            rows.append(row(dt, realistic(rng.randint(80, 400), 80, 400), TRANS,
                            rng.choices([CALM, TIRED], weights=[60, 40])[0], "transport"))
            return True
        return False

    for d in days:
        if rng.random() < (0.9 if d.weekday() < 5 else 0.45):
            add_transport(d)

    n_bills = weeks if weeks < 3 else rng.randint(2, 3) * (weeks // 3)
    bill_types = [("Electricity bill", 600, 2200), ("Airtel broadband", 500, 1200),
                  ("Mobile recharge", 199, 799), ("Water bill", 150, 500)]
    for i in range(n_bills):
        _, lo, hi = bill_types[i % len(bill_types)]
        rows.append(row(rand_slot(9 * 60, 20 * 60), realistic(rng.randint(lo, hi), lo, hi),
                        BILLS, CALM, "bills"))
    n_health = 1 if weeks < 3 else rng.randint(1, 2) * (weeks // 3)
    health_types = [(150, 900), (400, 1200), (500, 1800)]
    for i in range(n_health):
        lo, hi = health_types[i % len(health_types)]
        rows.append(row(rand_slot(9 * 60, 20 * 60), realistic(rng.randint(lo, hi), lo, hi),
                        HEALTH, rng.choice([CALM, TIRED]), "health"))

    # 7) Leave 3-4 discretionary rows from 1-3 days ago un-reflected (dashboard check-in card).
    want = rng.choice([3, 4])
    cand = [r for r in rows if r["category"] not in NON_DISCRETIONARY
            and r["tag"] != "stress_shop" and 1 <= (today - r["dt"].date()).days <= 3]
    rng.shuffle(cand)
    chosen, seen = [], set()
    for r in cand:
        if r["tag"] not in seen and len(chosen) < want:
            chosen.append(r)
            seen.add(r["tag"])
    for r in cand:
        if len(chosen) < want and all(r is not c for c in chosen):
            chosen.append(r)
    while len(chosen) < want:
        r = rng.choice([make_tired, make_bored])(today - timedelta(days=rng.randint(1, 3)))
        if r:
            rows.append(r)
            chosen.append(r)
    for r in chosen:
        r["reflection"] = None
        r["pending"] = True

    # 8) Keep the total in range by adding / dropping commute rows.
    lo_n, hi_n = round(55 * weeks / 3), round(70 * weeks / 3)
    while len(rows) < lo_n:
        add_transport(rng.choice(days))
    while len(rows) > hi_n:
        t = [r for r in rows if r["tag"] == "transport"]
        if not t:
            break
        rows.remove(rng.choice(t))

    # 9) Short notes on about half of the rows.
    for r in rng.sample(rows, round(0.5 * len(rows))):
        r["note"] = rng.choice(NOTES[r["tag"]])

    rows.sort(key=lambda r: r["dt"])
    return rows


# --------------------------------------------------------------------------------------
# Self-check + summary
# --------------------------------------------------------------------------------------
def validate(rows, weeks, now):
    lo_n, hi_n = round(55 * weeks / 3), round(70 * weeks / 3)
    assert lo_n <= len(rows) <= hi_n, f"{len(rows)} rows outside {lo_n}-{hi_n}"
    assert all(r["category"] in CATEGORIES and r["mood"] in MOODS for r in rows)
    assert all(r["dt"] <= now for r in rows), "row in the future"
    for r in rows:
        if r["category"] in NON_DISCRETIONARY:
            assert r["reflection"] is None
    pend = [r for r in rows if r.get("pending")]
    assert 3 <= len(pend) <= 4, f"{len(pend)} pending rows"
    assert all(1 <= (now.date() - r["dt"].date()).days <= 3 for r in pend)
    unreflected = [r for r in rows if r["category"] not in NON_DISCRETIONARY and r["reflection"] is None]
    assert len(unreflected) == len(pend), "unexpected un-reflected discretionary rows"


def weekly_stress_totals(rows, weeks, now):
    start = now.date() - timedelta(days=7 * weeks - 1)
    tot = defaultdict(int)
    for r in rows:
        if r["category"] == SHOP and r["mood"] in (STRESSED, ANXIOUS):
            tot[min(weeks - 1, (r["dt"].date() - start).days // 7)] += r["amount"]
    return [tot[k] for k in range(weeks)]


def summarize(rows, weeks, now):
    print(f"\n=== Summary: {len(rows)} transactions, "
          f"{rows[0]['dt'].date()} -> {rows[-1]['dt'].date()} (Asia/Kolkata) ===")
    print("\nRows per category:")
    for k, v in Counter(r["category"] for r in rows).most_common():
        print(f"  {k:<20}{v:>3}")
    print("\nRows per mood:")
    for k, v in Counter(r["mood"] for r in rows).most_common():
        print(f"  {k:<20}{v:>3}")

    ss = [r for r in rows if r["mood"] == STRESSED and r["category"] == SHOP and r["reflection"]]
    reg = sum(r["reflection"] == REGRET for r in ss)
    print(f"\nRegret rate, Stressed + Shopping: {reg}/{len(ss)} = "
          f"{(100 * reg / len(ss)) if ss else 0:.0f}%")
    sa = [r for r in rows if r["mood"] in (STRESSED, ANXIOUS) and r["category"] == SHOP and r["reflection"]]
    reg = sum(r["reflection"] == REGRET for r in sa)
    print(f"Regret rate, Stressed/Anxious + Shopping: {reg}/{len(sa)} = "
          f"{(100 * reg / len(sa)) if sa else 0:.0f}%")

    tot = weekly_stress_totals(rows, weeks, now)
    print("\nStressed/Anxious shopping spend per week (oldest -> latest): "
          + ", ".join(f"Rs {t:,}" for t in tot))
    if weeks >= 2 and tot[-2]:
        print(f"  latest week vs week before: {100 * (tot[-1] / tot[-2] - 1):+.0f}%")

    disc = [r for r in rows if r["category"] not in NON_DISCRETIONARY]
    by_count, by_spend = Counter(), Counter()
    for r in disc:
        by_count[(r["mood"], r["category"])] += 1
        by_spend[(r["mood"], r["category"])] += r["amount"]
    top_c, top_s = by_count.most_common(1)[0][0], by_spend.most_common(1)[0][0]
    print(f"\nTop trigger by count: {top_c[0]} -> {top_c[1]} ({by_count[top_c]} rows); "
          f"by spend: {top_s[0]} -> {top_s[1]} (Rs {by_spend[top_s]:,})")
    if top_c != (STRESSED, SHOP) or top_s != (STRESSED, SHOP):
        print("  WARNING: Stressed -> Shopping is not the top trigger on both measures.")

    pend = [r for r in rows if r.get("pending")]
    print(f"\nCheck-in card rows (reflection = null): {len(pend)}")
    for r in pend:
        print(f"  {r['dt']:%a %d %b %H:%M}  Rs {r['amount']:>5}  {r['category']} / {r['mood']}")


# --------------------------------------------------------------------------------------
# API
# --------------------------------------------------------------------------------------
def http(method, url, body=None, token=None):
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            status, raw = resp.status, resp.read().decode(errors="replace")
    except urllib.error.HTTPError as e:
        status, raw = e.code, e.read().decode(errors="replace")
    except urllib.error.URLError as e:
        raise SystemExit(f"Cannot reach {url}: {e.reason}")
    try:
        return status, json.loads(raw) if raw.strip() else {}
    except ValueError:
        return status, {"raw": raw[:300]}


def dig(d, keys):
    """Find the first of `keys` at the top level or one level down (data / transaction)."""
    if not isinstance(d, dict):
        return None
    for scope in (d, d.get("data"), d.get("transaction")):
        if isinstance(scope, dict):
            for k in keys:
                if scope.get(k) is not None:
                    return scope[k]
    return None


def seed_via_api(api, email, password, payloads):
    api = api.rstrip("/")
    status, resp = http("POST", f"{api}/auth/login", {"email": email, "password": password})
    token = dig(resp, ["token", "access_token", "accessToken", "jwt"])
    if status >= 300 or not token:
        raise SystemExit(f"Login failed ({status}): {resp}")
    print(f"Logged in as {email}. Inserting {len(payloads)} transactions...")

    created, failed_inserts, unsaved = 0, [], []
    reflection_ok = True
    for i, (body, reflection) in enumerate(payloads, 1):
        status, resp = http("POST", f"{api}/transactions", body, token)
        tid = dig(resp, ["id", "_id", "transaction_id"])
        if status >= 300 or tid is None:
            if status == 401:
                raise SystemExit("Got 401 while inserting - token rejected.")
            failed_inserts.append((body, status, resp))
            print(f"  ! row {i} failed ({status}): {resp}")
            continue
        created += 1
        if reflection:
            if reflection_ok:
                status, resp = http("PATCH", f"{api}/transactions/{tid}/reflection",
                                    {"reflection": reflection}, token)
                if status in (404, 405, 501):
                    reflection_ok = False
                    unsaved.append((tid, body, reflection))
                elif status >= 300:
                    print(f"  ! reflection for {tid} failed ({status}): {resp}")
                    unsaved.append((tid, body, reflection))
            else:
                unsaved.append((tid, body, reflection))
        if i % 10 == 0:
            print(f"  {i}/{len(payloads)}")

    print(f"\nInserted {created}/{len(payloads)} transactions.")
    if failed_inserts:
        print(f"{len(failed_inserts)} inserts failed (see ! lines above).")
    if unsaved:
        print(f"\n{len(unsaved)} reflections could NOT be saved:")
        for tid, body, refl in unsaved:
            print(f"  id={tid}  {body['date_time']}  Rs {body['amount']}  "
                  f"{body['category']} / {body['mood']}  ->  {refl}")
        if not reflection_ok:
            print("\nPATCH /transactions/{id}/reflection returned 404/405/501: the endpoint "
                  "isn't there yet. B9 is needed before Patterns, the nudge and the coach "
                  "will have reflection data.")
    else:
        print("All reflections saved.")
    print("\nNote: there is no delete endpoint, so re-running on this account duplicates "
          "the rows. Use a fresh demo account.")


# --------------------------------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser(description="Seed a demo account with realistic transactions.")
    ap.add_argument("--email")
    ap.add_argument("--password", default=os.environ.get("DEMO_PASSWORD"))
    ap.add_argument("--out", help="write the rows to this JSON file (no API calls unless --email is given)")
    ap.add_argument("--weeks", type=int, default=3)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--api", default=os.environ.get("FINE_API"), help="API base URL (default: $FINE_API)")
    ap.add_argument("--app-src", default=str(Path(__file__).resolve().parents[2]
                                              / "client/src/screens/LogScreen.jsx"))
    args = ap.parse_args()

    use_api = bool(args.email)
    if not use_api and not args.out:
        ap.error("give --email and --password to seed an account, or --out seed.json to write a file")
    if use_api and not args.password:
        ap.error("--password is required with --email")
    if use_api and not args.api:
        ap.error("set FINE_API or pass --api")
    if args.weeks < 1:
        ap.error("--weeks must be >= 1")

    cat_map, mood_map = resolve_vocab(args.app_src)
    rng = random.Random(args.seed)
    now = datetime.now(TZ).replace(second=0, microsecond=0)

    rows = generate(args.weeks, rng, now)
    validate(rows, args.weeks, now)

    out_rows = []
    for r in rows:
        o = {"amount": r["amount"], "category": cat_map[r["category"]], "mood": mood_map[r["mood"]]}
        if r["note"]:
            o["note"] = r["note"]
        o["date_time"] = r["dt"].isoformat()
        o["reflection"] = r["reflection"]
        out_rows.append(o)

    if args.out:
        Path(args.out).write_text(json.dumps(out_rows, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"Wrote {len(out_rows)} rows to {args.out}")

    summarize(rows, args.weeks, now)

    if use_api:
        print()
        payloads = [({k: v for k, v in o.items() if k != "reflection"}, o["reflection"]) for o in out_rows]
        seed_via_api(args.api, args.email, args.password, payloads)


if __name__ == "__main__":
    main()
