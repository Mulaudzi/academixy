import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // Primary - Emerald (main CTA)
        default: "bg-primary text-primary-foreground shadow-elevation-1 hover:bg-primary-dark hover:shadow-elevation-2",
        
        // Destructive - Error Red
        destructive: "bg-destructive text-destructive-foreground shadow-elevation-1 hover:bg-destructive/90",
        
        // Outline - Clear visible border
        outline: "border border-border text-foreground bg-transparent hover:bg-muted hover:border-primary/50",
        
        // Filter inactive variant - for filter buttons that aren't selected
        filterInactive: "border border-muted-foreground/30 text-muted-foreground bg-muted/30 hover:bg-muted hover:text-foreground hover:border-muted-foreground/50",
        
        // Secondary - Subtle background
        secondary: "bg-muted text-foreground hover:bg-muted/80 shadow-elevation-1",
        
        // Ghost - Minimal
        ghost: "hover:bg-muted hover:text-foreground",
        
        // Link style
        link: "text-primary underline-offset-4 hover:underline",
        
        // Hero variants for landing page
        hero: "bg-gradient-hero text-primary-foreground shadow-elevation-3 hover:shadow-elevation-4 transform hover:-translate-y-0.5",
        heroOutline: "border-2 border-primary-foreground/30 text-primary-foreground bg-transparent hover:bg-primary-foreground/10 backdrop-blur-sm",
        
        // Gold accent variant (for premium/accent elements)
        gold: "bg-primary text-primary-foreground shadow-elevation-1 hover:shadow-elevation-2 hover:bg-primary-dark transform hover:-translate-y-0.5",
        goldOutline: "border-2 border-primary text-primary bg-transparent hover:bg-primary hover:text-primary-foreground",
        
        // Functional status variants
        success: "bg-success text-success-foreground shadow-elevation-1 hover:bg-success/90",
        warning: "bg-warning text-warning-foreground shadow-elevation-1 hover:bg-warning/90",
        info: "bg-info text-info-foreground shadow-elevation-1 hover:bg-info/90",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 px-3 text-xs",
        lg: "h-11 px-6 text-base",
        xl: "h-12 px-8 text-base font-medium",
        icon: "h-10 w-10",
        iconSm: "h-8 w-8",
        iconLg: "h-12 w-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };