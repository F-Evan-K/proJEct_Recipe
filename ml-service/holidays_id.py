"""Indonesian national holidays (libur nasional) and collective leave (cuti bersama).

Source: Keputusan Bersama Menteri Agama, Menteri Ketenagakerjaan, dan Menteri PANRB
  - 2026: Nomor 1497/2/5 Tahun 2025, ditetapkan 19 September 2025
  - 2027: Nomor 1205/3/2 Tahun 2026, ditetapkan 15 September 2026
  PDFs published by Kemenko PMK (kemenkopmk.go.id, pengumuman 2025-09 and 2026-09).

The list must be extended every year when the next SKB is issued. Dates outside
COVERED_YEARS are treated as ordinary days; callers can check `covered(day)`.
"""
from datetime import date

COVERED_YEARS = (2026, 2027)

LIBUR_NASIONAL = {
    # 2026 (17 hari)
    "2026-01-01", "2026-01-16", "2026-02-17", "2026-03-19", "2026-03-21", "2026-03-22",
    "2026-04-03", "2026-04-05", "2026-05-01", "2026-05-14", "2026-05-27", "2026-05-31",
    "2026-06-01", "2026-06-16", "2026-08-17", "2026-08-25", "2026-12-25",
    # 2027 (18 hari)
    "2027-01-01", "2027-01-05", "2027-02-06", "2027-03-08", "2027-03-10", "2027-03-11",
    "2027-03-26", "2027-03-28", "2027-05-01", "2027-05-06", "2027-05-17", "2027-05-20",
    "2027-06-01", "2027-06-06", "2027-08-15", "2027-08-17", "2027-12-25", "2027-12-26",
}

CUTI_BERSAMA = {
    # 2026 (8 hari)
    "2026-02-16", "2026-03-18", "2026-03-20", "2026-03-23", "2026-03-24", "2026-05-15",
    "2026-05-28", "2026-12-24",
    # 2027 (8 hari)
    "2027-02-05", "2027-03-09", "2027-03-12", "2027-03-15", "2027-03-25", "2027-05-18",
    "2027-05-19", "2027-12-24",
}

_DAYS_OFF = {date.fromisoformat(d) for d in LIBUR_NASIONAL | CUTI_BERSAMA}


def covered(day: date) -> bool:
    return day.year in COVERED_YEARS


def is_day_off(day: date) -> bool:
    """Libur nasional or cuti bersama ("tanggal merah")."""
    return day in _DAYS_OFF
