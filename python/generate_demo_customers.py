"""Generate a reproducible CSV of fictional customer records for the demo."""

import csv
import random
from datetime import date, timedelta
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "data" / "customer_data.csv"
FIRST_NAMES = [
    "Avery", "Jordan", "Riley", "Morgan", "Taylor", "Casey", "Quinn", "Cameron",
    "Reese", "Parker", "Rowan", "Skyler", "Emerson", "Finley", "Dakota", "Harper",
    "Logan", "Sawyer", "Elliot", "Sage", "Alex", "Blake", "Drew", "Jamie",
    "Kendall", "Payton", "Remy", "Robin", "Shiloh", "Tatum", "Adrian", "Bailey",
    "Charlie", "Devon", "Ellis", "Frankie", "Hayden", "Jules", "Kai", "Lane",
]
LAST_NAMES = [
    "Morgan", "Bennett", "Rivera", "Carter", "Patel", "Brooks", "Kim", "Hayes",
    "Foster", "Reed", "Perry", "Bailey", "Ross", "Price", "Ward", "Cooper",
    "Hughes", "Flores", "Powell", "Long", "Gray", "Bell", "Diaz", "Cole",
    "Murray", "James", "Turner", "Evans", "Wells", "Young", "Stone", "Green",
    "Hill", "Scott", "Adams", "Cook", "Baker", "Wood", "Sims", "Kelly",
]
SEGMENTS = ["Enterprise", "Mid-market", "Small business"]
STATUSES = ["Active", "At risk", "Prospect"]
FIELDS = ["customer_name", "email", "segment", "lifetime_value", "last_activity", "status"]


def build_customers():
    rng = random.Random(20261212)
    names = rng.sample(
        [(first, last) for first in FIRST_NAMES for last in LAST_NAMES],
        100,
    )
    start_date = date(2026, 1, 1)
    date_span = (date(2026, 12, 11) - start_date).days
    customers = []
    for index, (first, last) in enumerate(names, start=1):
        customers.append({
            "customer_name": f"{first} {last}",
            "email": f"{first.lower()}.{last.lower()}.{index:03d}@customers.example",
            "segment": rng.choice(SEGMENTS),
            "lifetime_value": f"{rng.uniform(2500, 250000):.2f}",
            "last_activity": (start_date + timedelta(days=rng.randrange(date_span + 1))).isoformat(),
            "status": rng.choices(STATUSES, weights=[7, 2, 1])[0],
        })
    return customers


def main():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(build_customers())
    print(f"Wrote 100 fictional customer records to {OUTPUT}")


if __name__ == "__main__":
    main()
