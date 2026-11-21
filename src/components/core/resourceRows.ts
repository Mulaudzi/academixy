export type Row = Record<string, unknown>;

export function rowsFrom(response: unknown): Row[] {
  let data = response as Row;
  while (data && !Array.isArray(data) && data.data) data = data.data as Row;
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    for (const value of Object.values(data)) if (Array.isArray(value)) return value as Row[];
  }
  return [];
}
