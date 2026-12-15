import ExcelJS from "exceljs";
import { IMPORT_COLUMNS } from "../src/lib/import/rows";
import { SAMPLE_QUESTIONS } from "./sample-questions";

const wb = new ExcelJS.Workbook();
const ws = wb.addWorksheet("questions");
ws.addRow([...IMPORT_COLUMNS]);
for (const q of SAMPLE_QUESTIONS) ws.addRow(IMPORT_COLUMNS.map((c) => q[c] ?? ""));
ws.getRow(1).font = { bold: true };
await wb.xlsx.writeFile("data/cau-hoi-mau-ly10.xlsx");
console.log(`ghi ${SAMPLE_QUESTIONS.length} cau -> data/cau-hoi-mau-ly10.xlsx`);
