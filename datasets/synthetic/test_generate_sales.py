import csv
import tempfile
import unittest
from datetime import date
from pathlib import Path
from statistics import mean

from generate_sales import CONDITIONS, IMPORT_ROW_LIMIT, generate, write_dataset

END = date(2026, 12, 4)


class SyntheticSalesTest(unittest.TestCase):
    def test_same_seed_gives_identical_data(self):
        self.assertEqual(generate([1, 2], END, 60, seed=7), generate([1, 2], END, 60, seed=7))
        self.assertNotEqual(generate([1, 2], END, 60, seed=7)[0], generate([1, 2], END, 60, seed=8)[0])

    def test_rows_match_the_import_format(self):
        rows, _ = generate([1, 2, 3, 4], END, 30, seed=1)
        self.assertEqual(len(rows), 120)
        for row in rows:
            self.assertEqual(list(row), ["menu_id", "tanggal", "porsi", "kondisi"])
            self.assertIn(row["kondisi"], CONDITIONS)
            self.assertGreaterEqual(row["porsi"], 0)
            date.fromisoformat(row["tanggal"])
        self.assertEqual(rows[-1]["tanggal"], "2026-12-04")
        self.assertEqual(rows[0]["tanggal"], "2026-11-05")

    def test_labels_explain_every_row(self):
        rows, truth = generate([1, 2, 3, 4], END, 365, seed=3)
        self.assertEqual(len(rows), len(truth))
        for sold, label in zip(rows, truth):
            self.assertEqual(label["sumber"], "SINTETIS")
            self.assertEqual(sold["porsi"], label["porsi_tercatat"])
            if label["kondisi"] == "tutup":
                self.assertEqual((sold["porsi"], label["permintaan_sebenarnya"]), (0, 0))
            elif label["kondisi"] == "stockout":
                self.assertLess(sold["porsi"], label["permintaan_sebenarnya"])
            else:
                self.assertEqual(sold["porsi"], label["permintaan_sebenarnya"])
        conditions = {r["kondisi"] for r in rows}
        self.assertEqual(conditions, set(CONDITIONS), "a year should include closures and stockouts")
        closed = {r["tanggal"] for r in rows if r["kondisi"] == "tutup"}
        self.assertIn("2026-08-17", closed)

    def test_weekend_and_payday_patterns_are_present(self):
        _, truth = generate([1], END, 364, seed=11)
        open_days = [t for t in truth if t["kondisi"] != "tutup"]
        weekend = mean(t["permintaan_sebenarnya"] for t in open_days if date.fromisoformat(t["tanggal"]).weekday() >= 5)
        weekday = mean(t["permintaan_sebenarnya"] for t in open_days if date.fromisoformat(t["tanggal"]).weekday() < 4)
        self.assertGreater(weekend, weekday * 1.15)
        self.assertTrue(all(t["efek_gajian"] > 1 for t in truth if date.fromisoformat(t["tanggal"]).day >= 25))

    def test_files_respect_the_import_limit(self):
        rows, truth = generate([1, 2, 3, 4], END, 300, seed=5)  # 1,200 rows -> two import files
        with tempfile.TemporaryDirectory() as tmp:
            paths = write_dataset(Path(tmp), "uji", rows, truth)
            names = [p.name for p in paths]
            self.assertEqual(names, ["sintetis-uji-bagian1.csv", "sintetis-uji-bagian2.csv", "sintetis-uji.truth.csv"])
            for path in paths[:-1]:
                with path.open(encoding="utf-8") as handle:
                    data = list(csv.DictReader(handle))
                self.assertLessEqual(len(data), IMPORT_ROW_LIMIT)
                self.assertEqual(list(data[0]), ["menu_id", "tanggal", "porsi", "kondisi"])

    def test_invalid_input_is_rejected(self):
        with self.assertRaises(ValueError):
            generate([1], END, 0, seed=1)
        with self.assertRaises(ValueError):
            generate([], END, 10, seed=1)


if __name__ == "__main__":
    unittest.main()
