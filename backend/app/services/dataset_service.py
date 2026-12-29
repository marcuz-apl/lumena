import csv
import io
import json
import math
from pathlib import Path
import re
from typing import Any

from fastapi import UploadFile
from openpyxl import load_workbook

ALLOWED_FORMATS = {"csv", "tsv", "json", "xlsx"}
YEAR_OR_PERIOD_RE = re.compile(
    r"^(1[5-9]\d{2}|20\d{2}|21\d{2})(?:[-/](?:0?[1-9]|1[0-2]|Q[1-4])(?:[-/](?:0?[1-9]|[12]\d|3[01]))?)?$",
    re.IGNORECASE,
)
ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}(-\d{2})?$")
CHUNK_SIZE = 64 * 1024


class DatasetValidationError(Exception):
    def __init__(self, detail: str, status_code: int = 400) -> None:
        super().__init__(detail)
        self.detail = detail
        self.status_code = status_code


def sanitize_extension(filename: str | None) -> str:
    if not filename or "." not in filename:
        raise DatasetValidationError("File must have a valid extension (.csv, .tsv, .json, .xlsx).", 400)
    ext = Path(filename).suffix.lower().lstrip(".")
    if ext not in ALLOWED_FORMATS:
        raise DatasetValidationError(f"Unsupported file format '.{ext}'. Allowed: csv, tsv, json, xlsx.", 400)
    return ext


async def read_upload_bounded(upload: UploadFile, max_bytes: int) -> bytes:
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await upload.read(CHUNK_SIZE)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            mb = max_bytes // (1024 * 1024) or 1
            raise DatasetValidationError(
                f"Upload exceeds the {mb} MB limit (50 MB tier available for registered accounts in Phase 2).",
                413,
            )
        chunks.append(chunk)
    return b"".join(chunks)


def _coerce_cell(value: Any) -> str | int | float | None:
    if value is None:
        return None
    if isinstance(value, bool):
        return str(value)
    if isinstance(value, (int, float)):
        if isinstance(value, float) and not math.isfinite(value):
            return None
        return value
    text = str(value).strip()
    if text == "":
        return None
    cleaned = text.replace(",", "")
    try:
        if "." in cleaned or "e" in cleaned.lower():
            parsed = float(cleaned)
            return parsed if math.isfinite(parsed) else text
        return int(cleaned)
    except ValueError:
        return text


