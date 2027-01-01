export type ReferenceRecord = Record<string, unknown>;
export type ReferenceRead = (path: string, signal: AbortSignal) => Promise<unknown>;
type Options = { signal: AbortSignal; current: () => boolean; schoolId?: number };
const PAGE_SIZE = 100;
export const MAX_REFERENCE_RECORDS = 5000;
export const MAX_REFERENCE_PAGES = 50;

const contracts: Record<string, 'classes' | 'paged' | 'complete'> = {
  '/school-groups':'paged', '/classes': 'classes', '/teachers': 'paged', '/parents': 'paged',
  '/students': 'paged', '/users': 'paged', '/subjects': 'complete',
  '/tasks/assignees': 'complete', '/transport/routes': 'complete',
};
const object = (value: unknown): value is ReferenceRecord => !!value && typeof value === 'object' && !Array.isArray(value);
function integer(value: unknown): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^(0|[1-9][0-9]*)$/.test(value))) return null;
  const result = Number(value);
  return Number.isSafeInteger(result) && result >= 0 ? result : null;
}
export function referenceId(value: unknown): string | null {
  const id = integer(value);
  return id !== null && id > 0 ? String(id) : null;
}
function fingerprint(row: ReferenceRecord): string {
  return JSON.stringify(Object.keys(row).sort().map(key => [key, key === 'id' ? referenceId(row[key]) : key === 'school_id' ? integer(row[key]) : row[key]]));
}
function malformed(): never { throw Error('Reference choices could not be confirmed. Retry loading choices.'); }
function limit(): never { throw Error('This reference list is too large to load completely in this form. No partial choices have been loaded.'); }

/** Explicit existing endpoint contracts; returns only a complete, current authorized collection. */
export async function collectReferenceChoices(endpoint: string, read: ReferenceRead, options: Options): Promise<ReferenceRecord[]> {
  if (!endpoint.startsWith('/') || endpoint.startsWith('//')) malformed();
  const url = new URL(endpoint, 'http://reference.local');
  const contract = contracts[url.pathname];
  if (!contract || url.hash) malformed();
  const check = () => {
    if (options.signal.aborted || !options.current()) throw new DOMException('Reference loading cancelled', 'AbortError');
  };
  const found = new Map<string, ReferenceRecord>();
  const add = (values: unknown[]) => {
    for (const value of values) {
      if (!object(value)) malformed();
      const id = referenceId(value.id);
      if (!id) malformed();
      if (value.school_id !== undefined && (integer(value.school_id) === null || (options.schoolId !== undefined && Number(value.school_id) !== options.schoolId))) malformed();
      const previous = found.get(id);
      if (previous && fingerprint(previous) !== fingerprint(value)) malformed();
      if (!previous) found.set(id, value);
      if (found.size > MAX_REFERENCE_RECORDS) limit();
    }
  };
  let expected: { total: number; pages: number; size: number } | undefined;
  for (let page = 1; page <= MAX_REFERENCE_PAGES; page++) {
    check();
    const query = new URLSearchParams(url.search);
    if (contract !== 'complete') { query.set('page', String(page)); query.set('limit', String(expected?.size ?? PAGE_SIZE)); }
    const response = await read(url.pathname + (query.size ? '?' + query.toString() : ''), options.signal);
    check();
    if (!object(response) || response.success !== true) malformed();
    if (contract === 'complete') {
      if (!Array.isArray(response.data) || response.meta !== undefined) malformed();
      if (response.data.length > MAX_REFERENCE_RECORDS) limit();
      add(response.data); check(); return [...found.values()];
    }
    const container = contract === 'classes' ? response.data : response;
    if (!object(container)) malformed();
    const values = contract === 'classes' ? container.classes : container.data;
    const meta = container.meta;
    if (!Array.isArray(values) || !object(meta)) malformed();
    const total = integer(meta.total), currentPage = integer(meta.page), size = integer(meta.limit), pages = integer(meta.pages);
    if (total === null || currentPage !== page || size === null || size < 1 || size > PAGE_SIZE || pages === null || pages !== Math.ceil(total / size)) malformed();
    if (total > MAX_REFERENCE_RECORDS || pages > MAX_REFERENCE_PAGES) limit();
    if (expected && (expected.total !== total || expected.pages !== pages || expected.size !== size)) malformed();
    expected = { total, pages, size };
    if (values.length !== Math.min(size, Math.max(0, total - (page - 1) * size))) malformed();
    const before = found.size;
    add(values);
    if (page >= pages) {
      if (found.size !== total) malformed();
      check(); return [...found.values()];
    }
    if (found.size === before) malformed();
  }
  return limit();
}
