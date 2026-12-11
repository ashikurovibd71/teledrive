import type {
  ActivityLogDto,
  AlbumDetailDto,
  AlbumDto,
  AuthSessionResponse,
  AutomationDeviceDto,
  BackupFileDto,
  BackupJobDto,
  BackupSettingsDto,
  CreatedDeviceResponse,
  DashboardStatsDto,
  PaginatedResponse,
  SessionInfoDto,
  TelegramConfigDto,
  UserDto,
} from '@televault/shared';

// Use same-origin /api/v1 proxy rewrite in browser so cookies & previews always work seamlessly
export const API_BASE_URL = '/api/v1';

let csrfTokenMemory: string | null = null;

export function setCsrfToken(token: string | null): void {
  csrfTokenMemory = token;
}

export function getCsrfToken(): string | null {
  return csrfTokenMemory;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers);

  if (
    method !== 'GET' &&
    method !== 'HEAD' &&
    method !== 'OPTIONS' &&
    csrfTokenMemory
  ) {
    headers.set('X-CSRF-Token', csrfTokenMemory);
  }

  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      message?: string | string[];
    } | null;
    const msg = Array.isArray(body?.message)
      ? body.message.join(', ')
      : body?.message || `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

export const api = {
  // Auth
  registrationStatus: () =>
    request<{ allowRegistration: boolean; hasUsers: boolean }>(
      '/auth/registration-status',
    ),
  me: async () => {
    const data = await request<AuthSessionResponse>('/auth/me');
    setCsrfToken(data.csrfToken);
    return data;
  },
  login: async (payload: { email: string; password: string }) => {
    const data = await request<AuthSessionResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setCsrfToken(data.csrfToken);
    return data;
  },
  register: async (payload: {
    name: string;
    email: string;
    password: string;
  }) => {
    const data = await request<AuthSessionResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setCsrfToken(data.csrfToken);
    return data;
  },
  logout: async () => {
    await request<{ success: boolean }>('/auth/logout', { method: 'POST' });
    setCsrfToken(null);
  },

  // Users
  updateProfile: (payload: { name: string }) =>
    request<UserDto>('/users/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  changePassword: (payload: {
    currentPassword: string;
    newPassword: string;
  }) =>
    request<{ success: boolean }>('/users/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listSessions: () => request<SessionInfoDto[]>('/users/sessions'),
  revokeSession: (id: string) =>
    request<{ success: boolean }>(`/users/sessions/${id}`, {
      method: 'DELETE',
    }),

  // Dashboard
  getDashboard: () => request<DashboardStatsDto>('/dashboard'),

  // Uploads / Library
  listLibrary: (params: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') sp.set(k, String(v));
    }
    const qs = sp.toString();
    return request<PaginatedResponse<BackupFileDto>>(
      `/uploads${qs ? `?${qs}` : ''}`,
    );
  },
  getFileDetails: (id: string) => request<BackupFileDto>(`/uploads/${id}`),
  deleteFile: (id: string) =>
    request<{ success: boolean }>(`/uploads/${id}`, { method: 'DELETE' }),
  getPreviewUrl: (id: string) => `${API_BASE_URL}/uploads/${id}/preview`,

  uploadManualWithProgress: (
    files: File[],
    uploadMode: 'PHOTO' | 'DOCUMENT' | undefined,
    onProgress: (percent: number) => void,
  ): Promise<{
    items: Array<{
      file: BackupFileDto;
      jobId: string | null;
      duplicate: boolean;
    }>;
  }> => {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      for (const file of files) {
        formData.append('files', file);
      }
      if (uploadMode) {
        formData.append('uploadMode', uploadMode);
      }

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE_URL}/uploads/manual`);
      xhr.withCredentials = true;
      if (csrfTokenMemory) {
        xhr.setRequestHeader('X-CSRF-Token', csrfTokenMemory);
      }

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable) {
          onProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch {
            reject(new ApiError('Invalid server response', xhr.status));
          }
        } else {
          try {
            const err = JSON.parse(xhr.responseText) as {
              message?: string | string[];
            };
            const msg = Array.isArray(err.message)
              ? err.message.join(', ')
              : err.message || `Upload failed (${xhr.status})`;
            reject(new ApiError(msg, xhr.status));
          } catch {
            reject(new ApiError(`Upload failed (${xhr.status})`, xhr.status));
          }
        }
      };

      xhr.onerror = () => reject(new ApiError('Network error during upload', 0));
      xhr.send(formData);
    });
  },

  // Jobs / History
  listJobs: (params: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') sp.set(k, String(v));
    }
    const qs = sp.toString();
    return request<PaginatedResponse<BackupJobDto>>(
      `/jobs${qs ? `?${qs}` : ''}`,
    );
  },
  retryJob: (id: string) =>
    request<{ queued: boolean }>(`/jobs/${id}/retry`, { method: 'POST' }),
  cancelJob: (id: string) =>
    request<{ cancelled: boolean }>(`/jobs/${id}/cancel`, { method: 'POST' }),

  // Telegram
  getTelegramConfig: () => request<TelegramConfigDto>('/telegram/config'),
  updateTelegramConfig: (payload: {
    botToken?: string;
    channelId: string;
    uploadMode: 'PHOTO' | 'DOCUMENT';
  }) =>
    request<TelegramConfigDto>('/telegram/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  testTelegramConnection: () =>
    request<{
      ok: boolean;
      botUsername: string | null;
      channelTitle: string | null;
      channelId: string;
      error: string | null;
    }>('/telegram/test', { method: 'POST' }),

  // Settings
  getSettings: () => request<BackupSettingsDto>('/settings'),
  updateSettings: (payload: BackupSettingsDto) =>
    request<BackupSettingsDto>('/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Automation & Devices
  getAutomationOverview: () =>
    request<{
      autoBackupEnabled: boolean;
      wifiOnlyPreferred: boolean;
      defaultUploadMode: 'PHOTO' | 'DOCUMENT';
      maxFileSizeMb: number;
      duplicatePolicy: 'SKIP' | 'ALLOW';
      endpointUrl: string;
      devices: AutomationDeviceDto[];
    }>('/automation/overview'),
  toggleAutoBackup: (enabled: boolean) =>
    request<{ autoBackupEnabled: boolean }>('/automation/toggle', {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }),
  listDevices: () => request<AutomationDeviceDto[]>('/devices'),
  createDevice: (payload: {
    name: string;
    deviceIdentifier?: string;
    automationTool?: 'MACRODROID' | 'TASKER' | 'CUSTOM';
    dailyUploadLimit?: number;
    maxFileSizeMb?: number;
    watchedFolders?: string[];
  }) =>
    request<CreatedDeviceResponse>('/devices', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateDevice: (
    id: string,
    payload: Partial<{
      name: string;
      automationTool: 'MACRODROID' | 'TASKER' | 'CUSTOM';
      isActive: boolean;
      dailyUploadLimit: number;
      maxFileSizeMb: number;
      watchedFolders: string[];
    }>,
  ) =>
    request<AutomationDeviceDto>(`/devices/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  rotateDeviceKey: (id: string) =>
    request<CreatedDeviceResponse>(`/devices/${id}/rotate-key`, {
      method: 'POST',
    }),
  revokeDevice: (id: string) =>
    request<AutomationDeviceDto>(`/devices/${id}/revoke`, { method: 'POST' }),
  deleteDevice: (id: string) =>
    request<{ success: boolean }>(`/devices/${id}`, { method: 'DELETE' }),

  // Albums & Face Detection
  listAlbums: () => request<AlbumDto[]>('/albums'),
  getAlbum: (id: string) => request<AlbumDetailDto>(`/albums/${id}`),
  createAlbum: (payload: {
    name: string;
    description?: string;
    fileIds?: string[];
  }) =>
    request<AlbumDto>('/albums', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAlbum: (id: string, payload: { name: string; description?: string }) =>
    request<AlbumDto>(`/albums/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteAlbum: (id: string) =>
    request<{ success: boolean }>(`/albums/${id}`, { method: 'DELETE' }),
  addFilesToAlbum: (id: string, fileIds: string[]) =>
    request<{ added: number }>(`/albums/${id}/files`, {
      method: 'POST',
      body: JSON.stringify({ fileIds }),
    }),
  removeFileFromAlbum: (albumId: string, fileId: string) =>
    request<{ success: boolean }>(`/albums/${albumId}/files/${fileId}`, {
      method: 'DELETE',
    }),
  getUnscannedImages: (limit = 20) =>
    request<{ items: BackupFileDto[]; remaining: number }>(
      `/albums/faces/unscanned?limit=${limit}`,
    ),
  indexFaces: (payload: {
    fileId: string;
    faces: Array<{
      descriptor: number[];
      box: { x: number; y: number; width: number; height: number };
      confidence: number;
    }>;
  }) =>
    request<{ matchedAlbums: string[]; createdAlbums: number }>(
      '/albums/faces/index',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  getAlbumDownloadUrl: (id: string) => `${API_BASE_URL}/albums/${id}/download`,
  createAlbumShareLink: (id: string) =>
    request<{ token: string; expiresAt: string }>(`/albums/${id}/share`, {
      method: 'POST',
    }),
  getSharedAlbum: (token: string) =>
    request<{
      name: string;
      expiresAt: string;
      files: Array<{
        id: string;
        originalFilename: string;
        mimeType: string;
        createdAt: string;
      }>;
    }>(`/shared-albums/${token}`),
  getSharedPreviewUrl: (token: string, fileId: string) =>
    `${API_BASE_URL}/shared-albums/${token}/preview/${fileId}`,
};

export type { ActivityLogDto };
