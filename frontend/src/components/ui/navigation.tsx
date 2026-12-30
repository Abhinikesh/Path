import * as React from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SidebarSectionProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string;
  action?: React.ReactNode;
}

export function SidebarSection({
  title,
  action,
  className,
  children,
  ...props
}: SidebarSectionProps) {
  return (
    <div className={cn('flex flex-col gap-1', className)} {...props}>
      {title || action ? (
        <div className="flex items-center justify-between px-2.5 pb-1">
          {title ? <span className="type-meta uppercase">{title}</span> : <span />}
          {action}
        </div>
      ) : null}
      <nav className="flex flex-col gap-0.5">{children}</nav>
    </div>
  );
}

export interface SidebarNavItemProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  icon?: React.ReactNode;
  trailing?: React.ReactNode;
}

export const SidebarNavItem = React.forwardRef<HTMLButtonElement, SidebarNavItemProps>(
  ({ active = false, icon, trailing, className, children, ...props }, ref) => (
    <button
      ref={ref}
      type={props.type ?? 'button'}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group flex w-full items-center gap-2.5 rounded-[var(--radius-md)] px-2.5 py-2 text-start cursor-pointer',
        'text-[13px] leading-[1.35] transition-[background-color,color] duration-[var(--duration-fast)]',
        '[&_svg]:size-4 [&_svg]:shrink-0',
        active
          ? 'bg-active font-medium text-fg-brand-strong [&_svg]:text-accent'
          : 'font-medium text-fg-secondary hover:bg-hover hover:text-fg [&_svg]:text-fg-muted group-hover:[&_svg]:text-fg',
        'disabled:pointer-events-none disabled:opacity-50',
        className,
      )}
      {...props}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {trailing ? <span className="shrink-0">{trailing}</span> : null}
    </button>
  ),
);
SidebarNavItem.displayName = 'SidebarNavItem';

export interface BreadcrumbItem {
  label: string;
  href?: string;
  onClick?: () => void;
}

export interface BreadcrumbProps {
  items: readonly BreadcrumbItem[];
  className?: string;
}

export function Breadcrumb({ items, className }: BreadcrumbProps) {
  return (
    <nav aria-label="Breadcrumb" className={cn('flex items-center', className)}>
      <ol className="flex min-w-0 items-center gap-1.5 text-[13px]">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={`${item.label}-${idx}`} className="flex min-w-0 items-center gap-1.5">
              {idx > 0 ? (
                <ChevronRight className="size-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
              ) : null}
              {isLast ? (
                <span aria-current="page" className="truncate font-medium text-fg">
                  {item.label}
                </span>
              ) : item.href ? (
                <a
                  href={item.href}
                  className="truncate text-fg-secondary hover:text-fg transition-colors"
                >
                  {item.label}
                </a>
              ) : (
                <button
                  type="button"
                  onClick={item.onClick}
                  className="truncate text-fg-secondary hover:text-fg cursor-pointer transition-colors"
                >
                  {item.label}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
