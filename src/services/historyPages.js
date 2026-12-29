// Supabase caps each response. Keep the existing single array in React Query
// so search, statistics, duplicate checks and exports see the same history.
export async function readHistory(build, size = 500) {
  const rows = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await build()
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + size - 1);
    if (error) throw error;
    if (!Array.isArray(data)) throw new Error('History is unavailable. Please try again.');
    rows.push(...data);
    if (data.length < size) return rows;
  }
}
