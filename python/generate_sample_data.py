"""Generate a deterministic 36-month synthetic financial dataset."""

import csv
import math
from datetime import date
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "data" / "financial_data.csv"
FIELDS = ["date", "revenue", "cogs", "payroll", "rent", "marketing", "software", "other_expenses"]


def build_monthly_data():
    rows = []
    for index in range(36):
        year = 2023 + index // 12
        month = index % 12 + 1
        seasonal = 1 + 0.075 * math.sin((month - 1) / 12 * 2 * math.pi - 0.9)
        revenue = round((92000 + index * 2050) * seasonal + 1400 * math.sin(index * 1.37), 2)
        cogs_rate = 0.365 - min(index, 30) * 0.00055
        cogs = round(revenue * cogs_rate, 2)
        payroll = round(23800 + index * 330 + 650 * math.sin(index * 0.51), 2)
        rent = 6800.00 if month < 7 else 7050.00
        marketing = round(revenue * (0.058 + 0.008 * (month in (3, 9, 11))), 2)
        software = round(2350 + index * 24, 2)
        other_expenses = round(4100 + 420 * math.sin(index * 0.88) + (1250 if month in (4, 10) else 0), 2)
        rows.append({
            "date": date(year, month, 1).strftime("%Y-%m"),
            "revenue": f"{revenue:.2f}",
            "cogs": f"{cogs:.2f}",
            "payroll": f"{payroll:.2f}",
            "rent": f"{rent:.2f}",
            "marketing": f"{marketing:.2f}",
            "software": f"{software:.2f}",
            "other_expenses": f"{other_expenses:.2f}",
        })
    return rows


def main():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(build_monthly_data())
    print(f"Wrote {len(build_monthly_data())} months to {OUTPUT}")


if __name__ == "__main__":
    main()
