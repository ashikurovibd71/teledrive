'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { registerSchema, type RegisterInput } from '@televault/shared';
import { Eye, EyeOff, Send, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useToast } from '@/components/providers';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';

export default function RegisterPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterInput) => {
    try {
      const res = await api.register(values);
      queryClient.setQueryData(['auth', 'me'], res);
      toast({
        variant: 'success',
        title: 'Account created',
        description: 'Connect your Telegram bot in Settings to start backing up.',
      });
      router.push('/');
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Registration failed',
        description: err instanceof Error ? err.message : 'Unable to register',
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
            Create your TeleVault account
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Self-hosted private photo vault & Android automation hub
          </p>
        </div>

        <Card>
          <CardContent className="p-6">
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label
                  htmlFor="reg-name"
                  className="mb-1.5 block text-sm font-medium text-ink"
                >
                  Full name
                </label>
                <Input
                  id="reg-name"
                  type="text"
                  autoComplete="name"
                  placeholder="Alex Rivera"
                  aria-invalid={errors.name ? 'true' : undefined}
                  aria-describedby={errors.name ? 'reg-name-err' : undefined}
                  {...register('name')}
                />
                {errors.name && (
                  <p
                    id="reg-name-err"
                    className="mt-1 text-xs text-rose-600 dark:text-rose-400"
                  >
                    {errors.name.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-email"
                  className="mb-1.5 block text-sm font-medium text-ink"
                >
                  Email address
                </label>
                <Input
                  id="reg-email"
                  type="email"
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="you@example.com"
                  aria-invalid={errors.email ? 'true' : undefined}
                  aria-describedby={errors.email ? 'reg-email-err' : undefined}
                  {...register('email')}
                />
                {errors.email && (
                  <p
                    id="reg-email-err"
                    className="mt-1 text-xs text-rose-600 dark:text-rose-400"
                  >
                    {errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-password"
                  className="mb-1.5 block text-sm font-medium text-ink"
                >
                  Password
                </label>
                <div className="relative">
                  <Input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    className="pr-10"
                    aria-invalid={errors.password ? 'true' : undefined}
                    aria-describedby="reg-pass-hint reg-pass-err"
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
                <p id="reg-pass-hint" className="mt-1 text-xs text-ink-muted">
                  Minimum 8 characters.
                </p>
                {errors.password && (
                  <p
                    id="reg-pass-err"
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
                <UserPlus aria-hidden="true" className="h-4 w-4" />
                {isSubmitting ? 'Creating account...' : 'Create account'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-sm text-ink-muted">
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-brand hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
