/**
 * PostgREST caps every response at the project's max_rows (1000 by default), silently.
 * fetchAllPages asks for consecutive ranges until a page comes back empty, so a short
 * page caused by a lower server cap never ends the read early. Use it where a partial
 * list would be wrong, like the account export.
 */
export const FETCH_ALL_PAGE_SIZE = 1000;

type PageResult<T> = { data: T[] | null; error: unknown };

export async function fetchAllPages<T>(
  page: (from: number, to: number) => PromiseLike<PageResult<T>>,
  pageSize: number = FETCH_ALL_PAGE_SIZE,
): Promise<{ data: T[]; error: unknown }> {
  const rows: T[] = [];
  // Advance by what actually came back, so a server cap below pageSize skips nothing.
  for (let from = 0; ;) {
    const { data, error } = await page(from, from + pageSize - 1);
    if (error) {
      return { data: [], error };
    }
    const batch = data ?? [];
    if (batch.length === 0) {
      return { data: rows, error: null };
    }
    rows.push(...batch);
    from += batch.length;
  }
}
