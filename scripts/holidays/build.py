"""raw.json (generate.py, run on GitHub) and names.txt -> src/features/hours/holidays/data.ts. Standard library only.

One entry per holiday: days in a row with the same name become one range. A substitute day away from its holiday stays
a separate entry of the same name.
"""
import datetime as dt
import json
import re
import sys
import unicodedata
from pathlib import Path

here = Path(__file__).parent
raw = json.load(open(sys.argv[1], encoding="utf-8"))


def slug(name):
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower().replace("'", "")
    return re.sub(r"[^a-z0-9]+", "_", plain).strip("_")


names, key_of = {}, {}
for line in (here / "names.txt").read_text(encoding="utf-8").splitlines():
    if not line or line.startswith("#"):
        continue
    en, match, *rest = line.split("|")
    assert len(rest) == 6 and all(rest), line
    key = slug(en)
    assert key not in names, key
    names[key] = [en, *rest]
    for m in match.split(";") if match else [en]:
        assert m not in key_of, m
        key_of[m] = key
# The same English name for two different days.
in_country = {("MA", "Revolution Day"): "revolution_of_the_king_and_the_people"}

missing, used, countries = set(), set(), {}
for cc, rows in raw["countries"].items():
    days = {}
    for day, name, est, _observed in rows:
        key = in_country.get((cc, name)) or key_of.get(name)
        if not key:
            missing.add((name, cc))
            continue
        used.add(key)
        dates = days.setdefault(key, {})
        d = dt.date.fromisoformat(day)
        dates[d] = max(est, dates.get(d, 0))
    out = []
    for key, dates in days.items():
        run = None
        for d in sorted(dates):
            if run and (d - run[1]).days == 1:
                run[1], run[2] = d, max(run[2], dates[d])
            else:
                run = [d, d, dates[d]]
                out.append((run, key))
    countries[cc] = sorted((r[0].isoformat(), k, (r[1] - r[0]).days + 1, r[2]) for r, k in out)
if missing:
    sys.exit(f"no name for: {sorted(missing)}")
unused = set(names) - used
if unused:
    sys.exit(f"never used: {sorted(unused)}")


def js(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


lines = [
    "/**",
    " * Public holidays 2027 to 2031 for 59 countries, with their names in the app's seven languages. Made once by",
    f' * scripts/holidays from the "holidays" Python package {raw["package"]} (Vacanza, MIT licence): do not edit by hand.',
    " * Names: en, ar, hi, ur, es, fr, pt. Dates: [first day, name, days, 1 = the date depends on the moon].",
    " */",
    "/* eslint-disable */",
    f"export const HOLIDAY_NAMES: Record<string, readonly string[]> = {js(names)};",
    f"export const HOLIDAY_DATES: Record<string, readonly (readonly [string, string, number, number])[]> = {js(countries)} as never;",
    "",
]
target = here.parent.parent / "src/features/hours/holidays/data.ts"
target.parent.mkdir(parents=True, exist_ok=True)
target.write_text("\n".join(lines), encoding="utf-8")
print(len(names), "names,", sum(map(len, countries.values())), "entries,", target.stat().st_size // 1024, "KB")
