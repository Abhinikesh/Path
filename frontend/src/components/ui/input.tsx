import * as React from 'react';
import { Search, Upload, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const controlBaseClasses = [
  'w-full rounded-[var(--radius-md)] border border-border-control bg-surface text-fg',
  'text-[14px] leading-[1.45] placeholder:text-fg-muted',
  'transition-[border-color,box-shadow,background-color] duration-[var(--duration-fast)] ease-[var(--ease-standard)]',
  'hover:not-disabled:border-border-control-hover',
  'focus-visible:outline-none focus-visible:border-border-focus focus-visible:shadow-focus',
  'disabled:cursor-not-allowed disabled:bg-subtle disabled:text-fg-disabled disabled:border-border-default',
  'aria-invalid:border-error aria-invalid:focus-visible:shadow-[0_0_0_3px_rgb(217_75_85_/_0.16)]',
].join(' ');

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      className={cn(controlBaseClasses, 'h-9 px-3', className)}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

export interface SearchInputProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'type'
> {
  onClear?: () => void;
}

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  ({ className, value, onClear, ...props }, ref) => {
    const hasValue = Boolean(value && String(value).length > 0);
    return (
      <div className="relative flex w-full items-center">
        <Search
          className="pointer-events-none absolute start-3 size-4 text-fg-muted"
          aria-hidden="true"
        />
        <input
          ref={ref}
          type="search"
          value={value}
          className={cn(
            controlBaseClasses,
            'h-9 ps-9 pe-8 [&::-webkit-search-cancel-button]:hidden',
            className,
          )}
          {...props}
        />
        {hasValue && onClear ? (
          <button
            type="button"
            onClick={onClear}
            aria-label="Clear search"
            className="absolute end-1.5 inline-flex size-6 items-center justify-center rounded-[var(--radius-sm)] text-fg-muted hover:bg-hover hover:text-fg"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    );
  },
);
SearchInput.displayName = 'SearchInput';

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, rows = 4, ...props }, ref) => (
    <textarea
      ref={ref}
      rows={rows}
      className={cn(
        controlBaseClasses,
        'min-h-[96px] px-3 py-2.5 leading-[1.55] resize-y [field-sizing:content]',
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';

export interface FileDropzoneProps {
  id: string;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  title?: string;
  description?: string;
  active?: boolean;
  error?: boolean;
  onFilesSelected?: (files: FileList | null) => void;
  className?: string;
}

/**
 * Accessible file upload surface designed for PDF, DOCX, and text ingestion.
 * Uses native <input type="file"> triggered by its wrapping <label> for keyboard/AT support.
 */
export function FileDropzone({
  id,
  accept = '.pdf,.docx,.txt,.md',
  multiple = false,
  disabled = false,
  title = 'Drop a file here, or click to browse',
  description = 'Supports PDF, DOCX, TXT, and Markdown (max 20 MB)',
  active = false,
  error = false,
  onFilesSelected,
  className,
}: FileDropzoneProps) {
  return (
    <label
      htmlFor={id}
      className={cn(
        'group flex w-full flex-col items-center justify-center gap-2 rounded-[var(--radius-lg)]',
        'border border-dashed px-6 py-8 text-center cursor-pointer',
        'transition-[border-color,background-color,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-standard)]',
        'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-border-focus',
        disabled && 'cursor-not-allowed opacity-60 bg-subtle',
        !disabled &&
          !active &&
          !error &&
          'border-border-control bg-subtle hover:border-accent hover:bg-selected',
        active && 'border-accent bg-accent-soft',
        error && 'border-error bg-error-bg',
        className,
      )}
    >
      <input
        id={id}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(e) => onFilesSelected?.(e.target.files)}
        className="sr-only"
      />
      <span
        className={cn(
          'inline-flex size-10 items-center justify-center rounded-[var(--radius-md)] border',
          error
            ? 'border-error-border bg-surface text-error-text'
            : 'border-border-default bg-surface text-fg-brand',
        )}
        aria-hidden="true"
      >
        <Upload className="size-4" />
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="type-label text-fg">{title}</span>
        <span className="type-caption">{description}</span>
      </span>
    </label>
  );
}
