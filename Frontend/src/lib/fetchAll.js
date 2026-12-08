// The most rows one request returns, so a long history is read in pages.
const PAGE_SIZE = 1000;

// `query` makes a fresh query each time it is called.
export async function fetchAll(query) {
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await query().range(from, from + PAGE_SIZE - 1);
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE_SIZE) return { rows, error };
  }
}
