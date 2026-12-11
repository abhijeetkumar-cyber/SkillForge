/**
 * Download a table as a CSV file (opens in Excel or Google Sheets). Made in the browser from the
 * rows the page already loaded; nothing is sent anywhere.
 *   downloadCsv('trainees.csv', [{ header: 'Name', value: (row) => row.name }], rows)
 */
export function downloadCsv(fileName, columns, rows) {
  // A cell in quotes; quotes inside are doubled (the CSV rule). Empty values stay empty.
  const cell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
  // The header line, then one line per row.
  const lines = [columns.map((column) => cell(column.header)).join(','), ...rows.map((row) => columns.map((column) => cell(column.value(row))).join(','))];
  // The BOM (﻿) makes Excel read the file as UTF-8 (names with accents stay right).
  const blob = new Blob([`﻿${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  // A temporary link starts the download, then the URL is freed.
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
