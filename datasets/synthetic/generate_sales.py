"""Generate a labelled SYNTHETIC daily-sales dataset for KitchenFlow.

Everything produced here is invented. It exists to exercise the import flow,
the forecasting pipeline and model comparisons; it must never be presented as
real restaurant data or real accuracy.

Two files are written per run:
  sintetis-<name>.csv         -> import format: menu_id,tanggal,porsi,kondisi
  sintetis-<name>.truth.csv   -> the labels: true demand and every component

On a stockout day the recorded `porsi` is cut below the true demand, which is
exactly what real sales data hides. The truth file keeps the real demand so a
forecast can be scored against it.

Only the standard library is used, and the same seed always yields the same files.
"""

from __future__ import annotations

import argparse
import csv
import math
import random
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

GENERATOR_VERSION = "kitchenflow-synthetic-v1"
IMPORT_ROW_LIMIT = 1000  # Evan's CSV import accepts at most 1,000 rows per file.
CONDITIONS = ("normal", "stockout", "tutup")


@dataclass(frozen=True)
class MenuProfile:
    base: float  # average portions on a plain Monday-Thursday
    weekend: float  # multiplier for Saturday and Sunday
    friday: float  # multiplier for Friday
    trend_per_week: float  # relative growth per week, e.g. 0.01 = +1 %/week
    noise: float  # relative standard deviation of daily noise


# Profiles follow the order of --menus (the four seed menus by default).
DEFAULT_PROFILES = [
    MenuProfile(base=46, weekend=1.30, friday=1.15, trend_per_week=0.010, noise=0.10),  # Ayam geprek
    MenuProfile(base=38, weekend=1.20, friday=1.10, trend_per_week=0.000, noise=0.12),  # Nasi goreng
    MenuProfile(base=27, weekend=0.85, friday=1.00, trend_per_week=0.015, noise=0.14),  # Rice bowl (office lunch)
    MenuProfile(base=9, weekend=1.40, friday=1.20, trend_per_week=-0.005, noise=0.25),  # Mie goreng (small, noisy)
]

# Fixed-date closures (Indonesian national days the kitchen is assumed shut).
CLOSED_DAYS = {(1, 1), (8, 17), (12, 25)}
PAYDAY_UPLIFT = 1.12  # day 25 to day 1, when office workers just got paid
STOCKOUT_RATE = 0.04  # share of open menu-days that run out


def jakarta_yesterday() -> date:
    return (datetime.now(timezone(timedelta(hours=7))) - timedelta(days=1)).date()


def is_payday_window(day: date) -> bool:
    return day.day >= 25 or day.day == 1


def generate(menu_ids: list[int], end: date, days: int, seed: int,
             profiles: list[MenuProfile] | None = None):
    """Return (import_rows, truth_rows) for `days` days ending on `end` (inclusive)."""
    if days < 1:
        raise ValueError("days must be at least 1")
    if not menu_ids:
        raise ValueError("at least one menu id is required")
    profiles = profiles or DEFAULT_PROFILES
    rng = random.Random(seed)
    start = end - timedelta(days=days - 1)
    rows, truth = [], []
    for offset in range(days):
        day = start + timedelta(days=offset)
        closed = (day.month, day.day) in CLOSED_DAYS
        for index, menu_id in enumerate(menu_ids):
            p = profiles[index % len(profiles)]
            weekday = p.weekend if day.weekday() >= 5 else p.friday if day.weekday() == 4 else 1.0
            payday = PAYDAY_UPLIFT if is_payday_window(day) else 1.0
            trend = (1 + p.trend_per_week) ** (offset / 7)
            expected = p.base * weekday * payday * trend
            noise = max(0.2, rng.gauss(1.0, p.noise))  # always drawn: keeps runs aligned
            true_demand = 0 if closed else max(0, round(expected * noise))
            stockout = (not closed and true_demand > 0 and rng.random() < STOCKOUT_RATE)
            if closed:
                sold, condition, event = 0, "tutup", "hari_libur"
            elif stockout:
                # Ran out partway through the day: sales stop at 50-90 % of demand.
                sold = math.floor(true_demand * rng.uniform(0.5, 0.9))
                condition, event = "stockout", "kehabisan_stok"
            else:
                sold, condition, event = true_demand, "normal", ""
            iso = day.isoformat()
            rows.append({"menu_id": menu_id, "tanggal": iso, "porsi": sold, "kondisi": condition})
            truth.append({
                "menu_id": menu_id, "tanggal": iso, "porsi_tercatat": sold, "kondisi": condition,
                "permintaan_sebenarnya": true_demand, "rata_rata_dasar": p.base,
                "efek_hari": weekday, "efek_gajian": payday, "efek_tren": round(trend, 4),
                "nilai_harapan": round(0 if closed else expected, 2), "peristiwa": event,
                "sumber": "SINTETIS", "generator": GENERATOR_VERSION, "seed": seed,
            })
    return rows, truth


def chunks(rows: list[dict], size: int = IMPORT_ROW_LIMIT):
    return [rows[i:i + size] for i in range(0, len(rows), size)] or [[]]


def write_csv(path: Path, rows: list[dict], fields: list[str]) -> None:
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def write_dataset(out_dir: Path, name: str, rows: list[dict], truth: list[dict]) -> list[Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    parts = chunks(rows)
    written = []
    for number, part in enumerate(parts, start=1):
        suffix = "" if len(parts) == 1 else f"-bagian{number}"
        path = out_dir / f"sintetis-{name}{suffix}.csv"
        write_csv(path, part, ["menu_id", "tanggal", "porsi", "kondisi"])
        written.append(path)
    truth_path = out_dir / f"sintetis-{name}.truth.csv"
    write_csv(truth_path, truth, list(truth[0].keys()) if truth else ["menu_id"])
    written.append(truth_path)
    return written


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Buat data penjualan SINTETIS berlabel untuk KitchenFlow.")
    parser.add_argument("--menus", default="1,2,3,4", help="ID menu dipisah koma (lihat halaman impor CSV).")
    parser.add_argument("--days", type=int, default=120, help="Jumlah hari (default 120).")
    parser.add_argument("--end", help="Tanggal terakhir YYYY-MM-DD (default: kemarin, Asia/Jakarta).")
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--name", default=None, help="Nama file (default: <hari>h-seed<seed>).")
    parser.add_argument("--out", default=str(Path(__file__).parent / "output"))
    args = parser.parse_args(argv)
    menu_ids = [int(m) for m in args.menus.split(",") if m.strip()]
    end = date.fromisoformat(args.end) if args.end else jakarta_yesterday()
    rows, truth = generate(menu_ids, end, args.days, args.seed)
    name = args.name or f"{args.days}h-seed{args.seed}"
    for path in write_dataset(Path(args.out), name, rows, truth):
        print(path)


if __name__ == "__main__":
    main()
