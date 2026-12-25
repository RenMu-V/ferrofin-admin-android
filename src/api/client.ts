import { invoke } from '@tauri-apps/api/core';
import type { ProfileStorePublic, ServerTestResult, ThemeMode } from './types';

export interface ApiRequestOptions {
  query?: Record<string, string | number | boolean | undefined | null>;
  timeoutMs?: number;
  expectText?: boolean;
}

interface ApiResponseOutput {
  status: number;
  contentType: string;
  data: unknown;
}

interface ImageBytesOutput {
  mimeType: string;
  dataBase64: string;
}

export function serializeQuery(
  query?: Record<string, string | number | boolean | undefined | null>
): Array<[string, string]> {
  if (!query) return [];
  const pairs: Array<[string, string]> = [];
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null) continue;
    pairs.push([k, String(v)]);
  }
  return pairs;
}

export function formatError(err: unknown): string {
  if (typeof err === 'string') return err;
  if (err instanceof Error) return err.message;
  try {
    return JSON.stringify(err);
  } catch {
    return '未知错误';
  }
}

export type ServerProtocol = 'https' | 'http';

export function splitProtocolAndHost(raw: string): {
  protocol: ServerProtocol | null;
  host: string;
} {
  const trimmed = raw.trim();
  if (/^https:\/\//i.test(trimmed)) {
    return { protocol: 'https', host: trimmed.replace(/^https:\/\//i, '') };
  }
  if (/^http:\/\//i.test(trimmed)) {
    return { protocol: 'http', host: trimmed.replace(/^http:\/\//i, '') };
  }
  return { protocol: null, host: trimmed };
}

export function composeServerUrl(protocol: ServerProtocol, hostInput: string): string {
  const { protocol: detected, host } = splitProtocolAndHost(hostInput);
  const cleanHost = host.replace(/^\/+/, '').trim();
  if (!cleanHost) return '';
  return `${detected ?? protocol}://${cleanHost}`;
}

export function toDataUri(mimeType: string, dataBase64: string): string {
  return `data:${mimeType || 'image/jpeg'};base64,${dataBase64}`;
}

export function base64ToUint8Array(dataBase64: string): Uint8Array {
  const clean = dataBase64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function base64ToBlobUrl(mimeType: string, dataBase64: string): string {
  const bytes = base64ToUint8Array(dataBase64);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mimeType || 'image/jpeg' });
  return URL.createObjectURL(blob);
}

async function rawRequest<T>(
  method: string,
  path: string,
  body?: unknown,
  opts?: ApiRequestOptions
): Promise<T> {
  const resp = await invoke<ApiResponseOutput>('api_request', {
    req: {
      method,
      path,
      query: serializeQuery(opts?.query),
      body: body === undefined ? null : body,
      timeoutMs: opts?.timeoutMs ?? null,
      expectText: Boolean(opts?.expectText),
    },
  });
  return resp.data as T;
}

export const ferrofinApi = {
  get<T>(path: string, opts?: ApiRequestOptions): Promise<T> {
    return rawRequest<T>('GET', path, undefined, opts);
  },
  getText(path: string, opts?: ApiRequestOptions): Promise<string> {
    return rawRequest<string>('GET', path, undefined, { ...opts, expectText: true });
  },
  post<T = unknown>(path: string, body?: unknown, opts?: ApiRequestOptions): Promise<T> {
    return rawRequest<T>('POST', path, body, opts);
  },
  put<T = unknown>(path: string, body?: unknown, opts?: ApiRequestOptions): Promise<T> {
    return rawRequest<T>('PUT', path, body, opts);
  },
  del<T = unknown>(path: string, opts?: ApiRequestOptions): Promise<T> {
    return rawRequest<T>('DELETE', path, undefined, opts);
  },
  async fetchImage(
    path: string,
    query?: Record<string, string | number | boolean | undefined | null>
  ): Promise<string> {
    const res = await invoke<ImageBytesOutput>('api_fetch_image', {
      path,
      query: serializeQuery(query),
    });
    return toDataUri(res.mimeType, res.dataBase64);
  },
  testConnection(serverUrl: string, apiKey: string): Promise<ServerTestResult> {
    return invoke<ServerTestResult>('test_connection', { serverUrl, apiKey });
  },
  listProfiles(): Promise<ProfileStorePublic> {
    return invoke<ProfileStorePublic>('list_profiles');
  },
  saveProfile(input: {
    id?: string;
    name: string;
    serverUrl: string;
    apiKey: string;
  }): Promise<ProfileStorePublic> {
    return invoke<ProfileStorePublic>('save_profile', { input });
  },
  deleteProfile(id: string): Promise<ProfileStorePublic> {
    return invoke<ProfileStorePublic>('delete_profile', { id });
  },
  setActiveProfile(id: string): Promise<ProfileStorePublic> {
    return invoke<ProfileStorePublic>('set_active_profile', { id });
  },
  setTheme(theme: ThemeMode): Promise<ThemeMode> {
    return invoke<ThemeMode>('set_theme', { theme });
  },
};
