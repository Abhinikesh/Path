import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { brand } from '@/config/brand';
import { BrandMark } from '@/components/brand/BrandMark';
import { CategoryBadge, ProgressBar } from '@/components/ui';

describe('Foundation design primitives', () => {
  it('renders configurable brand wordmark without hardcoded literals', () => {
    render(<BrandMark />);
    expect(screen.getByText(brand.name)).toBeInTheDocument();
  });

  it('renders progress bar with accessible ARIA percentage', () => {
    render(<ProgressBar value={3} max={6} label="Roadmap progress" showValue />);
    const bar = screen.getByRole('progressbar', { name: 'Roadmap progress' });
    expect(bar).toHaveAttribute('aria-valuenow', '50');
    expect(screen.getByText('50%')).toBeInTheDocument();
  });

  it('renders universal roadmap category badges', () => {
    render(<CategoryBadge category="daily_routine" />);
    expect(screen.getByText('Daily Routine')).toBeInTheDocument();
  });
});
