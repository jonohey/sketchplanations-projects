#!/usr/bin/env python3
"""Make tools/first-names.txt: the most common baby names in England and Wales.

    python3 tools/build-names.py <babynames1996to2025.xlsx> [count]

The spreadsheet is the ONS dataset "Baby names in England and Wales: from
1996" (Open Government Licence v3.0):
https://www.ons.gov.uk/peoplepopulationandcommunity/birthsdeathsandmarriages/livebirths/datasets/babynamesinenglandandwalesfrom1996

Counts are summed over every year for girls and boys, and the top `count`
(default 3000) single-word names are written, one per line. build-words.mjs
then adds them to words/extra.txt, where capitalised entries are names that
are recognised but score nothing.
"""
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
here = Path(__file__).resolve().parent
xlsx = zipfile.ZipFile(sys.argv[1])
count = int(sys.argv[2]) if len(sys.argv) > 2 else 3000

shared = ["".join(si.itertext())
          for si in ET.fromstring(xlsx.read("xl/sharedStrings.xml")).findall("m:si", NS)]


def cell(c):
    t, v = c.get("t"), c.find("m:v", NS)
    if t == "inlineStr":
        return "".join(c.itertext())
    if v is None:
        return ""
    return shared[int(v.text)] if t == "s" else v.text


# Find the "Table_1"/"Table_2" sheets (girls and boys) via the workbook.
wb = xlsx.read("xl/workbook.xml").decode()
rels = xlsx.read("xl/_rels/workbook.xml.rels").decode()
targets = dict(re.findall(r'Id="([^"]+)"[^>]*Target="([^"]+)"', rels))
targets.update({k: v for v, k in re.findall(r'Target="([^"]+)"[^>]*Id="([^"]+)"', rels)})
sheets = [targets[rid] for name, rid in re.findall(r'<sheet [^>]*name="([^"]+)"[^>]*r:id="([^"]+)"', wb)
          if name.startswith("Table_")]

totals = {}
for target in sheets:
    root = ET.fromstring(xlsx.read("xl/" + target.lstrip("/").removeprefix("xl/")))
    header = None
    for row in root.iter("{%s}row" % NS["m"]):
        vals = [cell(c) for c in row.findall("m:c", NS)]
        if vals and vals[0] == "Name":
            header = vals
            continue
        if not header or not vals:
            continue
        total = sum(int(v) for h, v in zip(header, vals) if h.endswith("Count") and v.isdigit())
        totals[vals[0]] = totals.get(vals[0], 0) + total

names = [n for n, _ in sorted(totals.items(), key=lambda kv: -kv[1])
         if re.fullmatch(r"[A-Z][a-z]{2,}", n)][:count]
out = here / "first-names.txt"
out.write_text(
    "# Most common baby names in England and Wales, 1996-2025 (ONS, Open\n"
    "# Government Licence v3.0). Made by tools/build-names.py.\n"
    + "\n".join(sorted(names)) + "\n")
print(f"{out.name}: {len(names)} names")
