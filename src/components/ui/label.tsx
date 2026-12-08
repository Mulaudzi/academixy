import * as React from "react";
import * as LabelPrimitive from "@radix-ui/react-label";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";
import {CircleHelp} from 'lucide-react';
import {labelHint} from '@/lib/pageHelp';
import {Tooltip,TooltipContent,TooltipProvider,TooltipTrigger} from '@/components/ui/tooltip';

const labelVariants = cva("text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70");

const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root> & VariantProps<typeof labelVariants> & {hint?:string|false}
>(({ className, children, hint: explicitHint, ...props }, ref) => {
  const text=typeof children==='string'?children:null;const hint=explicitHint??(text?labelHint(text):null);
  return <LabelPrimitive.Root ref={ref} className={cn(labelVariants(),'inline-flex items-center',className)} {...props}>{children}{hint&&<TooltipProvider delayDuration={200}><Tooltip><TooltipTrigger asChild><span tabIndex={0} role="button" aria-label={`Help: ${hint}`} onPointerDown={event=>event.preventDefault()} className="ml-1 inline-flex cursor-help rounded text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"><CircleHelp className="h-3.5 w-3.5"/></span></TooltipTrigger><TooltipContent className="max-w-xs">{hint}</TooltipContent></Tooltip></TooltipProvider>}</LabelPrimitive.Root>;
});
Label.displayName = LabelPrimitive.Root.displayName;

export { Label };
