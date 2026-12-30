import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandMark } from '@/components/brand/BrandMark';
import { brand } from '@/config/brand';

export interface LegalNoticePageProps {
  document: 'terms' | 'privacy';
}

export function LegalNoticePage({ document }: LegalNoticePageProps) {
  const isTerms = document === 'terms';
  const title = isTerms ? 'Terms of Service' : 'Privacy Policy';

  return (
    <main className="min-h-dvh bg-subtle px-5 py-10 sm:px-8">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 flex items-center justify-between gap-4">
          <BrandMark size="md" />
          <Link
            to="/sign-in"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-fg-secondary hover:text-fg transition-colors"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>Back to sign in</span>
          </Link>
        </div>

        <article className="rounded-[var(--radius-xl)] border border-border-default bg-surface p-6 shadow-xs sm:p-8">
          <h1 className="type-h1 text-fg">{title}</h1>
          <p className="mt-3 type-body text-fg-secondary">
            The finalized {title.toLowerCase()} for {brand.name} will be published prior to public
            launch. During development, no user accounts or personal data are collected on this
            preview screen.
          </p>
        </article>
      </div>
    </main>
  );
}
