// Reading and writing CSV, quoted line breaks included.

// One field or separator at a time: a quoted field, or a run without commas and breaks.
const TOKEN = /"((?:[^"]|"")*)"?|([^,\r\n]+)|(,)|(\r\n|\r|\n)/g;

function readRecords(text) {
  const records = [];
  let record = [];
  let field = "";
  const endRecord = () => {
    record.push(field.trim());
    if (record.some(Boolean)) records.push(record);
    record = [];
    field = "";
  };
  for (const [, quoted, plain, comma, lineBreak] of text.matchAll(TOKEN)) {
    if (quoted !== undefined) field += quoted.replaceAll('""', '"');
    else if (plain !== undefined) field += plain;
    else if (comma) {
      record.push(field.trim());
      field = "";
    } else if (lineBreak) endRecord();
  }
  endRecord();
  return records;
}

// One object per record, keyed by the header line.
export function parseCsv(text) {
  const [headers, ...records] = readRecords(text);
  return records.map((values) => Object.fromEntries(headers.map((header, i) => [header, values[i] ?? ""])));
}

export function csvLine(values) {
  return values
    .map((value) => {
      const text = String(value ?? "");
      return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
    })
    .join(",");
}
