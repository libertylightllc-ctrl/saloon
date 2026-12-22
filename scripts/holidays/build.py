"""raw.json (generate.py, run on GitHub) and names.txt -> src/features/hours/holidays/data.ts, and more.ts for the app's
other countries: there, holidays named in names.txt are translated too and local ones keep their English name. Standard
library only.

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

# Spellings only the other countries use.
key_of.update({
    "International Worker's Day": "labour_day", "National Labor Day": "labour_day", "Labour Day": "labour_day",
    "Islamic New Year Day": "islamic_new_year", "Easter Saturday": "holy_saturday", "Carnival Day": "carnival",
    "Women's Day": "international_womens_day", "International Children's Day": "childrens_day",
    "Independence Day Holiday": "independence_day", "Assumption of Mary Day": "assumption_day",
    "Day after Eid al-Adha": "eid_al_adha", "Day after Eid al-Fitr": "eid_al_fitr", "National Youth Day": "youth_day",
    "Martyrs' Day": "martyrs_day", "Army Day": "armed_forces_day", "The Buddha's Birthday": "vesak",
    "Chinese New Year's Eve": "lunar_new_year", "The second day of Chinese New Year": "lunar_new_year",
    "The third day of Chinese New Year": "lunar_new_year",
})


def plain(name):
    """The holiday a day in its place stands for."""
    name = re.sub(r"\s*\((substitute day|in lieu|estimated|observed)[^)]*\)$", "", name)
    return re.sub(r"^Alternative holiday for ", "", name)


def ranges(rows, key_for):
    """Rows of one country as (first day, name, days, estimated), days in a row joined."""
    days = {}
    for day, name, est, _observed in rows:
        key = key_for(name)
        if key is None:
            continue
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
    # Years the package does not know yet (Sri Lanka from 2028, Ukraine): the two days nearly everyone keeps.
    for year in range(2027, 2032):
        if not any(r[0].year == year for r, _ in out):
            out += [([dt.date(year, m, d)] * 2 + [0], k) for m, d, k in ((1, 1, "new_years_day"), (12, 25, "christmas_day"))]
    return sorted((r[0].isoformat(), k, (r[1] - r[0]).days + 1, r[2]) for r, k in out)


missing, used, countries = set(), set(), {}
for cc, rows in raw["countries"].items():
    def known(name, cc=cc):
        key = in_country.get((cc, name)) or key_of.get(name)
        if key:
            used.add(key)
        else:
            missing.add((name, cc))
        return key

    countries[cc] = ranges(rows, known)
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
app = set(re.findall(r"code: '([A-Z]{2})'", (here.parent.parent / "src/lib/countries.ts").read_text(encoding="utf-8")))
gone = app - set(countries) - set(raw["others"])
if gone:
    sys.exit(f"no holidays for: {sorted(gone)}")


def other(name):
    # A day off moved to another date has no name of its own.
    if name.lower().startswith("day off"):
        return None
    return key_of.get(plain(name)) or plain(name)


more = {cc: ranges(raw["others"][cc], other) for cc in sorted(app - set(countries))}
more_lines = [
    "/**",
    f" * Public holidays 2027 to 2031 for the app's other {len(more)} countries. Made by scripts/holidays, like data.ts (Vacanza,",
    " * MIT licence): do not edit by hand. A name from HOLIDAY_NAMES, or a local holiday's English name.",
    " */",
    "/* eslint-disable */",
    f"export const MORE_DATES: Record<string, readonly (readonly [string, string, number, number])[]> = {js(more)} as never;",
    "",
]
(here.parent.parent / "src/features/hours/holidays/more.ts").write_text("\n".join(more_lines), encoding="utf-8")
target = here.parent.parent / "src/features/hours/holidays/data.ts"
target.parent.mkdir(parents=True, exist_ok=True)
target.write_text("\n".join(lines), encoding="utf-8")
print(len(names), "names,", sum(map(len, countries.values())), "entries,", target.stat().st_size // 1024, "KB")
