import csv
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

import openpyxl  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parent.parent
WORKBOOK = REPO_ROOT / "dataset" / "world_models_company_landscape_with_founding_years.xlsx"
OUT_DIR = REPO_ROOT / "dataset" / "csv"

wb = openpyxl.load_workbook(WORKBOOK, data_only=True)
OUT_DIR.mkdir(parents=True, exist_ok=True)

for ws in wb.worksheets:
    out_path = OUT_DIR / f"{ws.title}.csv"
    rows_written = 0
    with out_path.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.writer(fh)
        for row in ws.iter_rows(values_only=True):
            if not any(cell is not None for cell in row):
                continue
            writer.writerow(["" if cell is None else str(cell) for cell in row])
            rows_written += 1
    print(f"wrote {out_path.relative_to(REPO_ROOT)} ({rows_written} rows)")
