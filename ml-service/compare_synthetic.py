"""Compare v1 and the v2 candidate on SYNTHETIC data. Output is not real accuracy.

The synthetic generator (datasets/synthetic) plants the patterns itself: payday
x1.12, weekly shape, per-menu trend, closures, ~4 % stockouts and noise. Winning
here only shows that a model CAN pick up a pattern that is known to exist; it is
not evidence that v2 is better on real restaurant sales.

Each day is replayed with the normal walk-forward backtest (history strictly
before the date) and scored on open, non-stockout days, exactly like the app's
backtest. On those days the recorded sales equal the true demand in the label
file, so no separate "true demand" score is needed.

Usage:  python compare_synthetic.py [--days 240] [--test-days 120] [--seeds 2026,7,99]
"""
import argparse
import sys
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "datasets" / "synthetic"))

from backtest import backtest  # noqa: E402
from generate_sales import generate, is_payday_window  # noqa: E402

MODELS = ("baseline", "randomForest", "selected", "candidateV2")
NAMES = {"baseline": "v1 rata-rata hari sejenis", "randomForest": "v1 Random Forest",
         "selected": "v1 strategi KitchenFlow", "candidateV2": "v2 kandidat"}
CONDITION = {"normal": (False, False), "stockout": (False, True), "tutup": (True, False)}


def to_sales(rows):
    sales = []
    for r in rows:
        closed, stockout = CONDITION[r["kondisi"]]
        sales.append({"menuId": r["menu_id"], "businessDate": r["tanggal"], "quantity": r["porsi"],
                      "closed": closed, "stockout": stockout})
    return sales


def mae(pairs):
    return round(sum(abs(p - a) for p, a in pairs) / len(pairs), 2) if pairs else None


def wape(pairs):
    total = sum(a for _, a in pairs)
    return round(sum(abs(p - a) for p, a in pairs) / total * 100, 1) if total else None


def run(seed, days, test_days, end):
    menu_ids = [1, 2, 3, 4]
    rows, _truth = generate(menu_ids, end, days, seed)
    start = end - timedelta(days=test_days - 1)
    report = backtest({
        "startDate": start.isoformat(), "endDate": end.isoformat(),
        "menus": [{"id": m, "name": f"Menu {m}"} for m in menu_ids], "sales": to_sales(rows),
    })
    scored = [(menu["menuId"], day) for menu in report["menus"] for day in menu["days"] if day["status"] == "SCORED"]
    result = {"scored": len(scored)}
    for name in MODELS:
        sold = [(day[name], day["actual"]) for _, day in scored]
        payday = [(day[name], day["actual"]) for _, day in scored if is_payday_window(date.fromisoformat(day["date"]))]
        other = [(day[name], day["actual"]) for _, day in scored if not is_payday_window(date.fromisoformat(day["date"]))]
        result[name] = {"mae": mae(sold), "wape": wape(sold),
                        "maePayday": mae(payday), "maeOther": mae(other),
                        "bias": round(sum(p - a for p, a in sold) / len(sold), 2) if sold else None}
    return result


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--days", type=int, default=240)
    parser.add_argument("--test-days", type=int, default=120)
    parser.add_argument("--seeds", default="2026,7,99")
    parser.add_argument("--end", default="2026-11-30")
    args = parser.parse_args(argv)
    end = date.fromisoformat(args.end)
    print("DATA SINTETIS - bukan akurasi nyata. Pola gajian x1,12 ditanam oleh generator.")
    print(f"{args.days} hari x 4 menu, diuji {args.test_days} hari terakhir s.d. {end}, walk-forward.\n")
    header = f"{'seed':>5}  {'model':<26}{'MAE':>6}{'WAPE%':>7}{'MAE gajian':>11}{'MAE lain':>9}{'bias':>7}"
    print(header)
    for seed in (int(s) for s in args.seeds.split(",")):
        result = run(seed, args.days, args.test_days, end)
        for name in MODELS:
            s = result[name]
            print(f"{seed:>5}  {NAMES[name]:<26}{s['mae']:>6}{s['wape']:>7}"
                  f"{s['maePayday']:>11}{s['maeOther']:>9}{s['bias']:>7}")
        print(f"{'':>5}  ({result['scored']} pasangan menu-tanggal dinilai)\n")


if __name__ == "__main__":
    main()
