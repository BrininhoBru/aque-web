/** Data local em AAAA-MM-DD; `toISOString` viraria o dia antes da hora, por usar UTC. */
export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
