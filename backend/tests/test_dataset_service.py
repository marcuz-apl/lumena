import io
from pathlib import Path
from openpyxl import Workbook
import pytest
from starlette.datastructures import UploadFile

from app.services.dataset_service import (
    DatasetValidationError,
    load_dataset_file,
    parse_dataset_bytes,
    read_upload_bounded,
    sanitize_extension,
)


def test_parse_wide_csv_and_tsv():
    csv_bytes = b"Player,Country,1980,1981,1982\nCho Hun-hyun,South Korea,1,2,3\nLee Chang-ho,South Korea,0,0,1\n"
    parsed = parse_dataset_bytes(csv_bytes, "csv")
    assert parsed["detectedShape"] == "wide"
    assert [c["name"] for c in parsed["columns"]] == ["Player", "Country", "1980", "1981", "1982"]
    assert parsed["columns"][2]["type"] == "number"
    assert parsed["rows"][0]["1982"] == 3

    tsv_bytes = b"Country\tYear\tValue\nUSA\t2020\t42.5\nJapan\t2021\t38.0\n"
    parsed_tsv = parse_dataset_bytes(tsv_bytes, "tsv")
    assert parsed_tsv["detectedShape"] == "long"
    assert parsed_tsv["rows"][0]["Value"] == 42.5


def test_parse_json_and_xlsx():
    json_bytes = b'[{"Region":"Asia","GDP":35000},{"Region":"Europe","GDP":24000}]'
    parsed_json = parse_dataset_bytes(json_bytes, "json")
    assert len(parsed_json["rows"]) == 2
    assert parsed_json["columns"][1]["type"] == "number"

    wb = Workbook()
    ws = wb.active
    ws.append(["Country", "Gold", "Silver"])
    ws.append(["USA", 1061, 830])
    ws.append(["China", 303, 226])
    buf = io.BytesIO()
    wb.save(buf)
    parsed_xlsx = parse_dataset_bytes(buf.getvalue(), "xlsx")
    assert len(parsed_xlsx["rows"]) == 2
    assert parsed_xlsx["rows"][0]["Gold"] == 1061


def test_extension_and_path_traversal_guards(tmp_path: Path):
    assert sanitize_extension("data.CSV") == "csv"
    with pytest.raises(DatasetValidationError) as exc:
        sanitize_extension("malware.exe")
    assert exc.value.status_code == 400

    with pytest.raises(DatasetValidationError) as exc2:
        load_dataset_file(tmp_path, "../secret.csv", "csv")
    assert exc2.value.status_code == 400


@pytest.mark.asyncio
async def test_streaming_upload_size_limit():
    payload = io.BytesIO(b"a" * 2048)
    upload = UploadFile(file=payload, filename="big.csv")
    with pytest.raises(DatasetValidationError) as exc:
        await read_upload_bounded(upload, max_bytes=1024)
    assert exc.value.status_code == 413
