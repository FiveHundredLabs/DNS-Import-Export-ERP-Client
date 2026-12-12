interface Page<Row> {
  data: readonly Row[];
  meta: { page: number; total: number; pageSize: number };
}

export async function collectPages<Row>(
  first: Page<Row>,
  fetchPage: (page: number) => Promise<Page<Row>>,
  identify: (row: Row) => string,
): Promise<Row[]> {
  const { total, pageSize } = first.meta;
  if (first.meta.page !== 1 || (total > 0 && pageSize < 1)) {
    throw new Error('The report API returned invalid pagination.');
  }
  const data = [...first.data];
  for (let page = 2; page <= Math.ceil(total / pageSize); page++) {
    const next = await fetchPage(page);
    if (next.meta.page !== page || next.meta.total !== total || next.meta.pageSize !== pageSize) {
      throw new Error('Report data changed during export. Please try again.');
    }
    data.push(...next.data);
  }
  if (data.length !== total || new Set(data.map(identify)).size !== total) {
    throw new Error('Report data changed during export. Please try again.');
  }
  return data;
}
