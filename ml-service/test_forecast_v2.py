import copy
import unittest
from datetime import date, timedelta

import forecast_v2
from backtest import backtest
from holidays_id import COVERED_YEARS, CUTI_BERSAMA, LIBUR_NASIONAL, is_day_off
from test_backtest import fixture


def history(days, quantity, end=date(2026, 11, 24)):
    """`days` open, non-stockout rows ending the day before `end`; quantity(day, index)."""
    start = end - timedelta(days=days)
    return [{
        "menuId": 1, "businessDate": (start + timedelta(days=i)).isoformat(),
        "quantity": quantity(start + timedelta(days=i), i), "closed": False, "stockout": False,
    } for i in range(days)]


class HolidayListTests(unittest.TestCase):
    def test_counts_match_the_skb(self):
        # SKB 2026: 17 hari libur nasional + 8 cuti bersama; SKB 2027: 18 + 8.
        for year, libur, cuti in ((2026, 17, 8), (2027, 18, 8)):
            self.assertEqual(sum(d.startswith(str(year)) for d in LIBUR_NASIONAL), libur)
            self.assertEqual(sum(d.startswith(str(year)) for d in CUTI_BERSAMA), cuti)
        self.assertEqual(COVERED_YEARS, (2026, 2027))
        self.assertFalse(LIBUR_NASIONAL & CUTI_BERSAMA)

    def test_known_dates(self):
        self.assertTrue(is_day_off(date(2026, 3, 21)))   # Idul Fitri 1447 H
        self.assertTrue(is_day_off(date(2026, 3, 23)))   # cuti bersama Idul Fitri
        self.assertTrue(is_day_off(date(2027, 3, 10)))   # Idul Fitri 1448 H
        self.assertTrue(is_day_off(date(2027, 12, 26)))  # Isra Mikraj 1449 H
        self.assertFalse(is_day_off(date(2026, 12, 7)))


class CandidateModelTests(unittest.TestCase):
    def test_calendar_features(self):
        rows = history(42, lambda d, i: 10)
        f = forecast_v2.features_v2(date(2026, 12, 24), rows)  # cuti bersama, eve of Natal
        self.assertEqual(f[3:6], [0, 1, 1])
        f = forecast_v2.features_v2(date(2026, 12, 1), rows)   # payday window, ordinary day
        self.assertEqual(f[3:6], [1, 0, 0])

    def test_learns_a_payday_uplift(self):
        rows = history(84, lambda d, i: 52 if forecast_v2.is_payday_window(d) else 40)
        self.assertGreaterEqual(forecast_v2.predict(rows, date(2026, 11, 25)), 50)
        self.assertLessEqual(forecast_v2.predict(rows, date(2026, 12, 2)), 42)

    def test_zero_history_stays_zero(self):
        self.assertEqual(forecast_v2.predict(history(42, lambda d, i: 0), date(2026, 11, 24)), 0)


class BacktestCandidateTests(unittest.TestCase):
    def test_report_adds_v2_without_changing_v1(self):
        report = backtest(fixture())
        self.assertEqual((report["protocol"], report["modelVersion"]), ("walk-forward-v1", "daily-sales-v1"))
        self.assertEqual(report["candidates"], {"candidateV2": "daily-sales-v2-candidate"})
        self.assertIn("candidateV2", report["summary"]["scores"])
        for day in report["menus"][0]["days"]:
            self.assertIsInstance(day["candidateV2"], int)

    def test_v2_never_sees_the_target_or_later_days(self):
        original = fixture()
        expected = backtest(original)["menus"][0]["days"][0]["candidateV2"]
        changed = copy.deepcopy(original)
        for row in changed["sales"]:
            if row["businessDate"] >= original["startDate"]:
                row["quantity"] = 99999
        self.assertEqual(backtest(changed)["menus"][0]["days"][0]["candidateV2"], expected)

    def test_no_v2_score_without_scored_days(self):
        payload = fixture()
        payload["sales"] = payload["sales"][-15:]
        self.assertIsNone(backtest(payload)["summary"]["scores"])
