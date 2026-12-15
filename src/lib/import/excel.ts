import ExcelJS from "exceljs";
import { IMPORT_COLUMNS, type ImportColumn, type RawRow } from "./rows";

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 2000;

function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("result" in v) return v.result == null ? "" : String(v.result);
    if ("text" in v) return String(v.text);
    if (v instanceof Date) return v.toISOString();
  }
  return String(v);
}

export class ImportFileError extends Error {}

export async function readWorkbook(buf: ArrayBuffer | Buffer): Promise<RawRow[]> {
  if (buf.byteLength > MAX_IMPORT_BYTES) throw new ImportFileError("File quá lớn (tối đa 5MB)");
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf as ArrayBuffer);
  } catch {
    throw new ImportFileError("Không đọc được file, cần định dạng .xlsx");
  }
  const ws = wb.worksheets[0];
  if (!ws) throw new ImportFileError("File không có sheet nào");

  const header = new Map<ImportColumn, number>();
  ws.getRow(1).eachCell((cell, col) => {
    const name = cellText(cell.value).trim().toLowerCase() as ImportColumn;
    if ((IMPORT_COLUMNS as readonly string[]).includes(name)) header.set(name, col);
  });
  const missing = (["type", "chapter", "level", "statement", "answer"] as const).filter((c) => !header.has(c));
  if (missing.length) throw new ImportFileError(`Thiếu cột bắt buộc ở hàng 1: ${missing.join(", ")}`);

  const rows: RawRow[] = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const cells: RawRow["cells"] = {};
    let any = false;
    for (const [name, col] of header) {
      const t = cellText(row.getCell(col).value).trim();
      if (t) any = true;
      cells[name] = t;
    }
    if (!any) continue; // bo qua hang trong
    rows.push({ rowNumber: r, cells });
    if (rows.length > MAX_IMPORT_ROWS) throw new ImportFileError(`Tối đa ${MAX_IMPORT_ROWS} dòng mỗi lần nhập`);
  }
  return rows;
}

export async function buildTemplate(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("questions");
  ws.addRow([...IMPORT_COLUMNS]);
  ws.addRow(["mcq", "dong-hoc", 1, "Đơn vị của vận tốc trong SI là $\\mathrm{m/s}$?", "m/s", "km/h", "m/s²", "N", "A", "", "", "", "Vận tốc = quãng đường / thời gian."]);
  ws.addRow(["tf", "dong-luc-hoc", 2, "Một vật chịu tác dụng của lực cân bằng.", "Vật đứng yên thì giữ nguyên trạng thái", "Vật luôn đứng yên", "Gia tốc bằng 0", "Vận tốc luôn bằng 0", "ĐSĐS", "", "", "", ""]);
  ws.addRow(["numeric", "dong-hoc", 3, "Vật rơi tự do 2 s, lấy $g=9{,}8\\,\\mathrm{m/s^2}$. Quãng đường rơi?", "", "", "", "", "19.6", "0.1", "abs", "m", ""]);
  ws.getRow(1).font = { bold: true };
  ws.columns.forEach((c) => { c.width = 18; });
  return Buffer.from(await wb.xlsx.writeBuffer());
}
