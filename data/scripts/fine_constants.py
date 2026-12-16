"""Names shared with the app. Keep in step with client/src/screens/LogScreen.jsx
(CATEGORIES, MOODS) and server/main.py (DISCRETIONARY_CATEGORIES, ALLOWED_REFLECTIONS)."""

CATEGORIES = [
    "Food & Dining", "Groceries", "Shopping", "Transport",
    "Bills & Utilities", "EMI & Loans", "Health", "Education",
    "Entertainment", "Travel", "Personal Care", "Gifts", "Other",
]

MOODS = [
    "Happy", "Stressed", "Anxious", "Bored", "Sad",
    "Excited", "Angry", "Calm", "Tired", "Celebratory",
]

# The check-in card's list: the server's discretionary set minus Other.
DISCRETIONARY = [
    "Food & Dining", "Shopping", "Entertainment", "Personal Care", "Gifts", "Groceries",
]

REFLECTIONS = ("worth_it", "neutral", "regret")

TZ = "Asia/Kolkata"
