import { useQuery } from '@tanstack/react-query';
import { searchApi } from './search.api';
import type { GlobalSearchEntityType } from './search.types';

export const searchKeys = {
  all: ['global-search'] as const,
  query: (q: string, limit: number, types?: GlobalSearchEntityType[]) =>
    ['global-search', q, limit, types?.join(',') ?? 'all'] as const,
};

export function useGlobalSearch(
  query: string,
  options?: {
    enabled?: boolean;
    limit?: number;
    types?: GlobalSearchEntityType[];
  },
) {
  const trimmed = query.trim();
  const limit = options?.limit ?? 5;
  const enabled = (options?.enabled ?? true) && trimmed.length >= 2;

  return useQuery({
    queryKey: searchKeys.query(trimmed.toLowerCase(), limit, options?.types),
    queryFn: ({ signal }) =>
      searchApi.globalSearch({ q: trimmed, limit, types: options?.types }, signal),
    enabled,
    staleTime: 30_000,
    gcTime: 60_000,
    retry: false,
    placeholderData: (previousData) => (trimmed.length >= 2 ? previousData : undefined),
  });
}
