# FINE data scripts

Python 3.10+. Install once: `pip install -r data/requirements.txt` (NumPy, Pandas, pytest).

## Demo data (`scripts/seed_demo.py`, tracker A2)

Makes 3 weeks of synthetic spending with clear patterns: stressed weekday-night
shopping that's regretted 3 times in 4, happy weekend dinners that are worth it,
tired late deliveries, bored entertainment, calm weekend groceries, plus transport,
bills and health. The last 7 days spend about 15% less on stressed shopping than
the 7 before, and 3-4 recent spends are left unanswered for the Home check-in card.

```
python data/scripts/seed_demo.py --out seed.json             # write rows to a file
FINE_API=http://127.0.0.1:8000 python data/scripts/seed_demo.py --email demo@example.com --password ...
```

Uploading posts every row, then sets reflections. There's no delete endpoint, so
use a fresh demo account each time. `--seed` changes the rows, `--weeks` the span,
and `--no-risk` leaves out the planted risky rows below.

## Fraud-risk check (`scripts/fraud_check.py`)

A rules-based score with Pandas and NumPy, on synthetic data only:

| Rule       | Points | Flags a spend when...                                            |
|------------|--------|------------------------------------------------------------------|
| big_amount | 40     | it's 2.5x or more the user's usual high (90th percentile) for the category |
| burst      | 30     | 3 or more spends land within 10 minutes                          |
| duplicate  | 25     | the same amount in the same category repeats within 30 minutes   |
| odd_hour   | 25     | it happens between 1:00 and 4:59 AM India time                   |

Score is capped at 100: high from 50, medium from 25. The seed data plants a
3 AM order, three orders within 5 minutes (two with the same amount) and one
₹9,999 purchase; the check flags those and nothing else.

```
python data/scripts/seed_demo.py --out seed.json
python data/scripts/fraud_check.py seed.json
```

## Tests

```
python -m pytest data/tests
```
