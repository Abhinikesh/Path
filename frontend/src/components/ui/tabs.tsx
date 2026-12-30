import * as React from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { cn } from '@/lib/utils';

export const Tabs = TabsPrimitive.Root;

export const TabsList = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List> & {
    variant?: 'underline' | 'segmented';
  }
>(({ className, variant = 'underline', ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(
      variant === 'segmented'
        ? 'inline-flex items-center gap-0.5 rounded-[var(--radius-md)] border border-border-default bg-subtle p-0.5'
        : 'inline-flex items-center gap-5 border-b border-border-default',
      className,
    )}
    {...props}
  />
));
TabsList.displayName = TabsPrimitive.List.displayName;

export const TabsTrigger = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger> & {
    variant?: 'underline' | 'segmented';
  }
>(({ className, variant = 'underline', ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      'inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer',
      'text-[13px] font-medium transition-[color,background-color,box-shadow] duration-[var(--duration-fast)]',
      '[&_svg]:size-3.5 [&_svg]:shrink-0',
      'disabled:pointer-events-none disabled:opacity-50',
      variant === 'segmented'
        ? [
            'h-7 rounded-[var(--radius-sm)] px-2.5 text-fg-secondary',
            'hover:text-fg',
            'data-[state=active]:bg-surface data-[state=active]:text-fg data-[state=active]:shadow-xs',
          ]
        : [
            '-mb-px border-b-2 border-transparent pb-2.5 text-fg-secondary',
            'hover:text-fg',
            'data-[state=active]:border-accent data-[state=active]:text-fg-brand-strong',
          ],
      className,
    )}
    {...props}
  />
));
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

export const TabsContent = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn('focus-visible:outline-none', className)}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;

export interface ViewSelectorOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
}

export interface ViewSelectorProps<T extends string> {
  options: readonly ViewSelectorOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Segmented view switcher designed for Mind Map / Timeline / List workspace modes.
 */
export function ViewSelector<T extends string>({
  options,
  value,
  onChange,
  ariaLabel = 'Workspace view mode',
  className,
}: ViewSelectorProps<T>) {
  return (
    <Tabs value={value} onValueChange={(next) => onChange(next as T)} className={className}>
      <TabsList variant="segmented" aria-label={ariaLabel}>
        {options.map((option) => (
          <TabsTrigger key={option.value} value={option.value} variant="segmented">
            {option.icon}
            <span>{option.label}</span>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
