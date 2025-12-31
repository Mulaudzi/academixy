import { useState, ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ChevronLeft, ChevronRight, Check, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export interface FormWizardStep {
  id: string;
  title: string;
  description?: string;
  icon?: ReactNode;
  content: ReactNode;
  isOptional?: boolean;
  validationFn?: () => boolean;
}

interface FormWizardProps {
  steps: FormWizardStep[];
  onComplete: () => void;
  onCancel?: () => void;
  title?: string;
  description?: string;
  submitLabel?: string;
  showStepIndicator?: boolean;
  allowSkip?: boolean;
  className?: string;
}

export const FormWizard = ({
  steps,
  onComplete,
  onCancel,
  title,
  description,
  submitLabel = "Submit",
  showStepIndicator = true,
  allowSkip = true,
  className,
}: FormWizardProps) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());
  const [skippedSteps, setSkippedSteps] = useState<Set<number>>(new Set());

  const progress = ((currentStep + 1) / steps.length) * 100;
  const isFirstStep = currentStep === 0;
  const isLastStep = currentStep === steps.length - 1;
  const currentStepData = steps[currentStep];

  const handleNext = () => {
    const isValid = currentStepData.validationFn ? currentStepData.validationFn() : true;
    if (isValid) {
      setCompletedSteps((prev) => new Set(prev).add(currentStep));
      skippedSteps.delete(currentStep);
      setSkippedSteps(new Set(skippedSteps));
    }

    if (isLastStep) {
      onComplete();
    } else {
      setCurrentStep((prev) => prev + 1);
    }
  };

  const handleBack = () => {
    if (!isFirstStep) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  const handleSkip = () => {
    if (currentStepData.isOptional && !isLastStep) {
      setSkippedSteps((prev) => new Set(prev).add(currentStep));
      setCurrentStep((prev) => prev + 1);
    }
  };

  const goToStep = (stepIndex: number) => {
    if (stepIndex <= currentStep || completedSteps.has(stepIndex - 1)) {
      setCurrentStep(stepIndex);
    }
  };

  return (
    <Card className={cn("w-full", className)}>
      {(title || description) && (
        <CardHeader>
          {title && <CardTitle className="font-display text-xl">{title}</CardTitle>}
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
      )}
      <CardContent className="space-y-6">
        {/* Progress Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              Step {currentStep + 1} of {steps.length}
            </span>
            <span className="font-medium">{Math.round(progress)}% Complete</span>
          </div>
          <Progress value={progress} className="h-2" />
        </div>

        {/* Step Indicators */}
        {showStepIndicator && (
          <div className="flex items-center justify-between overflow-x-auto pb-2">
            {steps.map((step, index) => {
              const isCompleted = completedSteps.has(index);
              const isSkipped = skippedSteps.has(index);
              const isCurrent = index === currentStep;
              const isAccessible = index <= currentStep || completedSteps.has(index - 1);

              return (
                <button
                  key={step.id}
                  onClick={() => goToStep(index)}
                  disabled={!isAccessible}
                  className={cn(
                    "flex flex-col items-center gap-1 px-2 min-w-[80px] transition-all",
                    isAccessible ? "cursor-pointer" : "cursor-not-allowed opacity-50"
                  )}
                >
                  <div
                    className={cn(
                      "w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-all",
                      isCurrent && "bg-primary text-primary-foreground ring-2 ring-primary ring-offset-2",
                      isCompleted && !isCurrent && "bg-success text-success-foreground",
                      isSkipped && !isCurrent && "bg-warning/20 text-warning border border-warning",
                      !isCurrent && !isCompleted && !isSkipped && "bg-muted text-muted-foreground"
                    )}
                  >
                    {isCompleted && !isCurrent ? (
                      <Check className="w-4 h-4" />
                    ) : isSkipped && !isCurrent ? (
                      <AlertCircle className="w-4 h-4" />
                    ) : (
                      index + 1
                    )}
                  </div>
                  <span
                    className={cn(
                      "text-xs text-center line-clamp-1",
                      isCurrent ? "text-foreground font-medium" : "text-muted-foreground"
                    )}
                  >
                    {step.title}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Current Step Content */}
        <div className="min-h-[300px]">
          <div className="mb-4">
            <h3 className="text-lg font-semibold flex items-center gap-2">
              {currentStepData.icon}
              {currentStepData.title}
              {currentStepData.isOptional && (
                <span className="text-xs text-muted-foreground font-normal">(Optional)</span>
              )}
            </h3>
            {currentStepData.description && (
              <p className="text-sm text-muted-foreground mt-1">{currentStepData.description}</p>
            )}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={currentStep}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.2 }}
            >
              {currentStepData.content}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Navigation Buttons */}
        <div className="flex items-center justify-between pt-4 border-t">
          <div className="flex gap-2">
            {onCancel && (
              <Button variant="ghost" onClick={onCancel}>
                Cancel
              </Button>
            )}
            <Button variant="outline" onClick={handleBack} disabled={isFirstStep}>
              <ChevronLeft className="w-4 h-4 mr-1" />
              Back
            </Button>
          </div>

          <div className="flex gap-2">
            {allowSkip && currentStepData.isOptional && !isLastStep && (
              <Button variant="ghost" onClick={handleSkip}>
                Skip
              </Button>
            )}
            <Button variant="gold" onClick={handleNext}>
              {isLastStep ? (
                <>
                  <Check className="w-4 h-4 mr-1" />
                  {submitLabel}
                </>
              ) : (
                <>
                  Next
                  <ChevronRight className="w-4 h-4 ml-1" />
                </>
              )}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default FormWizard;
