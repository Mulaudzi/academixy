import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium font-body ring-offset-background transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // Primary - Emerald (main CTA)
        default: "bg-primary text-primary-foreground hover:bg-primary-light shadow-soft hover:shadow-soft-lg",
        
        // Destructive - Muted Red
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90 shadow-soft",
        
        // Outline - Navy border
        outline: "border-2 border-secondary text-secondary bg-transparent hover:bg-secondary hover:text-secondary-foreground",
        
        // Secondary - Subtle background
        secondary: "bg-muted text-foreground hover:bg-muted/80 shadow-soft",
        
        // Ghost - Minimal
        ghost: "hover:bg-muted hover:text-foreground",
        
        // Link style
        link: "text-primary underline-offset-4 hover:underline",
        
        // Hero variants for landing page
        hero: "bg-gradient-hero text-primary-foreground shadow-lg hover:shadow-glow transform hover:-translate-y-0.5",
        heroOutline: "border-2 border-primary-foreground/30 text-primary-foreground bg-transparent hover:bg-primary-foreground/10 backdrop-blur-sm",
        
        // Gold accent variant (use sparingly - prestige elements)
        gold: "bg-accent text-accent-foreground shadow-soft hover:shadow-glow-gold hover:bg-accent/90 transform hover:-translate-y-0.5",
        goldOutline: "border-2 border-accent text-accent bg-transparent hover:bg-accent hover:text-accent-foreground",
        
        // Status variants
        success: "bg-success text-success-foreground hover:bg-success/90 shadow-soft",
        warning: "bg-warning text-warning-foreground hover:bg-warning/90 shadow-soft",
      },
      size: {
        default: "h-10 px-5 py-2",
        sm: "h-9 rounded-lg px-4 text-xs",
        lg: "h-12 rounded-xl px-8 text-base",
        xl: "h-14 rounded-xl px-10 text-lg font-semibold",
        icon: "h-10 w-10",
        iconSm: "h-8 w-8 rounded-lg",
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
