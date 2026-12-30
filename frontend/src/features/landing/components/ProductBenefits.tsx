import { GitBranch, Sparkles, TrendingUp } from 'lucide-react';

const BENEFITS = [
  {
    icon: Sparkles,
    title: 'AI-powered planning',
    description: 'Transform unstructured information into organized roadmaps.',
  },
  {
    icon: GitBranch,
    title: 'Clear next steps',
    description: 'Understand priorities, dependencies and what to do next.',
  },
  {
    icon: TrendingUp,
    title: 'Progress that matters',
    description: 'Track completion and adapt your roadmap as you progress.',
  },
] as const;

export function ProductBenefits() {
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-5">
      {BENEFITS.map(({ icon: Icon, title, description }) => (
        <li key={title} className="flex items-start gap-3 sm:flex-col sm:gap-2.5">
          <span
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-white/10 text-white ring-1 ring-white/15"
            aria-hidden="true"
          >
            <Icon className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[13px] font-semibold leading-[1.35] text-white">{title}</h2>
            <p className="mt-1 text-[12px] leading-[1.5] text-fg-on-brand-muted">{description}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
