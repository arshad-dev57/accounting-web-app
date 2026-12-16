'use client';

export const dynamic = 'force-dynamic';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  RefreshCw,
  Trash2,
  RotateCcw,
  CheckSquare,
  Square,
  AlertTriangle,
  Loader2,
  HardDrive,
  Upload,
  Cloud,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import AccessDenied from '@/components/AccessDenied';
import { usePermissions } from '@/lib/usePermissions';
import {
  backupApi,
  type BackupCompanyOption,
  type BackupDestination,
  type BackupJob,
} from '@/lib/backup-api';

function fmtBytes(bytes?: number | null): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString();
}

const STATUS_STYLE: Record<string, string> = {
  QUEUED: 'bg-slate-100 text-slate-700',
  PROCESSING: 'bg-blue-50 text-blue-700',
  COMPLETED: 'bg-emerald-50 text-emerald-700',
  FAILED: 'bg-red-50 text-red-700',
  RESTORING: 'bg-amber-50 text-amber-800',
};

function destinationOf(job: BackupJob): BackupDestination {
  return job.destination === 'local' ? 'local' : 'cloud';
}

export function BackupRestoreSettingsPage() {
  const { isAdmin, can, ready } = usePermissions();
  const canManage = isAdmin || can('settings.company.edit') || can('settings.users.view');

  const [companies, setCompanies] = useState<BackupCompanyOption[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [jobs, setJobs] = useState<BackupJob[]>([]);
  const [summary, setSummary] = useState<{
    totalBackups: number;
    totalSizeBytes: number;
    lastBackupAt: string | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState<BackupDestination | null>(null);
  const [createProgress, setCreateProgress] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [restoreJob, setRestoreJob] = useState<BackupJob | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [cRes, lRes] = await Promise.all([backupApi.listCompanies(), backupApi.list()]);
      setCompanies(cRes.companies || []);
      setJobs(lRes.jobs || []);
      setSummary(lRes.summary || null);
      if ((cRes.companies || []).length === 1) {
        setSelected(new Set([cRes.companies[0].id]));
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to load backups');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (!canManage) return;
    void load();
  }, [ready, canManage, load]);

  const selectedNames = useMemo(
    () => companies.filter((c) => selected.has(c.id)).map((c) => c.name),
    [companies, selected]
  );

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => setSelected(new Set(companies.map((c) => c.id)));
  const deselectAll = () => setSelected(new Set());

  const onCreate = async (destination: BackupDestination) => {
    if (!selected.size) {
      toast.error('Select at least one company');
      return;
    }
    setCreating(destination);
    setCreateProgress(destination === 'local' ? 'Creating local backup…' : 'Saving cloud backup…');
    try {
      const res = await backupApi.create([...selected], { destination });
      if (res.job) setJobs((prev) => [res.job, ...prev.filter((j) => j.id !== res.job.id)]);

      const readyJob = await backupApi.waitUntilReady(res.job.id, {
        onProgress: (job) => {
          setJobs((prev) => [job, ...prev.filter((j) => j.id !== job.id)]);
          setCreateProgress(
            `${job.progressPercent ?? 0}% — ${job.progressMessage || (destination === 'local' ? 'Preparing download' : 'Uploading to cloud storage')}`
          );
        },
      });

      if (destination === 'local') {
        setCreateProgress('Downloading backup to your computer…');
        await backupApi.downloadToComputer(readyJob.id, readyJob.fileName || undefined);
        toast.success('Local backup downloaded to your computer');
      } else {
        toast.success('Cloud backup saved on platform backup storage');
      }
      await load();
    } catch (err: any) {
      toast.error(err.message || 'Failed to create backup');
      await load();
    } finally {
      setCreating(null);
      setCreateProgress(null);
    }
  };

  const onDownload = async (job: BackupJob) => {
    setBusyId(`dl-${job.id}`);
    try {
      await backupApi.downloadToComputer(job.id, job.fileName || undefined);
      toast.success('Download started — save to Downloads, Desktop, USB, or external drive');
    } catch (err: any) {
      toast.error(err.message || 'Download failed');
    } finally {
      setBusyId(null);
    }
  };

  const onDelete = async (job: BackupJob) => {
    if (!window.confirm(`Delete backup "${job.name}"?`)) return;
    setBusyId(`del-${job.id}`);
    try {
      await backupApi.remove(job.id);
      toast.success('Backup deleted');
      await load();
    } catch (err: any) {
      toast.error(err.message || 'Delete failed');
    } finally {
      setBusyId(null);
    }
  };

  const onRestoreConfirm = async () => {
    if (!restoreJob) return;
    setBusyId(`rs-${restoreJob.id}`);
    try {
      await backupApi.restore(restoreJob.id);
      toast.success('Restore completed (a pre-restore snapshot was created first)');
      setRestoreJob(null);
      await load();
    } catch (err: any) {
      toast.error(err.message || 'Restore failed');
    } finally {
      setBusyId(null);
    }
  };

  const onUploadFromComputer = async () => {
    if (!selectedFile) {
      toast.error('Select a backup ZIP from your computer');
      return;
    }
    setUploading(true);
    try {
      const res = await backupApi.uploadFromComputer(selectedFile);
      toast.success('Local backup file uploaded. Confirm restore to apply it to the live database.');
      setSelectedFile(null);
      if (res.unauthorizedCompanyIds?.length) {
        toast.error(
          `Some companies in this file are not authorized and will be skipped (${res.unauthorizedCompanyIds.length})`
        );
      }
      await load();
      if (res.job) setRestoreJob(res.job);
    } catch (err: any) {
      toast.error(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  if (ready && !canManage) {
    return <AccessDenied />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <HardDrive className="w-5 h-5 text-[#014582]" />
            Backup & Restore
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Choose a local backup (download to your computer) or a cloud backup (saved on platform storage).
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-gray-100 bg-white p-4">
          <p className="text-xs font-medium text-gray-500">Last Backup Date</p>
          <p className="mt-1 text-lg font-semibold text-gray-900">{fmtDate(summary?.lastBackupAt)}</p>
        </div>
        <div className="rounded-xl border border-gray-100 bg-white p-4">
          <p className="text-xs font-medium text-gray-500">Total Backup Size</p>
          <p className="mt-1 text-lg font-semibold text-gray-900">
            {fmtBytes(summary?.totalSizeBytes)}
          </p>
        </div>
        <div className="rounded-xl border border-gray-100 bg-white p-4">
          <p className="text-xs font-medium text-gray-500">Total Backups</p>
          <p className="mt-1 text-lg font-semibold text-gray-900">{summary?.totalBackups ?? 0}</p>
        </div>
      </div>

      <div className="rounded-xl border border-gray-100 bg-white p-5">
        <h2 className="text-sm font-bold text-gray-900">Create Backup</h2>
        <p className="mt-1 text-xs text-gray-500">
          Select companies, then choose local download or cloud storage on the platform backup bucket.
        </p>

        {loading && !companies.length ? (
          <div className="py-8 text-center text-gray-400 text-sm">Loading companies…</div>
        ) : !companies.length ? (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            No companies available for backup. You need company admin/owner access.
          </div>
        ) : (
          <>
            {companies.length > 1 && (
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={selectAll}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#014582]"
                >
                  <CheckSquare className="w-3.5 h-3.5" /> Select All
                </button>
                <button
                  type="button"
                  onClick={deselectAll}
                  className="inline-flex items-center gap-1 text-xs font-medium text-gray-500"
                >
                  <Square className="w-3.5 h-3.5" /> Deselect All
                </button>
              </div>
            )}
            <div className="mt-3 space-y-2">
              {companies.map((c) => (
                <label
                  key={c.id}
                  className="flex items-center gap-3 rounded-lg border border-gray-200 px-3 py-2.5 hover:bg-gray-50 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selected.has(c.id)}
                    onChange={() => toggle(c.id)}
                    className="rounded border-gray-300 text-[#014582] focus:ring-[#014582]"
                  />
                  <span className="text-sm font-medium text-gray-800">{c.name}</span>
                </label>
              ))}
            </div>
            {selectedNames.length > 0 && (
              <p className="mt-3 text-xs text-gray-600">
                Selected: <span className="font-medium">{selectedNames.join(', ')}</span>
              </p>
            )}

            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                  <HardDrive className="h-4 w-4 text-[#014582]" />
                  Local Backup
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  Creates a ZIP and downloads it to your computer, USB, or external drive for offline safekeeping.
                </p>
                <button
                  type="button"
                  disabled={!!creating || !selected.size}
                  onClick={() => void onCreate('local')}
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#014582] bg-white px-4 py-2.5 text-sm font-semibold text-[#014582] hover:bg-blue-50 disabled:opacity-50"
                >
                  {creating === 'local' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                  {creating === 'local' ? 'Preparing download…' : 'Create & Download Local Backup'}
                </button>
              </div>

              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                  <Cloud className="h-4 w-4 text-[#014582]" />
                  Cloud Backup
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  Saves the ZIP on platform backup storage (object bucket). Restore anytime from history without uploading a file.
                </p>
                <button
                  type="button"
                  disabled={!!creating || !selected.size}
                  onClick={() => void onCreate('cloud')}
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#014582] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#01366a] disabled:opacity-50"
                >
                  {creating === 'cloud' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Cloud className="w-4 h-4" />}
                  {creating === 'cloud' ? 'Saving to cloud…' : 'Save Cloud Backup'}
                </button>
              </div>
            </div>

            {createProgress && (
              <p className="mt-3 flex items-center gap-2 text-xs text-gray-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#014582]" />
                {createProgress}
              </p>
            )}
          </>
        )}
      </div>

      <div className="rounded-xl border border-gray-100 bg-white p-5">
        <h2 className="text-sm font-bold text-gray-900">Restore from Local File</h2>
        <p className="mt-1 text-xs text-gray-500">
          Upload a previously downloaded local backup ZIP, then confirm restore into the live database.
          A pre-restore snapshot is created first.
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="file"
            accept=".zip,application/zip,application/x-zip-compressed"
            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
            className="block w-full text-sm text-gray-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#014582]/10 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-[#014582] hover:file:bg-[#014582]/15"
          />
          <button
            type="button"
            disabled={uploading || !selectedFile}
            onClick={() => void onUploadFromComputer()}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-[#014582] px-4 py-2.5 text-sm font-semibold text-[#014582] hover:bg-blue-50 disabled:opacity-50"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            Upload & Restore
          </button>
        </div>
        {selectedFile && (
          <p className="mt-2 text-xs text-gray-600">
            Selected: <span className="font-medium">{selectedFile.name}</span>
            {' · '}
            {fmtBytes(selectedFile.size)}
          </p>
        )}
      </div>

      <div className="rounded-xl border border-gray-100 bg-white overflow-hidden">
        <div className="border-b border-gray-100 px-5 py-3">
          <h2 className="text-sm font-bold text-gray-900">Backup History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-3 font-medium">Backup Name</th>
                <th className="px-4 py-3 font-medium">Destination</th>
                <th className="px-4 py-3 font-medium">Selected Companies</th>
                <th className="px-4 py-3 font-medium">Created Date</th>
                <th className="px-4 py-3 font-medium">File Size</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {!jobs.length ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-gray-400">
                    No backups yet
                  </td>
                </tr>
              ) : (
                jobs.map((job) => {
                  const destination = destinationOf(job);
                  return (
                    <tr key={job.id} className="border-t border-gray-100">
                      <td className="px-4 py-3">
                        <div className="font-medium text-gray-800">{job.name}</div>
                        {job.status !== 'COMPLETED' && job.progressMessage && (
                          <div className="text-xs text-gray-500">
                            {job.progressPercent ?? 0}% — {job.progressMessage}
                          </div>
                        )}
                        {job.errorMessage && (
                          <div className="text-xs text-red-600">{job.errorMessage}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                            destination === 'local'
                              ? 'bg-slate-100 text-slate-700'
                              : 'bg-sky-50 text-sky-700'
                          }`}
                        >
                          {destination === 'local' ? (
                            <HardDrive className="h-3 w-3" />
                          ) : (
                            <Cloud className="h-3 w-3" />
                          )}
                          {destination === 'local' ? 'Local' : 'Cloud'}
                        </span>
                        {destination === 'cloud' && job.storageProvider && (
                          <div className="mt-1 text-[10px] uppercase tracking-wide text-gray-400">
                            {job.storageProvider}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {(job.companies || []).map((c) => c.companyName).join(', ') || '—'}
                      </td>
                      <td className="px-4 py-3 text-gray-600">{fmtDate(job.createdAt)}</td>
                      <td className="px-4 py-3 text-gray-600">{fmtBytes(job.fileSizeBytes)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[job.status] || STATUS_STYLE.QUEUED}`}
                        >
                          {job.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            title="Download to Computer"
                            disabled={job.status !== 'COMPLETED' || busyId === `dl-${job.id}`}
                            onClick={() => void onDownload(job)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#014582] hover:underline disabled:opacity-40"
                          >
                            <Download className="w-3.5 h-3.5" /> Download
                          </button>
                          <button
                            type="button"
                            title="Restore"
                            disabled={job.status !== 'COMPLETED'}
                            onClick={() => setRestoreJob(job)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:underline disabled:opacity-40"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Restore
                          </button>
                          <button
                            type="button"
                            title="Delete"
                            disabled={['QUEUED', 'PROCESSING', 'RESTORING'].includes(job.status)}
                            onClick={() => void onDelete(job)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {restoreJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-amber-50 p-2 text-amber-700">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Confirm restore</h3>
                <p className="mt-2 text-sm text-gray-600">
                  Restoring <strong>{restoreJob.name}</strong> can overwrite existing records for:
                </p>
                <ul className="mt-2 list-disc pl-5 text-sm text-gray-700">
                  {(restoreJob.companies || []).map((c) => (
                    <li key={c.companyId}>{c.companyName}</li>
                  ))}
                </ul>
                <p className="mt-3 text-sm text-gray-600">
                  A pre-restore snapshot will be created automatically before changes are applied.
                  Other companies will not be affected.
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100"
                onClick={() => setRestoreJob(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === `rs-${restoreJob.id}`}
                onClick={() => void onRestoreConfirm()}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-500 disabled:opacity-60"
              >
                {busyId === `rs-${restoreJob.id}` && <Loader2 className="w-4 h-4 animate-spin" />}
                Restore Backup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function BackupRestoreSettingsPageDefault() {
  return <BackupRestoreSettingsPage />;
}
