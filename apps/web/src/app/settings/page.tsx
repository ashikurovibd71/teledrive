'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ALLOWED_MEDIA_MIME_TYPES,
  backupSettingsSchema,
  changePasswordSchema,
  telegramConfigSchema,
  updateProfileSchema,
  type BackupSettingsInput,
  type ChangePasswordInput,
  type TelegramConfigInput,
  type UpdateProfileInput,
} from '@televault/shared';
import {
  CheckCircle2,
  KeyRound,
  Laptop,
  Monitor,
  Moon,
  Send,
  ShieldCheck,
  Sun,
  Trash2,
  UserCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { AppShell } from '@/components/layout/app-shell';
import { useTheme, useToast, type ThemePreference } from '@/components/providers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/utils';

export default function SettingsPage() {
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const queryClient = useQueryClient();

  const authQuery = useQuery({ queryKey: ['auth', 'me'], queryFn: api.me });
  const tgQuery = useQuery({
    queryKey: ['telegram', 'config'],
    queryFn: api.getTelegramConfig,
  });
  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: api.getSettings,
  });
  const sessionsQuery = useQuery({
    queryKey: ['users', 'sessions'],
    queryFn: api.listSessions,
  });

  // Telegram Form
  const tgForm = useForm<TelegramConfigInput>({
    resolver: zodResolver(telegramConfigSchema),
    defaultValues: {
      botToken: '',
      channelId: '',
      uploadMode: 'DOCUMENT',
    },
  });

  useEffect(() => {
    if (tgQuery.data) {
      tgForm.reset({
        botToken: '',
        channelId: tgQuery.data.channelId,
        uploadMode: tgQuery.data.uploadMode,
      });
    }
  }, [tgQuery.data, tgForm]);

  const saveTgMutation = useMutation({
    mutationFn: (values: TelegramConfigInput) =>
      api.updateTelegramConfig({
        botToken: values.botToken?.trim() ? values.botToken.trim() : undefined,
        channelId: values.channelId.trim(),
        uploadMode: values.uploadMode,
      }),
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'Telegram configuration saved',
        description: 'Click "Test Connection" to verify channel permissions.',
      });
      tgForm.setValue('botToken', '');
      queryClient.invalidateQueries({ queryKey: ['telegram'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Failed to save Telegram settings',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const testTgMutation = useMutation({
    mutationFn: api.testTelegramConnection,
    onSuccess: (res) => {
      if (res.ok) {
        toast({
          variant: 'success',
          title: 'Telegram channel verified!',
          description: `Connected to ${res.channelTitle} via ${res.botUsername}`,
        });
      } else {
        toast({
          variant: 'error',
          title: 'Telegram verification failed',
          description: res.error || 'Check bot token and channel admin rights.',
        });
      }
      queryClient.invalidateQueries({ queryKey: ['telegram'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Connection test error',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  // Backup Preferences Form
  const settingsForm = useForm<BackupSettingsInput>({
    resolver: zodResolver(backupSettingsSchema),
  });

  useEffect(() => {
    if (settingsQuery.data) {
      settingsForm.reset({
        autoBackupEnabled: settingsQuery.data.autoBackupEnabled,
        defaultUploadMode: settingsQuery.data.defaultUploadMode,
        maxFileSizeMb: settingsQuery.data.maxFileSizeMb,
        allowedMimeTypes: settingsQuery.data.allowedMimeTypes as BackupSettingsInput['allowedMimeTypes'],
        wifiOnlyPreferred: settingsQuery.data.wifiOnlyPreferred,
        retryAttempts: settingsQuery.data.retryAttempts,
        retentionDaysTemp: settingsQuery.data.retentionDaysTemp,
        duplicatePolicy: settingsQuery.data.duplicatePolicy,
        autoDeleteTempFiles: settingsQuery.data.autoDeleteTempFiles,
      });
    }
  }, [settingsQuery.data, settingsForm]);

  const saveSettingsMutation = useMutation({
    mutationFn: (values: BackupSettingsInput) => api.updateSettings(values),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Backup preferences updated' });
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      queryClient.invalidateQueries({ queryKey: ['automation'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Failed to save preferences',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  // Profile Form
  const profileForm = useForm<UpdateProfileInput>({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: { name: '' },
  });

  useEffect(() => {
    if (authQuery.data?.user) {
      profileForm.reset({ name: authQuery.data.user.name });
    }
  }, [authQuery.data?.user, profileForm]);

  const saveProfileMutation = useMutation({
    mutationFn: (values: UpdateProfileInput) => api.updateProfile(values),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Account profile updated' });
      queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });

  // Change Password Form
  const passwordForm = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
  });

  const changePasswordMutation = useMutation({
    mutationFn: (values: ChangePasswordInput) => api.changePassword(values),
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'Password updated',
        description: 'Other active sessions have been signed out.',
      });
      passwordForm.reset();
      queryClient.invalidateQueries({ queryKey: ['users', 'sessions'] });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Password update failed',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const revokeSessionMutation = useMutation({
    mutationFn: (id: string) => api.revokeSession(id),
    onSuccess: () => {
      toast({ variant: 'info', title: 'Session revoked' });
      queryClient.invalidateQueries({ queryKey: ['users', 'sessions'] });
    },
  });

  const watchedMimes = settingsForm.watch('allowedMimeTypes') ?? [];

  const toggleMime = (mime: (typeof ALLOWED_MEDIA_MIME_TYPES)[number]) => {
    const current = new Set(watchedMimes);
    if (current.has(mime)) {
      if (current.size <= 1) return;
      current.delete(mime);
    } else {
      current.add(mime);
    }
    settingsForm.setValue(
      'allowedMimeTypes',
      Array.from(current) as BackupSettingsInput['allowedMimeTypes'],
      { shouldDirty: true },
    );
  };

  return (
    <AppShell
      title="Settings"
      subtitle="Manage Telegram bot integration, upload policies, appearance, and account security"
    >
      <div className="space-y-6">
        {/* Telegram Bot & Channel Configuration */}
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Telegram Bot & Private Channel</CardTitle>
              <CardDescription>
                Bot tokens are encrypted at rest with AES-256-GCM and never
                exposed to the browser
              </CardDescription>
            </div>
            {tgQuery.data?.isConnected ? (
              <Badge variant="success">
                <Wifi aria-hidden="true" className="h-3 w-3" />
                Connected ({tgQuery.data.channelTitle || tgQuery.data.channelId})
              </Badge>
            ) : (
              <Badge variant="warning">
                <WifiOff aria-hidden="true" className="h-3 w-3" />
                Not Verified
              </Badge>
            )}
          </CardHeader>
          <CardContent>
            {tgQuery.isLoading ? (
              <Skeleton className="h-44 w-full" />
            ) : (
              <form
                onSubmit={tgForm.handleSubmit((v) => saveTgMutation.mutate(v))}
                className="space-y-4"
              >
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label
                      htmlFor="tg-token"
                      className="mb-1.5 block text-xs font-medium text-ink"
                    >
                      Telegram Bot Token
                    </label>
                    <Input
                      id="tg-token"
                      type="password"
                      autoComplete="off"
                      placeholder={
                        tgQuery.data?.botTokenHint
                          ? `Saved (${tgQuery.data.botTokenHint}) — leave blank to keep`
                          : '123456789:ABCdef...'
                      }
                      {...tgForm.register('botToken')}
                    />
                    {tgForm.formState.errors.botToken && (
                      <p className="mt-1 text-xs text-rose-600">
                        {tgForm.formState.errors.botToken.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="tg-channel"
                      className="mb-1.5 block text-xs font-medium text-ink"
                    >
                      Private Channel ID
                    </label>
                    <Input
                      id="tg-channel"
                      type="text"
                      placeholder="-1001234567890"
                      {...tgForm.register('channelId')}
                    />
                    {tgForm.formState.errors.channelId && (
                      <p className="mt-1 text-xs text-rose-600">
                        {tgForm.formState.errors.channelId.message}
                      </p>
                    )}
                  </div>
                </div>

                <div className="max-w-sm">
                  <label
                    htmlFor="tg-mode"
                    className="mb-1.5 block text-xs font-medium text-ink"
                  >
                    Default Channel Delivery Method
                  </label>
                  <Select id="tg-mode" {...tgForm.register('uploadMode')}>
                    <option value="DOCUMENT">
                      sendDocument — Preserve original quality & EXIF
                    </option>
                    <option value="PHOTO">
                      sendPhoto — Telegram photo compression (max 10 MB)
                    </option>
                  </Select>
                </div>

                {tgQuery.data?.lastError && (
                  <p className="rounded-lg border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-400">
                    Last verification error: {tgQuery.data.lastError}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Button type="submit" disabled={saveTgMutation.isPending}>
                    <Send aria-hidden="true" className="h-3.5 w-3.5" />
                    {saveTgMutation.isPending
                      ? 'Saving...'
                      : 'Save Telegram Config'}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={
                      testTgMutation.isPending || !tgQuery.data?.configured
                    }
                    onClick={() => testTgMutation.mutate()}
                  >
                    <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                    {testTgMutation.isPending
                      ? 'Testing...'
                      : 'Test Connection'}
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>

        {/* Upload, Network & Storage Limits */}
        <Card>
          <CardHeader>
            <CardTitle>Upload & Network Preferences</CardTitle>
            <CardDescription>
              Configure file size limits, duplicate handling, retries, and
              temporary storage cleanup
            </CardDescription>
          </CardHeader>
          <CardContent>
            {settingsQuery.isLoading ? (
              <Skeleton className="h-48 w-full" />
            ) : (
              <form
                onSubmit={settingsForm.handleSubmit((v) =>
                  saveSettingsMutation.mutate(v),
                )}
                className="space-y-5"
              >
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label
                      htmlFor="set-maxsize"
                      className="mb-1.5 block text-xs font-medium text-ink"
                    >
                      Max File Size (MB, 0 = Unlimited)
                    </label>
                    <Input
                      id="set-maxsize"
                      type="number"
                      min={0}
                      max={2048}
                      {...settingsForm.register('maxFileSizeMb', {
                        valueAsNumber: true,
                      })}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="set-retries"
                      className="mb-1.5 block text-xs font-medium text-ink"
                    >
                      Queue Retry Attempts
                    </label>
                    <Input
                      id="set-retries"
                      type="number"
                      min={1}
                      max={10}
                      {...settingsForm.register('retryAttempts', {
                        valueAsNumber: true,
                      })}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="set-retention"
                      className="mb-1.5 block text-xs font-medium text-ink"
                    >
                      Temp Retention (Days)
                    </label>
                    <Input
                      id="set-retention"
                      type="number"
                      min={1}
                      max={30}
                      {...settingsForm.register('retentionDaysTemp', {
                        valueAsNumber: true,
                      })}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="set-dup"
                      className="mb-1.5 block text-xs font-medium text-ink"
                    >
                      Duplicate Policy
                    </label>
                    <Select
                      id="set-dup"
                      {...settingsForm.register('duplicatePolicy')}
                    >
                      <option value="SKIP">Skip SHA-256 duplicates</option>
                      <option value="ALLOW">Allow duplicate uploads</option>
                    </Select>
                  </div>
                </div>

                <fieldset className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <legend className="text-xs font-medium text-ink">
                      Allowed Photo & Video Formats (MIME)
                    </legend>
                    <button
                      type="button"
                      onClick={() =>
                        settingsForm.setValue(
                          'allowedMimeTypes',
                          [...ALLOWED_MEDIA_MIME_TYPES] as BackupSettingsInput['allowedMimeTypes'],
                          { shouldDirty: true },
                        )
                      }
                      className="text-[11px] font-medium text-brand hover:underline"
                    >
                      Enable all photos & videos
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {ALLOWED_MEDIA_MIME_TYPES.map((mime) => {
                      const active = watchedMimes.includes(mime);
                      return (
                        <label
                          key={mime}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
                            active
                              ? 'border-brand bg-brand-soft text-brand'
                              : 'border-line bg-card text-ink-muted'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => toggleMime(mime)}
                            className="h-3.5 w-3.5"
                          />
                          <span>
                            {mime
                              .replace('image/', 'IMG ')
                              .replace('video/', 'VID ')
                              .toUpperCase()}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                <div className="space-y-2.5 text-xs">
                  <label className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      {...settingsForm.register('wifiOnlyPreferred')}
                    />
                    <span className="text-ink">
                      Prefer Wi-Fi only for Android MacroDroid/Tasker backup
                      templates
                    </span>
                  </label>
                  <label className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      {...settingsForm.register('autoDeleteTempFiles')}
                    />
                    <span className="text-ink">
                      Automatically remove server temporary files immediately
                      after Telegram confirms upload
                    </span>
                  </label>
                </div>

                <Button
                  type="submit"
                  disabled={saveSettingsMutation.isPending}
                >
                  {saveSettingsMutation.isPending
                    ? 'Saving...'
                    : 'Save Upload Preferences'}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        {/* Appearance (3-state System / Light / Dark) */}
        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>
              Choose how TeleVault adapts to your system color scheme
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div
              role="radiogroup"
              aria-label="Color scheme preference"
              className="grid max-w-md grid-cols-3 gap-3"
            >
              {(
                [
                  { id: 'system', label: 'System', icon: Monitor },
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                ] as Array<{
                  id: ThemePreference;
                  label: string;
                  icon: React.ComponentType<{ className?: string }>;
                }>
              ).map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setTheme(opt.id)}
                    className={`flex flex-col items-center gap-2 rounded-xl border p-3 text-xs font-medium transition-colors ${
                      active
                        ? 'border-brand bg-brand-soft text-brand'
                        : 'border-line bg-card text-ink-muted hover:bg-subtle hover:text-ink'
                    }`}
                  >
                    <Icon aria-hidden="true" className="h-4 w-4" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Account & Security */}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Account Profile</CardTitle>
              <CardDescription>
                Update your display name for this TeleVault workspace
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={profileForm.handleSubmit((v) =>
                  saveProfileMutation.mutate(v),
                )}
                className="space-y-4"
              >
                <div>
                  <label
                    htmlFor="acc-email"
                    className="mb-1.5 block text-xs font-medium text-ink"
                  >
                    Email
                  </label>
                  <Input
                    id="acc-email"
                    value={authQuery.data?.user.email || ''}
                    disabled
                  />
                </div>
                <div>
                  <label
                    htmlFor="acc-name"
                    className="mb-1.5 block text-xs font-medium text-ink"
                  >
                    Full Name
                  </label>
                  <Input id="acc-name" {...profileForm.register('name')} />
                </div>
                <Button
                  type="submit"
                  disabled={saveProfileMutation.isPending}
                >
                  <UserCheck aria-hidden="true" className="h-3.5 w-3.5" />
                  Save Profile
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Security & Password</CardTitle>
              <CardDescription>
                Updating your password automatically revokes other active
                sessions
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={passwordForm.handleSubmit((v) =>
                  changePasswordMutation.mutate(v),
                )}
                className="space-y-4"
              >
                <div>
                  <label
                    htmlFor="sec-cur"
                    className="mb-1.5 block text-xs font-medium text-ink"
                  >
                    Current Password
                  </label>
                  <Input
                    id="sec-cur"
                    type="password"
                    autoComplete="current-password"
                    {...passwordForm.register('currentPassword')}
                  />
                </div>
                <div>
                  <label
                    htmlFor="sec-new"
                    className="mb-1.5 block text-xs font-medium text-ink"
                  >
                    New Password
                  </label>
                  <Input
                    id="sec-new"
                    type="password"
                    autoComplete="new-password"
                    {...passwordForm.register('newPassword')}
                  />
                  {passwordForm.formState.errors.newPassword && (
                    <p className="mt-1 text-xs text-rose-600">
                      {passwordForm.formState.errors.newPassword.message}
                    </p>
                  )}
                </div>
                <Button
                  type="submit"
                  disabled={changePasswordMutation.isPending}
                >
                  <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
                  Update Password
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Active Sessions */}
        <Card>
          <CardHeader>
            <CardTitle>Active Browser Sessions</CardTitle>
            <CardDescription>
              Review and revoke authenticated dashboard sessions
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-line text-xs">
              {(sessionsQuery.data ?? []).map((sess) => (
                <li
                  key={sess.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="flex items-center gap-3">
                    <Laptop
                      aria-hidden="true"
                      className="h-4 w-4 text-ink-muted"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-ink">
                          {sess.userAgent?.slice(0, 70) || 'Browser session'}
                        </span>
                        {sess.isCurrent && (
                          <Badge variant="brand">Current</Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-ink-muted">
                        IP: {sess.ipAddress || '—'} • Created{' '}
                        {formatDateTime(sess.createdAt)}
                      </p>
                    </div>
                  </div>
                  {!sess.isCurrent && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => revokeSessionMutation.mutate(sess.id)}
                    >
                      <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                      Revoke
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