def _infer_column_meta(headers: list[str], rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    meta: list[dict[str, Any]] = []
    for col in headers:
        values = [r.get(col) for r in rows if r.get(col) is not None]
        samples = [v for v in values[:3]]
        if not values:
            col_type = "string"
        elif all(isinstance(v, (int, float)) for v in values):
            col_type = "number"
        elif all(isinstance(v, str) and bool(ISO_DATE_RE.match(v)) for v in values):
            col_type = "date"
        else:
            col_type = "string"
        meta.append({"name": col, "type": col_type, "samples": samples})
    return meta


def _detect_shape(columns: list[dict[str, Any]]) -> str:
    numeric_period_flags = [
        c["type"] == "number" and bool(YEAR_OR_PERIOD_RE.match(c["name"].strip()))
        for c in columns
    ]
    consecutive = 0
    max_consecutive = 0
    for flag in numeric_period_flags:
        consecutive = consecutive + 1 if flag else 0
        max_consecutive = max(max_consecutive, consecutive)
    if max_consecutive >= 3:
        return "wide"
    total_period = sum(numeric_period_flags)
    if len(columns) >= 4 and total_period > len(columns) / 2:
        return "wide"
    return "long"


def _parse_delimited(raw: bytes, delimiter: str) -> tuple[list[str], list[dict[str, Any]]]:
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("latin-1")
    if "\x00" in text:
        raise DatasetValidationError("Delimited file contains invalid NUL bytes.", 400)
    reader = csv.reader(io.StringIO(text), delimiter=delimiter)
    try:
        raw_rows = [row for row in reader if any(cell.strip() != "" for cell in row)]
    except csv.Error as exc:
        raise DatasetValidationError(f"Malformed delimited file: {exc}", 400) from exc
    if not raw_rows:
        raise DatasetValidationError("Uploaded file contains no data rows.", 400)
    headers = [h.strip() or f"Column_{idx + 1}" for idx, h in enumerate(raw_rows[0])]
    rows: list[dict[str, Any]] = []
    for raw_row in raw_rows[1:]:
        padded = raw_row + [""] * max(0, len(headers) - len(raw_row))
        rows.append({headers[i]: _coerce_cell(padded[i]) for i in range(len(headers))})
    return headers, rows


def _parse_json(raw: bytes) -> tuple[list[str], list[dict[str, Any]]]:
    try:
        payload = json.loads(raw.decode("utf-8-sig"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise DatasetValidationError(f"Invalid JSON payload: {exc}", 400) from exc

    if isinstance(payload, dict) and isinstance(payload.get("rows"), list):
        records = payload["rows"]
    elif isinstance(payload, list):
        records = payload
    else:
        raise DatasetValidationError("JSON must be an array of objects or an object with a 'rows' array.", 400)

    if not records or not all(isinstance(r, dict) for r in records):
        raise DatasetValidationError("JSON must contain at least one row object.", 400)

    headers: list[str] = []
    for rec in records:
        for key in rec.keys():
            key_str = str(key)
            if key_str not in headers:
                headers.append(key_str)
    rows = [{h: _coerce_cell(rec.get(h)) for h in headers} for rec in records]
    return headers, rows


def _parse_xlsx(raw: bytes) -> tuple[list[str], list[dict[str, Any]]]:
    try:
        wb = load_workbook(io.BytesIO(raw), read_only=True, data_only=True)
    except Exception as exc:
        raise DatasetValidationError(f"Unable to read Excel workbook: {exc}", 400) from exc
    try:
        ws = wb.active
        if ws is None:
            raise DatasetValidationError("Excel workbook has no active worksheet.", 400)
        all_rows = [
            list(r)
            for r in ws.iter_rows(values_only=True)
            if any(v is not None and str(v).strip() != "" for v in r)
        ]
    except DatasetValidationError:
        raise
    except Exception as exc:
        raise DatasetValidationError(f"Unable to read Excel worksheet: {exc}", 400) from exc
    finally:
        wb.close()
    if not all_rows:
        raise DatasetValidationError("Excel sheet contains no data rows.", 400)
    headers = [str(h).strip() if h is not None and str(h).strip() else f"Column_{i + 1}" for i, h in enumerate(all_rows[0])]
    rows: list[dict[str, Any]] = []
    for raw_row in all_rows[1:]:
        padded = raw_row + [None] * max(0, len(headers) - len(raw_row))
        rows.append({headers[i]: _coerce_cell(padded[i]) for i in range(len(headers))})
    return headers, rows


def parse_dataset_bytes(raw: bytes, file_format: str) -> dict[str, Any]:
    fmt = file_format.lower()
    if fmt == "csv":
        headers, rows = _parse_delimited(raw, ",")
    elif fmt == "tsv":
        headers, rows = _parse_delimited(raw, "\t")
    elif fmt == "json":
        headers, rows = _parse_json(raw)
    elif fmt == "xlsx":
        headers, rows = _parse_xlsx(raw)
    else:
        raise DatasetValidationError(f"Unsupported format: {fmt}", 400)

    columns = _infer_column_meta(headers, rows)
    return {
        "columns": columns,
        "rows": rows,
        "detectedShape": _detect_shape(columns),
    }


def load_dataset_file(datasets_root: Path, relative_path: str, file_format: str) -> dict[str, Any]:
    root = datasets_root.resolve()
    target = (root / relative_path).resolve()
    try:
        target.relative_to(root)
    except ValueError as exc:
        raise DatasetValidationError("Invalid dataset file path.", 400) from exc
    if not target.is_file():
        raise DatasetValidationError("Dataset file not found on disk.", 404)
    return parse_dataset_bytes(target.read_bytes(), file_format)
