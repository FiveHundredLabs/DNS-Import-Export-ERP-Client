import axios from 'axios';
import { apiPost, type ApiSuccessResponse } from '../client';
import type {
  CreatePublicShareRequest,
  CreatePublicShareResponse,
  PublicDocumentResponse,
} from './public-documents.types';

const viteEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
const API_BASE_URL = (viteEnv?.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');

// Dedicated unauthenticated Axios instance for public document links so external visitors
// never trigger ERP token refresh, auth headers, or /login redirects.
const publicClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: false,
  headers: { 'Content-Type': 'application/json' },
});

export const publicDocumentsApi = {
  createShare: (payload: CreatePublicShareRequest) =>
    apiPost<CreatePublicShareResponse>('/public-documents/shares', payload, {
      suppressErrorToast: true,
    }),

  revokeShare: (shareId: string) =>
    apiPost<{ shareId: string; revokedAt: string }>(
      `/public-documents/shares/${encodeURIComponent(shareId)}/revoke`,
      {},
    ),

  getPublicDocument: async (token: string, signal?: AbortSignal): Promise<PublicDocumentResponse> => {
    const response = await publicClient.get<ApiSuccessResponse<PublicDocumentResponse>>(
      `/public/documents/${encodeURIComponent(token)}`,
      { signal },
    );
    return response.data.data;
  },
};
