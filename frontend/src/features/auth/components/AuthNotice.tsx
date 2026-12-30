import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface AuthNoticeProps {
  tone: 'info' | 'error' | 'success';
  message: string;
  className?: string;
}

export function AuthNotice({ tone, message, className }: AuthNoticeProps) {
  const Icon = tone === 'error' ? AlertCircle : tone === 'success' ? CheckCircle2 : Info;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2.5 rounded-[var(--radius-md)] border px-3 py-2.5 text-[13px] leading-[1.45]',
        tone === 'error' && 'border-error-border bg-error-bg text-error-text',
        tone === 'success' && 'border-success-border bg-success-bg text-success-text',
        tone === 'info' && 'border-border-brand bg-selected text-fg-secondary',
        className,
      )}
    >
      <Icon
        className={cn(
          'mt-0.5 size-4 shrink-0',
          tone === 'info' && 'text-accent',
          tone === 'error' && 'text-error',
          tone === 'success' && 'text-success',
        )}
        aria-hidden="true"
      />
      <span>{message}</span>
    </div>
  );
}
