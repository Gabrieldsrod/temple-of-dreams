import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 border px-2 py-1 text-[11px] leading-4 font-medium transition-colors duration-120 ease-out",
  {
    variants: {
      variant: {
        default:
          "rounded-[2px] bg-primary-container border-primary/40 text-on-primary-container font-mono",
        secondary:
          "rounded-[2px] bg-secondary-container border-secondary/40 text-on-secondary-container",
        warning:
          "rounded-[2px] bg-warning-container border-warning/40 text-on-warning-container px-2.5",
        destructive:
          "rounded-[2px] bg-error-container border-error/40 text-on-error-container",
        mana:
          "rounded-[2px] bg-mana-container border-mana/40 text-on-mana-container",
        outline:
          "rounded-[2px] bg-surface-container border-outline-variant text-on-surface px-2.5",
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
