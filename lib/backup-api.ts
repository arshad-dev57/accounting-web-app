/**
 * Customer Backup & Restore API client.
 */
import { apiClient } from '@/lib/api-client';

function unwrap<T>(res: any, fallbackMsg = 'Request failed'): T {
  if (!res || res.success === false) {
    const msg =
      res?.message ||
      res?.data?.message ||
      (typeof res?.data === 'string' ? res.data : null) ||
      fallbackMsg;
    const err: any = new Error(msg);
    err.response = { data: { message: msg, code: res?.code }, status: res?.statusCode || 400 };
    throw err;
  }
  const body = res.data;
  if (body && typeof body === 'object' && 'data' in body) return body.data as T;
  return body as T;
}

export interface BackupCompanyOption {
  id: string;
  name: string;
  role?: string;
  isOwner?: boolean;
}

export type BackupDestination = 'local' | 'cloud';

export interface BackupJob {
  id: string;
  backupType: string;
  status: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'RESTORING' | string;
  name: string;
  fileName?: string | null;
  fileSizeBytes?: number | null;
  checksumSha256?: string | null;
  progressPercent?: number;
  progressMessage?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  completedAt?: string | null;
  expiresAt?: string | null;
  companies?: { companyId: string; companyName: string }[];
  isPreRestoreSnapshot?: boolean;
  /** local = for download to computer; cloud = kept on platform backup storage */
  destination?: BackupDestination | string;
  storageProvider?: string | null;
}

export interface BackupListResult {
  jobs: BackupJob[];
  summary: {
    totalBackups: number;
    totalSizeBytes: number;
    lastBackupAt: string | null;
    lastBackupId: string | null;
  };
}

export const backupApi = {
  async listCompanies(): Promise<{ companies: BackupCompanyOption[] }> {
    const res = await apiClient.get('/api/backups/companies');
    return unwrap(res);
  },

  async list(): Promise<BackupListResult> {
    const res = await apiClient.get('/api/backups');
    return unwrap(res);
  },

  async create(
    companyIds: string[],
    opts?: { name?: string; destination?: BackupDestination }
  ): Promise<{ job: BackupJob }> {
    const res = await apiClient.post('/api/backups', {
      companyIds,
      name: opts?.name,
      destination: opts?.destination || 'cloud',
    });
    return unwrap(res);
  },

  async get(id: string): Promise<{ job: BackupJob }> {
    const res = await apiClient.get(`/api/backups/${id}`);
    return unwrap(res);
  },

  /** Poll until the backup job finishes (or fails / times out). */
  async waitUntilReady(
    id: string,
    opts?: { timeoutMs?: number; intervalMs?: number; onProgress?: (job: BackupJob) => void }
  ): Promise<BackupJob> {
    const timeoutMs = opts?.timeoutMs ?? 10 * 60 * 1000;
    const intervalMs = opts?.intervalMs ?? 2000;
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      const { job } = await this.get(id);
      opts?.onProgress?.(job);
      if (job.status === 'COMPLETED') return job;
      if (job.status === 'FAILED') {
        throw new Error(job.errorMessage || 'Backup failed');
      }
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
    throw new Error('Backup is still processing. Refresh history and download when Completed.');
  },

  async remove(id: string): Promise<void> {
    const res = await apiClient.delete(`/api/backups/${id}`);
    unwrap(res, 'Delete failed');
  },

  async restore(id: string, opts?: { companyIds?: string[] }): Promise<any> {
    const res = await apiClient.post(`/api/backups/${id}/restore`, {
      confirm: true,
      companyIds: opts?.companyIds,
    });
    return unwrap(res);
  },

  async validate(id: string): Promise<any> {
    const res = await apiClient.post(`/api/backups/${id}/validate`, {});
    return unwrap(res);
  },

  /**
   * Upload a previously downloaded backup ZIP from the user's computer.
   * Registers it in backup history so it can be restored on the live cloud database.
   */
  async uploadFromComputer(file: File): Promise<{ job: BackupJob; unauthorizedCompanyIds?: string[] }> {
    if (!file) throw new Error('Select a backup ZIP file');
    const name = file.name.toLowerCase();
    if (!name.endsWith('.zip')) {
      throw new Error('Only Bisonstechs backup ZIP files are supported');
    }
    const form = new FormData();
    form.append('file', file, file.name);
    const res = await apiClient.post('/api/backups/upload', form);
    return unwrap(res);
  },

  /**
   * Download backup ZIP to the user's computer via browser download.
   */
  async downloadToComputer(id: string, fileName?: string): Promise<void> {
    const token =
      (typeof window !== 'undefined'
        ? localStorage.getItem('auth_token') ||
          localStorage.getItem('token') ||
          localStorage.getItem('accessToken')
        : null) || apiClient.getToken();
    const companyId =
      typeof window !== 'undefined'
        ? localStorage.getItem('bisonstechs_active_company_id') ||
          localStorage.getItem('active_company_id')
        : null;

    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${String(token).replace(/^"|"$/g, '')}`;
    if (companyId && companyId !== '__all__') headers['X-Company-Id'] = companyId;

    const res = await fetch(`/api/backups/${id}/download`, {
      headers,
      credentials: 'include',
      cache: 'no-store',
    });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || contentType.includes('application/json')) {
      const json = await res.json().catch(() => ({}));
      throw new Error(json?.message || `Download failed (${res.status})`);
    }

    const blob = await res.blob();
    if (!blob.size) {
      throw new Error('Download returned an empty file. Create a new backup and try again.');
    }
    const suggested =
      fileName ||
      res.headers.get('Content-Disposition')?.match(/filename="?([^"]+)"?/)?.[1] ||
      `Bisonstechs_Backup_${id.slice(0, 8)}.zip`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = suggested;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
