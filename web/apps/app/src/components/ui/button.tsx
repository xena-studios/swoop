import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { Tip } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";

// Chunky buttons: each stands on a solid edge of its own colour in shade, and a press sinks
// it onto that edge (translate down, edge gone), like pressing a block.
const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 items-center justify-center rounded-md font-sans font-bold whitespace-nowrap transition-[color,background-color,box-shadow,translate,opacity] duration-150 ease-[var(--ease-out)] active:duration-75 outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/45 disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "press bg-primary text-primary-foreground shadow-[0_4px_0_var(--color-brand-edge)] hover:bg-brand-strong active:translate-y-[4px] active:shadow-none disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 disabled:shadow-[0_4px_0_var(--color-edge)]",
        secondary:
          "press bg-muted text-foreground shadow-[0_4px_0_var(--color-edge)] hover:bg-[color-mix(in_oklab,var(--color-muted),var(--color-foreground)_6%)] active:translate-y-[4px] active:shadow-none",
        outline:
          "press bg-sunken text-foreground shadow-[0_4px_0_var(--color-edge)] hover:text-foreground hover:bg-[color-mix(in_oklab,var(--color-sunken),var(--color-foreground)_5%)] active:translate-y-[4px] active:shadow-none",
        ghost: "text-muted-foreground hover:bg-muted hover:text-foreground",
        destructive:
          "press bg-danger-wash text-danger-text shadow-[0_4px_0_var(--color-edge)] hover:bg-[color-mix(in_oklab,var(--color-danger),var(--color-raised)_80%)] active:translate-y-[4px] active:shadow-none",
        link: "text-brand underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 gap-2 px-4 text-sm",
        sm: "h-8 gap-1.5 px-3 text-xs [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-12 gap-2 px-5 text-base",
        play: "h-[4.5rem] gap-3 rounded-lg px-10 display text-4xl shadow-[0_6px_0_var(--color-brand-edge)] active:translate-y-[6px] [&_svg:not([class*='size-'])]:size-7",
        icon: "size-10",
        "icon-sm": "size-8 [&_svg:not([class*='size-'])]:size-3.5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

/** Icon-only buttons (`size="icon"`, `"icon-sm"`) show their `aria-label` as a tooltip, or
 *  `tip` when that reads better; `tip={false}` turns it off. */
function Button({
  className,
  variant = "default",
  size = "default",
  tip,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants> & { tip?: string | false }) {
  const button = (
    <ButtonPrimitive
      data-slot="button"
      data-variant={variant}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
  const label = tip ?? props["aria-label"];
  if (tip === false || (size !== "icon" && size !== "icon-sm" && !tip)) return button;
  if (typeof label !== "string" || !label || props.title) return button;
  return <Tip label={label}>{button}</Tip>;
}

export { Button, buttonVariants };
