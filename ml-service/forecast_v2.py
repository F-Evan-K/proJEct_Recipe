"""CANDIDATE one-day-ahead model ("v2"). Not used by the Kitchen Planner.

v1 (forecast.py, Evan's model) stays the default. This module only adds a second
opinion that the walk-forward backtest scores next to v1 on the same history, so
the team can decide with evidence whether v2 is worth promoting.

Differences from v1:
  - calendar features: payday window (day 25 to day 1) and Indonesian
    national holidays / cuti bersama, including the day before;
  - every feature is relative to the 28-day level, and the forest predicts the
    RATIO of tomorrow's sales to that level. A tree cannot predict values above
    what it has seen, so predicting raw portions under-forecasts a growing menu;
    a ratio times the current level follows the trend.

Same data rules as v1: only open, non-stockout days strictly before the target
date are used, and missing days are never filled with zero.
"""
from datetime import date, timedelta
from math import ceil
from statistics import mean

from forecast import model
from holidays_id import is_day_off

VERSION = "daily-sales-v2-candidate"


def is_payday_window(day: date) -> bool:
    return day.day >= 25 or day.day == 1


def level(history) -> float:
    """Recent scale used to normalise features and the target (never below 1)."""
    return max(1.0, mean(r["quantity"] for r in history[-28:]))


def features_v2(day: date, history):
    # Callers pass only observations strictly earlier than `day`.
    quantities = [r["quantity"] for r in history]
    scale = level(history)
    same = [r["quantity"] for r in history if date.fromisoformat(r["businessDate"]).weekday() == day.weekday()]
    weekday_level = mean(same[-4:]) if same else mean(quantities[-14:])
    return [
        day.weekday(),
        weekday_level / scale,
        mean(quantities[-7:]) / scale,
        1 if is_payday_window(day) else 0,
        1 if is_day_off(day) else 0,
        1 if is_day_off(day + timedelta(days=1)) else 0,
        (day - date.fromisoformat(history[-1]["businessDate"])).days,
    ]


def training_set(usable):
    x, y = [], []
    for i in range(14, len(usable)):
        day = date.fromisoformat(usable[i]["businessDate"])
        history = usable[:i]
        x.append(features_v2(day, history))
        y.append(usable[i]["quantity"] / level(history))
    return x, y


def predict(usable, target: date) -> int:
    """Portions for `target` from pre-target history (callers check eligibility first)."""
    x, y = training_set(usable)
    ratio = model().fit(x, y).predict([features_v2(target, usable)])[0]
    return max(0, ceil(ratio * level(usable)))
