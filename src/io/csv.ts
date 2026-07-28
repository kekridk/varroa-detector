export function toCsv(headers: string[], rows: (string | number)[][]): string {
  const lines = [headers.join(';')]
  for (const row of rows) lines.push(row.join(';'))
  return lines.join('\n') + '\n'
}
