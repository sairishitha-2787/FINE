"""Basic fraud-risk check for FINE transactions, with Pandas and NumPy.

A rules-based score, not a model: each rule adds points and a plain reason.

| Rule        | Points | Flags a spend when...                                              |
|-------------|--------|--------------------------------------------------------------------|
| big_amount  | 40     | it is at least 2.5x this user's usual high (90th percentile) for   |
|             |        | the category, judged against 5 or more other spends there          |
| burst       | 30     | 3 or more spends land within 10 minutes                            |
| duplicate   | 25     | the same amount in the same category repeats within 30 minutes     |
| odd_hour    | 25     | it happens between 1:00 and 4:59 AM local time                     |

Score = sum of points, capped at 100. Level: high >= 50, medium >= 25, else low.

Usage:
    python data/scripts/fraud_check.py seed.json          # rows from seed_demo.py --out
    python data/scripts/fraud_check.py seed.json --all    # every row, not just flagged ones

In code:
    from fraud_check import score_transactions
    scored = score_transactions(pd.DataFrame(transactions))
"""

from __future__ import annotations

import argparse
import json
import sys

import numpy as np
import pandas as pd

TZ = "Asia/Kolkata"

POINTS = {"big_amount": 40, "burst": 30, "duplicate": 25, "odd_hour": 25}
BURST_WINDOW = pd.Timedelta(minutes=10)
BURST_MIN = 3
DUPLICATE_WINDOW = pd.Timedelta(minutes=30)
ODD_HOURS = range(1, 5)          # 1:00 to 4:59 AM
OUTLIER_RATIO = 2.5              # at least 2.5x the category's usual high
OUTLIER_QUANTILE = 0.9           # "usual high" = 90th percentile of the other spends
OUTLIER_MIN_HISTORY = 5          # need this many other spends in the category to judge


def _local_times(df: pd.DataFrame) -> pd.Series:
    ts = pd.to_datetime(df["date_time"], utc=True, format="ISO8601")
    return ts.dt.tz_convert(TZ)


def _big_amount(df: pd.DataFrame) -> tuple[pd.Series, pd.Series]:
    """Per category, compare each spend with the user's usual high for that category.

    A percentile copes with categories that mix small and large spends (delivery
    and dinners out both sit in Food & Dining), where a median-based test would
    flag every dinner. Returns the flags and amount / median, for the reason text."""
    flags = pd.Series(False, index=df.index)
    ratio = pd.Series(np.nan, index=df.index)
    for _, group in df.groupby("category"):
        if len(group) <= OUTLIER_MIN_HISTORY:
            continue
        amounts = group["amount"].to_numpy(dtype=float)
        for pos, idx in enumerate(group.index):
            others = np.delete(amounts, pos)  # judge each spend against the rest
            usual_high = np.quantile(others, OUTLIER_QUANTILE)
            ratio[idx] = amounts[pos] / np.median(others)
            flags[idx] = amounts[pos] >= OUTLIER_RATIO * usual_high
    return flags, ratio


def _burst(times: pd.Series) -> pd.Series:
    """True for every spend in a run of BURST_MIN or more within BURST_WINDOW."""
    order = times.sort_values()
    t = order.to_numpy(dtype="datetime64[ns]")
    flags = np.zeros(len(t), dtype=bool)
    starts = np.searchsorted(t, t - BURST_WINDOW.to_timedelta64(), side="left")
    for end, start in enumerate(starts):
        if end - start + 1 >= BURST_MIN:
            flags[start:end + 1] = True
    return pd.Series(flags, index=order.index).reindex(times.index)


def _duplicate(df: pd.DataFrame, times: pd.Series) -> pd.Series:
    """True when another spend has the same amount and category within the window."""
    flags = pd.Series(False, index=df.index)
    keyed = df.assign(_t=times, _amt=df["amount"].round(2))
    for _, group in keyed.groupby(["category", "_amt"]):
        if len(group) < 2:
            continue
        g = group.sort_values("_t")
        gaps = g["_t"].diff()
        close = gaps <= DUPLICATE_WINDOW
        flags[g.index[close]] = True
        flags[g.index[close.shift(-1, fill_value=False)]] = True
    return flags


def score_transactions(df: pd.DataFrame) -> pd.DataFrame:
    """Return a copy of `df` with risk_score, risk_level and risk_reasons columns.

    `df` needs amount, category and date_time (ISO 8601; Z, +00:00 and +05:30 all work).
    """
    if df.empty:
        return df.assign(risk_score=pd.Series(dtype=int), risk_level=pd.Series(dtype=str),
                         risk_reasons=pd.Series(dtype=object))

    out = df.copy()
    out["amount"] = pd.to_numeric(out["amount"])
    times = _local_times(out)

    big, ratio = _big_amount(out)
    rules = pd.DataFrame({
        "big_amount": big,
        "burst": _burst(times),
        "duplicate": _duplicate(out, times),
        "odd_hour": times.dt.hour.isin(ODD_HOURS),
    })

    out["risk_score"] = (rules * pd.Series(POINTS)).sum(axis=1).clip(upper=100).astype(int)
    out["risk_level"] = np.select([out["risk_score"] >= 50, out["risk_score"] >= 25],
                                  ["high", "medium"], default="low")

    def reasons(i):
        r = []
        if rules.at[i, "big_amount"]:
            r.append(f"{ratio[i]:.0f}x your usual {out.at[i, 'category']} spend")
        if rules.at[i, "burst"]:
            r.append("one of 3+ spends within 10 minutes")
        if rules.at[i, "duplicate"]:
            r.append("same amount repeated within 30 minutes")
        if rules.at[i, "odd_hour"]:
            r.append(f"at {times[i].strftime('%I:%M %p').lstrip('0')}")
        return r

    out["risk_reasons"] = [reasons(i) for i in out.index]
    return out


def main(argv: list[str] | None = None) -> None:
    p = argparse.ArgumentParser(description="Score FINE transactions for basic fraud risk.")
    p.add_argument("path", help="JSON file: a list of rows, or {'transactions': [...]}")
    p.add_argument("--all", action="store_true", help="show every row, not just flagged ones")
    args = p.parse_args(argv)

    with open(args.path) as f:
        data = json.load(f)
    rows = data.get("transactions", data) if isinstance(data, dict) else data
    scored = score_transactions(pd.DataFrame(rows))
    shown = scored if args.all else scored[scored["risk_score"] > 0]
    shown = shown.sort_values(["risk_score", "date_time"], ascending=[False, True])

    if shown.empty:
        print("No risky spends found.")
        return
    for _, r in shown.iterrows():
        print(f"{r['risk_level']:<6} {r['risk_score']:>3}  Rs {r['amount']:>9,.2f}  {r['category']:<14} "
              f"{r['date_time'][:16]}  {'; '.join(r['risk_reasons'])}")
    counts = scored["risk_level"].value_counts()
    print(f"\n{len(scored)} spends: {counts.get('high', 0)} high, {counts.get('medium', 0)} medium risk")


if __name__ == "__main__":
    sys.exit(main())
