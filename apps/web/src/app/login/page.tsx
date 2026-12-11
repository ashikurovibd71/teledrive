'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { loginSchema, type LoginInput } from '@televault/shared';
import { Eye, EyeOff, Lock, Send } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useToast } from '@/components/providers';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [showPassword, setShowPassword] = useState(false);

  const regStatus = useQuery({
    queryKey: ['auth', 'registration-status'],
    queryFn: api.registrationStatus,
  });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginInput) => {
    try {
      const res = await api.login(values);
      queryClient.setQueryData(['auth', 'me'], res);
      toast({ variant: 'success', title: 'Welcome back to TeleVault' });
      router.push('/');
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Sign in failed',
        description:
          err instanceof Error ? err.message : 'Check your credentials',
      });
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted-surface/50 px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-white shadow-sm">
            <Send aria-hidden="true" className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-ink">
            Sign in to TeleVault
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Personal photo backup & Telegram automation console
          </p>
        </div>

        <Card>
          <CardContent className="p-6">
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-sm font-medium text-ink"
                >
                  Email address
                </label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="you@example.com"
                  aria-invalid={errors.email ? 'true' : undefined}
                  aria-describedby={errors.email ? 'login-email-err' : undefined}
                  {...register('email')}
                />
                {errors.email && (
                  <p
                    id="login-email-err"
                    className="mt-1 text-xs text-rose-600 dark:text-rose-400"
                  >
                    {errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="login-password"
                    className="block text-sm font-medium text-ink"
                  >
                    Password
                  </label>
                </div>
                <div className="relative">
                  <Input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    className="pr-10"
                    aria-invalid={errors.password ? 'true' : undefined}
                    aria-describedby={
                      errors.password ? 'login-pass-err' : undefined
                    }
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-ink-muted hover:text-ink"
                  >
                    {showPassword ? (
                      <EyeOff aria-hidden="true" className="h-4 w-4" />
                    ) : (
                      <Eye aria-hidden="true" className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p
                    id="login-pass-err"
                    className="mt-1 text-xs text-rose-600 dark:text-rose-400"
                  >
                    {errors.password.message}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full"
                size="lg"
              >
                <Lock aria-hidden="true" className="h-4 w-4" />
                {isSubmitting ? 'Signing in...' : 'Sign in'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {regStatus.data?.allowRegistration && (
          <p className="text-center text-sm text-ink-muted">
            First time deploying TeleVault?{' '}
            <Link
              href="/register"
              className="font-medium text-brand hover:underline"
            >
              Create an account
            </Link>
          </p>
        )}
      </div>
    </main>
  );
}
