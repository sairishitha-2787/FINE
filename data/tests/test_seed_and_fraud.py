"""Tests for data/scripts/seed_demo.py and data/scripts/fraud_check.py.

Run from the repo root: python -m pytest data/tests
"""

import os
import sys
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pandas as pd
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts"))

from fine_constants import CATEGORIES, DISCRETIONARY, MOODS, REFLECTIONS  # noqa: E402
from fraud_check import score_transactions  # noqa: E402
from seed_demo import generate  # noqa: E402

IST = ZoneInfo("Asia/Kolkata")
NOW = datetime(2026, 12, 16, 17, 0, tzinfo=IST)


def ts(r):
    return datetime.fromisoformat(r["date_time"])


@pytest.fixture(scope="module", params=[42, 1, 7])
def rows(request):
    return generate(weeks=3, seed=request.param, now=NOW)


def test_row_count_and_valid_values(rows):
    assert 55 <= len(rows) <= 70
    for r in rows:
        assert r["category"] in CATEGORIES
        assert r["mood"] in MOODS
        assert r["reflection"] in (None, *REFLECTIONS)
        assert r["amount"] > 0
        assert NOW - timedelta(days=21) <= ts(r) <= NOW
        assert ts(r).utcoffset() == timedelta(hours=5, minutes=30)


def test_same_seed_same_rows():
    assert generate(seed=3, now=NOW) == generate(seed=3, now=NOW)


def test_non_discretionary_rows_have_no_reflection(rows):
    for r in rows:
        if r["category"] in ("Transport", "Bills & Utilities", "Health"):
            assert r["reflection"] is None


def test_stressed_shopping_is_top_pair_and_mostly_regretted(rows):
    pairs = pd.DataFrame(rows).groupby(["mood", "category"]).size().sort_values(ascending=False)
    assert pairs.index[0] == ("Stressed", "Shopping")
    answered = [r for r in rows if r["mood"] == "Stressed" and r["category"] == "Shopping" and r["reflection"]]
    rate = sum(r["reflection"] == "regret" for r in answered) / len(answered)
    assert 0.65 <= rate <= 0.85


def test_happy_dining_is_mostly_worth_it(rows):
    answered = [r for r in rows if r["mood"] in ("Celebratory", "Happy")
                and r["category"] == "Food & Dining" and r["reflection"]]
    assert answered
    assert sum(r["reflection"] == "worth_it" for r in answered) / len(answered) >= 0.6


def test_last_week_stressed_shopping_is_about_15_percent_lower(rows):
    # The generator works in 7-day windows ending today, by the night a spend
    # belongs to (a 00:20 purchase counts for the evening before).
    today = NOW.date()

    def night(r):
        return (ts(r) - timedelta(hours=3)).date()

    def window_total(start_days_back):
        lo, hi = today - timedelta(days=start_days_back + 6), today - timedelta(days=start_days_back)
        return sum(r["amount"] for r in rows if r["tag"] == "stressed_shopping" and lo <= night(r) <= hi)

    recent, before = window_total(0), window_total(7)
    assert before > 0
    assert 0.75 <= recent / before <= 0.92


def test_check_in_card_has_three_or_four_rows(rows):
    open_rows = [r for r in rows if r["category"] in DISCRETIONARY and r["reflection"] is None
                 and timedelta(hours=24) <= NOW - ts(r) <= timedelta(hours=72)]
    assert 3 <= len(open_rows) <= 4


def test_planted_risky_rows_are_flagged_and_normal_rows_are_not(rows):
    scored = score_transactions(pd.DataFrame(rows))
    risky = scored[scored["tag"].str.startswith("risk")]
    normal = scored[~scored["tag"].str.startswith("risk")]
    assert (risky["risk_score"] >= 25).all()
    assert (normal["risk_score"] == 0).all()


# ─── fraud_check rules on hand-made rows ──────────────────────────────────────

def frame(*specs):
    """specs: (amount, category, 'YYYY-MM-DDTHH:MM' in IST)."""
    return pd.DataFrame([{"amount": a, "category": c, "date_time": f"{t}:00+05:30"} for a, c, t in specs])


def test_empty_frame():
    out = score_transactions(pd.DataFrame(columns=["amount", "category", "date_time"]))
    assert out.empty and "risk_score" in out


def test_big_amount_needs_history():
    few = frame((500, "Shopping", "2026-12-01T12:00"), (9000, "Shopping", "2026-12-02T12:00"))
    assert (score_transactions(few)["risk_score"] == 0).all()

    usual = [(a, "Shopping", f"2026-12-{d:02d}T12:00") for d, a in enumerate([800, 1200, 950, 1500, 1100, 1300], 1)]
    out = score_transactions(frame(*usual, (9000, "Shopping", "2026-12-10T12:00")))
    assert out.iloc[-1]["risk_level"] == "medium"
    assert "usual Shopping" in out.iloc[-1]["risk_reasons"][0]
    assert (out.iloc[:-1]["risk_score"] == 0).all()


def test_burst_and_duplicate():
    out = score_transactions(frame(
        (499, "Shopping", "2026-12-05T14:00"),
        (499, "Shopping", "2026-12-05T14:04"),
        (650, "Gifts", "2026-12-05T14:09"),
        (300, "Transport", "2026-12-05T18:00"),
    ))
    assert list(out["risk_score"]) == [55, 55, 30, 0]
    assert list(out["risk_level"]) == ["high", "high", "medium", "low"]


def test_odd_hour_uses_local_time():
    # 21:42 UTC is 3:12 AM in India; 06:00 UTC is 11:30 AM.
    out = score_transactions(pd.DataFrame([
        {"amount": 300, "category": "Food & Dining", "date_time": "2026-12-10T21:42:00Z"},
        {"amount": 300, "category": "Food & Dining", "date_time": "2026-12-11T06:00:00+00:00"},
    ]))
    assert list(out["risk_score"]) == [25, 0]
    assert out.iloc[0]["risk_reasons"] == ["at 3:12 AM"]


def test_every_rule_adds_up_and_score_stays_within_100():
    usual = [(a, "Shopping", f"2026-12-{d:02d}T12:00") for d, a in enumerate([800, 900, 1000, 1100, 1200, 1300], 1)]
    out = score_transactions(frame(*usual,
                                   (9000, "Shopping", "2026-12-10T02:00"),
                                   (400, "Gifts", "2026-12-10T02:03"),
                                   (400, "Gifts", "2026-12-10T02:05")))
    # big amount 40 + burst 30 + 1-5 AM 25 = 95; the duplicate pair gets 30 + 25 + 25 = 80
    assert list(out["risk_score"].iloc[-3:]) == [95, 80, 80]
    assert out["risk_score"].max() <= 100
