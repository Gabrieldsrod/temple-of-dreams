import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 border px-2 py-1 text-[11px] leading-4 font-medium transition-colors duration-120 ease-out",
  {
    variants: {
      variant: {
        default:
          "rounded-sm bg-primary-container border-primary/40 text-on-primary-container font-mono",
        secondary:
          "rounded-sm bg-secondary-container border-secondary/40 text-on-secondary-container",
        warning:
          "rounded-full bg-warning-container border-warning/40 text-on-warning-container px-3",
        destructive:
          "rounded-sm bg-error-container border-error/40 text-on-error-container",
        mana:
          "rounded-sm bg-mana-container border-mana/40 text-on-mana-container",
        outline:
          "rounded-full bg-surface-container border-outline-variant text-on-surface px-3",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { badgeVariants };
