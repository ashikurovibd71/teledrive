'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createDeviceSchema,
  type AutomationDeviceDto,
  type CreateDeviceInput,
} from '@televault/shared';
import {
  Check,
  Copy,
  FolderOpen,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldOff,
  Smartphone,
  Trash2,
} from 'lucide-react';
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { AppShell } from '@/components/layout/app-shell';
import { useToast } from '@/components/providers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { ModalDialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { formatRelativeTime } from '@/lib/utils';

export default function AutomationPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [revealedKey, setRevealedKey] = useState<{
    deviceName: string;
    apiKey: string;
  } | null>(null);
  const [editingDevice, setEditingDevice] =
    useState<AutomationDeviceDto | null>(null);
  const [editFolders, setEditFolders] = useState('');
  const [editDailyLimit, setEditDailyLimit] = useState(500);
  const [editMaxSizeMb, setEditMaxSizeMb] = useState(25);
  const [guideTab, setGuideTab] = useState<'macrodroid' | 'tasker'>(
    'macrodroid',
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const overviewQuery = useQuery({
    queryKey: ['automation', 'overview'],
    queryFn: api.getAutomationOverview,
  });

  const toggleMutation = useMutation({
    mutationFn: (enabled: boolean) => api.toggleAutoBackup(enabled),
    onSuccess: (data) => {
      toast({
        variant: 'info',
        title: data.autoBackupEnabled
          ? 'Automatic Android backups enabled'
          : 'Automatic Android backups paused',
      });
      queryClient.invalidateQueries({ queryKey: ['automation'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Failed to update backup switch',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateDeviceInput>({
    resolver: zodResolver(createDeviceSchema),
    defaultValues: {
      automationTool: 'MACRODROID',
      dailyUploadLimit: 0,
      maxFileSizeMb: 0,
      watchedFolders: ['/DCIM/Camera', '/Pictures/Screenshots'],
    },
  });

  const onCreateDevice = async (values: CreateDeviceInput) => {
    try {
      const res = await api.createDevice(values);
      setCreateOpen(false);
      reset();
      setRevealedKey({
        deviceName: res.device.name,
        apiKey: res.apiKey,
      });
      queryClient.invalidateQueries({ queryKey: ['automation'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to register device',
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const rotateMutation = useMutation({
    mutationFn: (id: string) => api.rotateDeviceKey(id),
    onSuccess: (res) => {
      setRevealedKey({
        deviceName: res.device.name,
        apiKey: res.apiKey,
      });
      queryClient.invalidateQueries({ queryKey: ['automation'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Key rotation failed',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => api.revokeDevice(id),
    onSuccess: () => {
      toast({ variant: 'info', title: 'Device API key revoked' });
      queryClient.invalidateQueries({ queryKey: ['automation'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteDevice(id),
    onSuccess: () => {
      toast({ variant: 'info', title: 'Device removed' });
      queryClient.invalidateQueries({ queryKey: ['automation'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const updateDeviceMutation = useMutation({
    mutationFn: () => {
      if (!editingDevice) throw new Error('No device selected');
      const folders = editFolders
        .split('\n')
        .map((f) => f.trim())
        .filter(Boolean);
      return api.updateDevice(editingDevice.id, {
        watchedFolders: folders.length > 0 ? folders : ['/DCIM/Camera'],
        dailyUploadLimit: editDailyLimit,
        maxFileSizeMb: editMaxSizeMb,
      });
    },
    onSuccess: () => {
      toast({ variant: 'success', title: 'Device policy updated' });
      setEditingDevice(null);
      queryClient.invalidateQueries({ queryKey: ['automation'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Failed to update device',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const openEditModal = (device: AutomationDeviceDto) => {
    setEditingDevice(device);
    setEditFolders(device.watchedFolders.join('\n'));
    setEditDailyLimit(device.dailyUploadLimit);
    setEditMaxSizeMb(device.maxFileSizeMb);
  };

  const overview = overviewQuery.data;

  return (
    <AppShell
      title="Android Automation"
      subtitle="Configure MacroDroid or Tasker on Android to push new photos automatically"
      actions={
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus aria-hidden="true" className="h-4 w-4" />
          Register Device
        </Button>
      }
    >
      {overviewQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : !overview ? null : (
        <div className="space-y-6">
          {/* Global Backup Toggle & Policy Summary */}
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-sm font-semibold text-ink">
                    Automatic Android Backup Endpoint
                  </h2>
                  <Badge
                    variant={
                      overview.autoBackupEnabled ? 'success' : 'warning'
                    }
                  >
                    {overview.autoBackupEnabled ? 'Active' : 'Paused'}
                  </Badge>
                </div>
                <p className="text-xs text-ink-muted">
                  Web browsers cannot continuously watch Android Gallery folders
                  in the background. Use MacroDroid or Tasker on Android to
                  monitor folders and POST new photos to TeleVault.
                </p>
              </div>
              <Button
                variant={overview.autoBackupEnabled ? 'secondary' : 'primary'}
                disabled={toggleMutation.isPending}
                onClick={() =>
                  toggleMutation.mutate(!overview.autoBackupEnabled)
                }
              >
                {overview.autoBackupEnabled
                  ? 'Pause Auto-Backup'
                  : 'Enable Auto-Backup'}
              </Button>
            </CardContent>
          </Card>

          {/* Registered Devices */}
          <Card>
            <CardHeader>
              <CardTitle>Registered Android Devices</CardTitle>
              <CardDescription>
                Each device authenticates via a unique hashed X-Device-Key with
                per-device quotas
              </CardDescription>
            </CardHeader>
            <CardContent>
              {overview.devices.length === 0 ? (
                <EmptyState
                  icon={Smartphone}
                  title="No Android devices registered"
                  description="Register your phone to generate a scoped X-Device-Key for MacroDroid or Tasker."
                  action={
                    <Button onClick={() => setCreateOpen(true)}>
                      <Plus aria-hidden="true" className="h-4 w-4" />
                      Register First Device
                    </Button>
                  }
                />
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {overview.devices.map((dev) => {
                    const quotaPct = Math.min(
                      100,
                      Math.round(
                        (dev.uploadsToday / Math.max(1, dev.dailyUploadLimit)) *
                          100,
                      ),
                    );
                    return (
                      <div
                        key={dev.id}
                        className="flex flex-col justify-between gap-4 rounded-xl border border-line bg-muted-surface/30 p-4"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                                <Smartphone
                                  aria-hidden="true"
                                  className="h-4 w-4"
                                />
                              </div>
                              <div>
                                <p className="text-sm font-semibold text-ink">
                                  {dev.name}
                                </p>
                                <p className="text-xs text-ink-muted">
                                  {dev.automationTool} • Key{' '}
                                  <code className="font-mono">
                                    {dev.apiKeyPrefix}•••
                                  </code>
                                </p>
                              </div>
                            </div>
                            <Badge variant={dev.isActive ? 'success' : 'danger'}>
                              {dev.isActive ? 'Active' : 'Revoked'}
                            </Badge>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div className="rounded-lg border border-line bg-card p-2.5">
                              <span className="text-ink-muted">Last Seen</span>
                              <p className="mt-0.5 font-medium text-ink">
                                {formatRelativeTime(dev.lastSeenAt)}
                              </p>
                            </div>
                            <div className="rounded-lg border border-line bg-card p-2.5">
                              <span className="text-ink-muted">Last Sync</span>
                              <p className="mt-0.5 font-medium text-ink">
                                {formatRelativeTime(dev.lastSyncAt)}
                              </p>
                            </div>
                          </div>

                          <div className="space-y-1 text-xs">
                            <div className="flex justify-between text-ink-muted">
                              <span>
                                Today&apos;s quota ({dev.uploadsToday} /{' '}
                                {dev.dailyUploadLimit === 0
                                  ? 'Unlimited'
                                  : dev.dailyUploadLimit}
                                )
                              </span>
                              <span>
                                {dev.maxFileSizeMb === 0
                                  ? 'Unlimited file size'
                                  : `Max ${dev.maxFileSizeMb} MB/file`}
                              </span>
                            </div>
                            {dev.dailyUploadLimit > 0 && (
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                                <div
                                  style={{ width: `${quotaPct}%` }}
                                  className="h-full rounded-full bg-brand"
                                />
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {dev.watchedFolders.map((folder) => (
                              <span
                                key={folder}
                                className="inline-flex items-center gap-1 rounded-md border border-line bg-card px-2 py-0.5 font-mono text-[11px] text-ink-muted"
                              >
                                <FolderOpen
                                  aria-hidden="true"
                                  className="h-3 w-3"
                                />
                                {folder}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openEditModal(dev)}
                          >
                            Configure
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => rotateMutation.mutate(dev.id)}
                          >
                            <RefreshCw
                              aria-hidden="true"
                              className="h-3.5 w-3.5"
                            />
                            Rotate Key
                          </Button>
                          {dev.isActive && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => revokeMutation.mutate(dev.id)}
                            >
                              <ShieldOff
                                aria-hidden="true"
                                className="h-3.5 w-3.5"
                              />
                              Revoke
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="ml-auto text-rose-600 hover:text-rose-700"
                            onClick={() => deleteMutation.mutate(dev.id)}
                            aria-label={`Delete ${dev.name}`}
                          >
                            <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* MacroDroid / Tasker Setup Guide */}
          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Android Automation Setup Instructions</CardTitle>
                <CardDescription>
                  Step-by-step HTTP multipart configuration for MacroDroid &
                  Tasker
                </CardDescription>
              </div>
              <div
                role="tablist"
                aria-label="Automation tool guide"
                className="inline-flex rounded-lg border border-line bg-muted-surface p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={guideTab === 'macrodroid'}
                  onClick={() => setGuideTab('macrodroid')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                    guideTab === 'macrodroid'
                      ? 'bg-card text-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  MacroDroid
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={guideTab === 'tasker'}
                  onClick={() => setGuideTab('tasker')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                    guideTab === 'tasker'
                      ? 'bg-card text-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Tasker
                </button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-muted-surface/50 p-3">
                <div>
                  <span className="font-medium text-ink-muted">
                    Upload Endpoint (POST multipart/form-data)
                  </span>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-brand">
                    {overview.endpointUrl}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => copyText('endpoint', overview.endpointUrl)}
                >
                  {copiedId === 'endpoint' ? (
                    <Check aria-hidden="true" className="h-3.5 w-3.5" />
                  ) : (
                    <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                  )}
                  {copiedId === 'endpoint' ? 'Copied' : 'Copy URL'}
                </Button>
              </div>

              {guideTab === 'macrodroid' ? (
                <ol className="list-decimal space-y-2.5 pl-5 text-ink">
                  <li>
                    <strong>Trigger:</strong> Add <em>Files &rarr; File Operation</em>{' '}
                    (File Created / Moved To) watching{' '}
                    <code>/storage/emulated/0/DCIM/Camera</code>.
                  </li>
                  <li>
                    <strong>Constraints:</strong> Add{' '}
                    <em>Wi-Fi State &rarr; Connected</em> (recommended) and
                    regex filename check{' '}
                    <code>.*\.(jpg|jpeg|png|webp|heic)$</code>.
                  </li>
                  <li>
                    <strong>Action:</strong> Add{' '}
                    <em>Connectivity &rarr; HTTP Request</em> with method{' '}
                    <code>POST</code> to the endpoint above.
                  </li>
                  <li>
                    <strong>Header:</strong> Set{' '}
                    <code>X-Device-Key: &lt;YOUR_DEVICE_API_KEY&gt;</code>.
                  </li>
                  <li>
                    <strong>Multipart Form Fields:</strong>
                    <ul className="mt-1 list-disc space-y-1 pl-4 font-mono text-[11px] text-ink-muted">
                      <li>file = [file_path] (File upload)</li>
                      <li>source = ANDROID_MACRODROID</li>
                      <li>deviceId = &lt;optional device UUID&gt;</li>
                      <li>idempotencyKey = [file_name]_[file_size]</li>
                    </ul>
                  </li>
                </ol>
              ) : (
                <ol className="list-decimal space-y-2.5 pl-5 text-ink">
                  <li>
                    <strong>Profile Event:</strong> Create{' '}
                    <em>Event &rarr; File &rarr; File Modified</em> on{' '}
                    <code>DCIM/Camera</code> (filter image extensions).
                  </li>
                  <li>
                    <strong>State Constraint:</strong> Add{' '}
                    <em>State &rarr; Net &rarr; Wifi Connected</em> to avoid
                    mobile data usage.
                  </li>
                  <li>
                    <strong>Task Action:</strong> Use{' '}
                    <em>Net &rarr; HTTP Request</em> (Method: <code>POST</code>
                    ).
                  </li>
                  <li>
                    <strong>Headers:</strong>{' '}
                    <code>X-Device-Key:&lt;YOUR_DEVICE_API_KEY&gt;</code>
                  </li>
                  <li>
                    <strong>File / Form Data:</strong> Send multipart file under
                    field name <code>file</code>, plus form fields{' '}
                    <code>source=ANDROID_TASKER</code> and{' '}
                    <code>idempotencyKey=%evtprm1_%filesize</code>.
                  </li>
                </ol>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Register Device Modal */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Register Android Device"
        description="Creates a scoped API key for MacroDroid or Tasker"
      >
        <form onSubmit={handleSubmit(onCreateDevice)} className="space-y-4">
          <div>
            <label
              htmlFor="dev-name"
              className="mb-1 block text-xs font-medium text-ink"
            >
              Device Name
            </label>
            <Input
              id="dev-name"
              placeholder="Pixel 9 Pro"
              {...register('name')}
            />
            {errors.name && (
              <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="dev-tool"
              className="mb-1 block text-xs font-medium text-ink"
            >
              Automation Tool
            </label>
            <Select id="dev-tool" {...register('automationTool')}>
              <option value="MACRODROID">MacroDroid</option>
              <option value="TASKER">Tasker</option>
              <option value="CUSTOM">Custom HTTP Client</option>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="dev-limit"
                className="mb-1 block text-xs font-medium text-ink"
              >
                Daily Upload Limit (0 = Unlimited)
              </label>
              <Input
                id="dev-limit"
                type="number"
                min={0}
                max={1000000}
                {...register('dailyUploadLimit', { valueAsNumber: true })}
              />
            </div>
            <div>
              <label
                htmlFor="dev-size"
                className="mb-1 block text-xs font-medium text-ink"
              >
                Max File Size (MB, 0 = Unlimited)
              </label>
              <Input
                id="dev-size"
                type="number"
                min={0}
                max={2048}
                {...register('maxFileSizeMb', { valueAsNumber: true })}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Registering...' : 'Generate Device Key'}
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* One-time API Key Reveal Modal */}
      <ModalDialog
        open={Boolean(revealedKey)}
        onClose={() => setRevealedKey(null)}
        title="Save Your Device API Key"
        description={`For "${revealedKey?.deviceName}" — shown only once`}
      >
        {revealedKey && (
          <div className="space-y-4 text-xs">
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-800 dark:text-amber-300">
              <ShieldAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                TeleVault stores only a cryptographic hash of this key. Copy it
                into MacroDroid or Tasker now — you will not be able to view it
                again.
              </p>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-muted-surface p-3">
              <code className="break-all font-mono text-xs font-semibold text-ink">
                {revealedKey.apiKey}
              </code>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => copyText('revealed', revealedKey.apiKey)}
              >
                {copiedId === 'revealed' ? (
                  <Check aria-hidden="true" className="h-3.5 w-3.5" />
                ) : (
                  <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                )}
                {copiedId === 'revealed' ? 'Copied' : 'Copy'}
              </Button>
            </div>
            <div className="flex justify-end">
              <Button onClick={() => setRevealedKey(null)}>Done</Button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Edit Device Folders & Limits Modal */}
      <ModalDialog
        open={Boolean(editingDevice)}
        onClose={() => setEditingDevice(null)}
        title={`Configure ${editingDevice?.name || 'Device'}`}
        description="Update watched Android folders and upload quotas"
      >
        <div className="space-y-4 text-xs">
          <div>
            <label
              htmlFor="edit-folders"
              className="mb-1 block font-medium text-ink"
            >
              Watched Folders (one per line)
            </label>
            <textarea
              id="edit-folders"
              rows={4}
              value={editFolders}
              onChange={(e) => setEditFolders(e.target.value)}
              className="w-full rounded-lg border border-line bg-canvas p-2.5 font-mono text-xs text-ink focus:border-brand focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="edit-daily"
                className="mb-1 block font-medium text-ink"
              >
                Daily Upload Limit (0 = Unlimited)
              </label>
              <Input
                id="edit-daily"
                type="number"
                min={0}
                max={1000000}
                value={editDailyLimit}
                onChange={(e) => setEditDailyLimit(Number(e.target.value))}
              />
            </div>
            <div>
              <label
                htmlFor="edit-maxsize"
                className="mb-1 block font-medium text-ink"
              >
                Max File Size (MB, 0 = Unlimited)
              </label>
              <Input
                id="edit-maxsize"
                type="number"
                min={0}
                max={2048}
                value={editMaxSizeMb}
                onChange={(e) => setEditMaxSizeMb(Number(e.target.value))}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setEditingDevice(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={updateDeviceMutation.isPending}
              onClick={() => updateDeviceMutation.mutate()}
            >
              Save Changes
            </Button>
          </div>
        </div>
      </ModalDialog>
    </AppShell>
  );
}
