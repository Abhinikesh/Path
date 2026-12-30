import { Button } from '@/components/ui';

export interface GoogleSignInButtonProps {
  loading?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

/**
 * Official Google OAuth button using tokenized brand-mark colors from tokens.css.
 */
export function GoogleSignInButton({
  loading = false,
  disabled = false,
  onClick,
}: GoogleSignInButtonProps) {
  return (
    <Button
      variant="secondary"
      size="lg"
      fullWidth
      loading={loading}
      disabled={disabled}
      onClick={onClick}
    >
      {!loading ? (
        <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true">
          <path
            fill="var(--oauth-google-blue)"
            d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88Z"
          />
          <path
            fill="var(--oauth-google-green)"
            d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3.01c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A11.99 11.99 0 0 0 12 24Z"
          />
          <path
            fill="var(--oauth-google-yellow)"
            d="M5.28 14.29A7.18 7.18 0 0 1 4.9 12c0-.8.14-1.57.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1Z"
          />
          <path
            fill="var(--oauth-google-red)"
            d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A11.99 11.99 0 0 0 1.28 6.61l4 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"
          />
        </svg>
      ) : null}
      <span>Continue with Google</span>
    </Button>
  );
}
