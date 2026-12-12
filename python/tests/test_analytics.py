import sys
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from analytics import linear_forecast, summarize


class AnalyticsTests(unittest.TestCase):
    def test_linear_forecast_projects_next_observations(self):
        self.assertEqual(linear_forecast([2.0, 4.0, 6.0], 2), [8.0, 10.0])

    def test_summary_calculates_profit_and_margin(self):
        records = [
            {
                "date": "2025-01",
                "revenue": 100.0,
                "cogs": 30.0,
                "payroll": 20.0,
                "rent": 10.0,
                "marketing": 5.0,
                "software": 3.0,
                "other_expenses": 2.0,
                "expenses": 70.0,
                "profit": 30.0,
                "margin": 0.3,
            }
        ]
        result = summarize(records, horizon=1)
        self.assertEqual(result["revenue"], 100.0)
        self.assertEqual(result["expenses"], 70.0)
        self.assertEqual(result["net_profit"], 30.0)
        self.assertEqual(result["net_profit_margin"], 0.3)

    def test_forecast_requires_observations(self):
        with self.assertRaises(ValueError):
            linear_forecast([], 3)


if __name__ == "__main__":
    unittest.main()
