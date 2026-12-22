"""Makes the raw list of public holidays for src/features/hours/holidays (Special Hours, 22 Dec 2026).

Run on GitHub's machine only (nothing is installed on a person's computer): pip install holidays==<version>, then
python generate.py > raw.json. The "holidays" package (Vacanza, MIT licence) knows each country's public holidays; the
app keeps a small list made from it once, so it needs no service and no key. National holidays only; substitute days
("observed") are kept with their own mark; dates the package estimates from the moon are marked.
"""
import json
import re

import holidays

# The United Kingdom: England's (its bank holidays); elsewhere the national list.
YEARS = range(2027, 2032)
COUNTRIES = (
    "AE SA QA KW BH OM "  # Gulf
    "IN PK BD NP LK EG MA JO TR ZA KE NG ID MY PH VN BR MX CO AR "  # the 20 lower-price countries
    "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE "  # the EU
    "GB US CA AU NZ SG"
).split()

out = {}
for cc in COUNTRIES:
    kwargs = {"years": YEARS}
    cls = holidays.country_holidays(cc)
    if "en_US" in getattr(cls, "supported_languages", ()):
        kwargs["language"] = "en_US"
    elif "en_GB" in getattr(cls, "supported_languages", ()):
        kwargs["language"] = "en_GB"
    found = holidays.country_holidays(cc, subdiv="ENG" if cc == "GB" else None, **kwargs)
    rows = []
    for day in sorted(found):
        for name in found.get_list(day):
            estimated = "estimated" in name.lower()
            observed = bool(re.search(r"observed|substitute|in lieu|day off \(", name, re.I))
            clean = re.sub(r"\s*\((estimated|observed|observed, estimated|estimated, observed)\)", "", name, flags=re.I).strip()
            rows.append([day.isoformat(), clean, int(estimated), int(observed)])
    out[cc] = rows

print(json.dumps({"package": holidays.__version__, "countries": out}, ensure_ascii=False))
