import { apiGet } from '../client';
import type { GlobalSearchEntityType, GlobalSearchResponse } from './search.types';

export interface GlobalSearchParams {
  q: string;
  types?: GlobalSearchEntityType[];
  limit?: number;
}

export const searchApi = {
  globalSearch: (params: GlobalSearchParams, signal?: AbortSignal) => {
    const queryParams: Record<string, string | number> = {
      q: params.q.trim(),
      limit: params.limit ?? 5,
    };
    if (params.types?.length) {
      queryParams.types = params.types.join(',');
    }
    return apiGet<GlobalSearchResponse>('/search/global', {
      params: queryParams,
      signal,
    });
  },
};
