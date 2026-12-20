import { useQueryClient } from '@tanstack/react-query';
import { useViewGuard } from '../hooks/useViewGuard.js';
import { useWrite } from '../hooks/useWrite.js';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  AuthCard,
  Field,
  PasswordField,
  SubmitButton,
  styles,
} from '../features/auth/AuthForm.jsx';
import {
  authKey,
  authTransitionKey,
  announceAuthChange,
  withAuthLock,
  readAuthError,
  signIn,
} from '../features/auth/authApi.js';
import { loginSchema } from '../features/auth/authSchemas.js';
import { useAuth } from '../features/auth/useAuth.js';
import { safeReturnTo } from '../features/auth/returnTo.js';

export function LoginPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const queryClient = useQueryClient();
  const auth = useAuth();
  const returnTo = safeReturnTo(state?.returnTo);
  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: typeof state?.email === 'string' ? state.email : '', password: '' },
  });

  const captureView = useViewGuard();
  const transition = useWrite(authTransitionKey, {
    gcTime: 1000,
    mutationFn: ({ values, isCurrent }) =>
      withAuthLock(async () => {
        await queryClient.cancelQueries({ queryKey: authKey });
        const user = await signIn(values);
        await queryClient.cancelQueries({ queryKey: authKey });
        queryClient.setQueryData(authKey, user);
        announceAuthChange();
        toast.success(`Welcome, ${user.displayName}.`);
        if (isCurrent()) navigate(returnTo, { replace: true });
      }),
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: authKey });
    },
  });
  const busy = isSubmitting || transition.isPending;

  if (auth.data) return <Navigate to={returnTo} replace />;
  if (auth.isPending) return <p role="status">Checking your session…</p>;

  function clearServerError() {
    clearErrors('root.server');
  }

  async function onSubmit(values) {
    const isCurrent = captureView();
    try {
      await transition.mutateAsync({ values, isCurrent });
    } catch (error) {
      if (!isCurrent()) {
        toast.error(readAuthError(error).message);
        return;
      }
      const details = readAuthError(error);
      for (const [field, message] of Object.entries(details.fields)) {
        if (['email', 'password'].includes(field)) setError(field, { type: 'server', message });
      }
      setError('root.server', { message: details.message });
    } finally {
      transition.reset();
    }
  }

  return (
    <AuthCard
      title="Welcome back"
      description="Sign in to share and join the conversation."
      formError={errors.root?.server?.message}
      returnTo={returnTo}
      footer={
        <>
          New here?{' '}
          <Link to="/signup" state={{ returnTo }}>
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate aria-busy={busy}>
        <fieldset className={styles.form} disabled={busy}>
          <Field id="email" label="Email" error={errors.email?.message}>
            <input
              id="email"
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={254}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'email-description' : undefined}
              {...register('email', { onChange: clearServerError })}
            />
          </Field>
          <PasswordField
            register={register}
            autocomplete="current-password"
            onChange={clearServerError}
            error={errors.password?.message}
          />
          <SubmitButton submitting={busy}>Sign in</SubmitButton>
        </fieldset>
      </form>
    </AuthCard>
  );
}
