import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  [
    'press-scale inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap',
    'font-medium tracking-[-0.005em] select-none cursor-pointer',
    'rounded-[var(--radius-md)] border border-transparent',
    'transition-[background-color,border-color,color,box-shadow,scale] duration-[var(--duration-fast)] ease-[var(--ease-standard)]',
    'disabled:pointer-events-none disabled:opacity-50',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        primary: [
          'bg-accent text-fg-on-brand shadow-xs',
          'hover:not-disabled:bg-accent-hover',
          'active:not-disabled:bg-accent-active',
        ],
        secondary: [
          'bg-surface text-fg border-border-default shadow-xs',
          'hover:not-disabled:bg-subtle hover:not-disabled:border-border-strong',
          'active:not-disabled:bg-muted',
        ],
        soft: [
          'bg-accent-soft text-fg-brand-strong border-transparent',
          'hover:not-disabled:bg-accent-soft-hover',
        ],
        outline: [
          'bg-transparent text-fg border-border-control',
          'hover:not-disabled:bg-subtle hover:not-disabled:border-border-control-hover',
        ],
        ghost: [
          'bg-transparent text-fg-secondary border-transparent',
          'hover:not-disabled:bg-hover hover:not-disabled:text-fg',
        ],
        destructive: [
          'bg-error-solid text-fg-on-brand shadow-xs',
          'hover:not-disabled:bg-error-solid-hover',
        ],
        destructiveSubtle: [
          'bg-error-bg text-error-text border-error-border',
          'hover:not-disabled:border-error',
        ],
        inverse: ['bg-white text-accent-deep shadow-xs', 'hover:not-disabled:bg-accent-soft'],
      },
      size: {
        sm: 'h-8 px-3 text-[13px] [&_svg]:size-3.5',
        md: 'h-9 px-3.5 text-[14px] [&_svg]:size-4',
        lg: 'h-10 px-5 text-[14px] [&_svg]:size-4',
        iconSm: 'size-8 p-0 [&_svg]:size-4',
        icon: 'size-9 p-0 [&_svg]:size-4',
        iconLg: 'size-10 p-0 [&_svg]:size-[18px]',
      },
      fullWidth: {
        true: 'w-full',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      fullWidth,
      asChild = false,
      loading = false,
      disabled,
      children,
      ...props
    },
    ref,
  ) => {
    const Comp = asChild ? Slot : 'button';

    if (asChild) {
      return (
        <Comp
          ref={ref}
          className={cn(buttonVariants({ variant, size, fullWidth }), className)}
          {...props}
        >
          {children}
        </Comp>
      );
    }

    return (
      <Comp
        ref={ref}
        type={props.type ?? 'button'}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cn(buttonVariants({ variant, size, fullWidth }), className)}
        {...props}
      >
        {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
        {children}
      </Comp>
    );
  },
);
Button.displayName = 'Button';

export { buttonVariants };
