import { BrandMark } from '@/components/brand/BrandMark';
import { brand } from '@/config/brand';
import { ProductBenefits } from './ProductBenefits';
import { RoadmapPreview } from './RoadmapPreview';

/**
 * Deep-purple left showcase panel for the split-screen landing & auth experience.
 * Adapts cleanly into a compact top brand header on tablet and mobile viewports.
 */
export function LandingShowcasePanel() {
  return (
    <section
      aria-label="Product overview"
      className="surface-brand-panel relative flex flex-col justify-between overflow-hidden px-5 py-8 sm:px-10 sm:py-10 lg:px-14 lg:py-12 xl:px-16"
    >
      {/* Subtle top-right structural hairline grid accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgb(255_255_255_/_0.07)_1px,transparent_1px)] [background-size:28px_28px] [mask-image:radial-gradient(ellipse_75%_65%_at_80%_15%,black,transparent)]"
      />

      {/* Brand identity */}
      <header className="relative flex flex-wrap items-center justify-between gap-3">
        <BrandMark tone="light" size="md" />
        <span className="hidden text-[12px] font-medium text-fg-on-brand-muted sm:inline">
          {brand.shortDescription.split('.')[0]}
        </span>
      </header>

      {/* Hero copy + custom roadmap preview */}
      <div className="relative my-8 flex flex-col gap-6 sm:my-10 lg:my-8 lg:gap-8">
        <div className="animate-fade-up max-w-xl">
          <h1 className="type-display text-white">Turn your goals into a clear path forward.</h1>
          <p className="mt-4 max-w-[52ch] text-[15px] leading-[1.6] text-fg-on-brand-muted sm:text-[16px]">
            From daily routines and academic goals to complex projects and personal plans, transform
            your ideas into structured, actionable roadmaps.
          </p>
        </div>

        {/* Full roadmap preview on tablet/desktop; hidden on compact mobile so auth stays prominent */}
        <div className="animate-fade-up-delay-1 hidden max-w-[620px] md:block">
          <RoadmapPreview />
        </div>
      </div>

      {/* Benefits + restrained value statement */}
      <div className="relative hidden flex-col gap-6 lg:flex">
        <div className="animate-fade-up-delay-2">
          <ProductBenefits />
        </div>
        <div className="flex items-center border-t border-white/12 pt-5">
          <p className="text-[12px] font-medium tracking-[0.01em] text-fg-on-brand-muted">
            One workspace. Every kind of goal.
          </p>
        </div>
      </div>
    </section>
  );
}
