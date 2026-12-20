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
  createAccount,
  authTransitionKey,
  withAuthLock,
  readAuthError,
} from '../features/auth/authApi.js';
import { signupSchema } from '../features/auth/authSchemas.js';
import { minSignupPasswordLength } from '../../../shared/inputPolicy.js';
import { useAuth } from '../features/auth/useAuth.js';
import { safeReturnTo } from '../features/auth/returnTo.js';

export function SignupPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const returnTo = safeReturnTo(state?.returnTo);
  const auth = useAuth();
  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(signupSchema),
    defaultValues: { displayName: '', username: '', email: '', password: '' },
  });

  const captureView = useViewGuard();
  const transition = useWrite(authTransitionKey, {
    gcTime: 1000,
    mutationFn: ({ values, isCurrent }) =>
      withAuthLock(async () => {
        await createAccount(values);
        toast.success('Account created. Sign in to continue.');
        if (isCurrent())
          navigate('/login', { replace: true, state: { email: values.email, returnTo } });
      }),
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
        if (['displayName', 'username', 'email', 'password'].includes(field)) {
          setError(field, { type: 'server', message });
        }
      }
      setError('root.server', { message: details.message });
    } finally {
      transition.reset();
    }
  }

  return (
    <AuthCard
      title="Create your account"
      description="Join Fragment to share pieces of your everyday life."
      formError={errors.root?.server?.message}
      returnTo={returnTo}
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" state={{ returnTo }}>
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate aria-busy={busy}>
        <fieldset className={styles.form} disabled={busy}>
          <Field id="displayName" label="Display name" error={errors.displayName?.message}>
            <input
              id="displayName"
              autoComplete="name"
              maxLength={60}
              aria-invalid={Boolean(errors.displayName)}
              aria-describedby={errors.displayName ? 'displayName-description' : undefined}
              {...register('displayName', { onChange: clearServerError })}
            />
          </Field>
          <Field
            id="username"
            label="Username"
            error={errors.username?.message}
            hint="3–24 letters, numbers or underscores."
          >
            <input
              id="username"
              autoComplete="nickname"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={24}
              aria-invalid={Boolean(errors.username)}
              aria-describedby="username-description"
              {...register('username', { onChange: clearServerError })}
            />
          </Field>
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
            autocomplete="new-password"
            onChange={clearServerError}
            error={errors.password?.message}
            hint={`Use at least ${minSignupPasswordLength} characters.`}
          />
          <SubmitButton submitting={busy}>Create account</SubmitButton>
        </fieldset>
      </form>
    </AuthCard>
  );
}
