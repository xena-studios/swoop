import { ChevronRight } from "lucide-react";
import type { FormEvent, ReactNode } from "react";
import { cn } from "@/lib/cn";

/** A field with its solid button attached ("play.example.net | Join >"). */
export function InputAction({
  value,
  onChange,
  onSubmit,
  placeholder,
  action,
  label,
  disabled,
  busy,
  icon,
  mono,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder?: string;
  action: ReactNode;
  label: string;
  disabled?: boolean;
  busy?: boolean;
  icon?: ReactNode;
  mono?: boolean;
  className?: string;
}) {
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!disabled && value.trim()) onSubmit();
  };
  return (
    <form
      onSubmit={submit}
      className={cn("flex h-12 w-full rounded-md shadow-[0_4px_0_var(--color-edge)]", className)}
    >
      <label className="relative flex min-w-0 flex-1 items-center rounded-l-md bg-sunken focus-within:ring-3 focus-within:ring-ring/35">
        <span className="sr-only">{label}</span>
        {icon && (
          <span className="pointer-events-none pl-4 text-muted-foreground [&_svg]:size-4">
            {icon}
          </span>
        )}
        <input
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          className={cn(
            "h-full w-full min-w-0 bg-transparent px-4 text-base text-foreground outline-none placeholder:text-muted-foreground",
            mono && "font-mono text-sm",
          )}
        />
      </label>
      <button
        type="submit"
        disabled={disabled || busy || !value.trim()}
        className="group/go inline-flex items-center gap-1 rounded-r-md bg-primary px-5 text-base font-extrabold text-primary-foreground transition-[background-color,color] duration-200 ease-[var(--ease-out)] outline-none hover:bg-brand-strong focus-visible:ring-3 focus-visible:ring-ring/45 disabled:bg-muted disabled:text-muted-foreground"
      >
        {action}
        <ChevronRight className="size-5 transition-transform duration-200 ease-[var(--ease-out)] group-enabled/go:group-hover/go:translate-x-0.5" />
      </button>
    </form>
  );
}
