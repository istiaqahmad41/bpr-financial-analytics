"""Summarize monthly financial data and produce a simple linear forecast."""

import argparse
import csv
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_INPUT = ROOT / "data" / "financial_data.csv"
EXPENSE_FIELDS = ("cogs", "payroll", "rent", "marketing", "software", "other_expenses")


def read_records(path):
    with Path(path).open(newline="", encoding="utf-8-sig") as file:
        reader = csv.DictReader(file)
        required = {"date", "revenue", *EXPENSE_FIELDS}
        missing = required.difference(reader.fieldnames or [])
        if missing:
            raise ValueError(f"CSV is missing required columns: {', '.join(sorted(missing))}")
        records = []
        for line_number, row in enumerate(reader, start=2):
            try:
                record = {"date": row["date"]}
                record.update({field: float(row[field]) for field in required if field != "date"})
            except (TypeError, ValueError) as error:
                raise ValueError(f"Invalid numeric value on CSV row {line_number}") from error
            if any(value < 0 for key, value in record.items() if key != "date"):
                raise ValueError(f"Negative financial value on CSV row {line_number}")
            record["expenses"] = sum(record[field] for field in EXPENSE_FIELDS)
            record["profit"] = record["revenue"] - record["expenses"]
            record["margin"] = record["profit"] / record["revenue"] if record["revenue"] else 0.0
            records.append(record)
    if not records:
        raise ValueError("CSV contains no monthly records")
    return sorted(records, key=lambda record: record["date"])


def linear_forecast(values, horizon):
    if not values:
        raise ValueError("At least one observation is required for forecasting")
    sample = values[-12:]
    count = len(sample)
    x_mean = (count - 1) / 2
    y_mean = sum(sample) / count
    denominator = sum((index - x_mean) ** 2 for index in range(count))
    slope = (
        sum((index - x_mean) * (value - y_mean) for index, value in enumerate(sample)) / denominator
        if denominator
        else 0.0
    )
    return [max(0.0, y_mean + slope * (count + index - x_mean)) for index in range(horizon)]


def summarize(records, horizon=3):
    revenue = sum(record["revenue"] for record in records)
    expenses = sum(record["expenses"] for record in records)
    profit = revenue - expenses
    categories = {
        field: sum(record[field] for record in records)
        for field in EXPENSE_FIELDS
    }
    revenue_projection = linear_forecast([record["revenue"] for record in records], horizon)
    profit_projection = linear_forecast([record["profit"] for record in records], horizon)
    return {
        "period": {"start": records[0]["date"], "end": records[-1]["date"], "months": len(records)},
        "revenue": round(revenue, 2),
        "expenses": round(expenses, 2),
        "net_profit": round(profit, 2),
        "net_profit_margin": round(profit / revenue, 4) if revenue else 0.0,
        "expense_categories": {key: round(value, 2) for key, value in categories.items()},
        "forecast": {
            "horizon_months": horizon,
            "revenue_total": round(sum(revenue_projection), 2),
            "net_profit_total": round(sum(profit_projection), 2),
            "monthly_revenue": [round(value, 2) for value in revenue_projection],
            "monthly_net_profit": [round(value, 2) for value in profit_projection],
            "method": "ordinary least-squares linear trend on up to the latest 12 monthly observations",
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=DEFAULT_INPUT, help="Monthly financial CSV")
    parser.add_argument("--horizon", type=int, default=3, help="Forecast horizon in months (1-36)")
    args = parser.parse_args()
    if not 1 <= args.horizon <= 36:
        parser.error("--horizon must be between 1 and 36")
    print(json.dumps(summarize(read_records(args.input), args.horizon), indent=2))


if __name__ == "__main__":
    main()
