/** Texto CSV. Un valor con comas, comillas o saltos va entre comillas para no partir la columna */
export function toCsv(rows: (string | number)[][]): string {
  const cell = (value: string | number) => {
    const text = String(value);
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return rows.map((row) => row.map(cell).join(',')).join('\r\n');
}

/** Con la marca UTF-8 para que Excel muestre bien las tildes */
export const csvBlob = (rows: (string | number)[][]): Blob =>
  new Blob(['\uFEFF', toCsv(rows)], { type: 'text/csv;charset=utf-8' });
