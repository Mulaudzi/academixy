import React, { useState } from 'react';
import { ChevronRight, ChevronLeft, Play, Volume2, BookOpen, Lightbulb, X, AlertCircle } from 'lucide-react';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PageErrorBoundary } from '@/components/errors/PageErrorBoundary';

export default function Onboarding() {
  const [currentTutorial, setCurrentTutorial] = useState<(typeof tutorials)[number] | null>(null);
  const [currentStep, setCurrentStep] = useState(0);

  const tutorials = [
    {
      id: 1,
      title: 'Getting Started with Academixy',
      description: 'Learn the basics and navigate through the system',
      icon: '🚀',
      duration: '8 min',
      steps: [
        {
          title: 'Welcome to Academixy',
          content: 'This is your school management platform. Here you can manage everything from student records to communications.',
          action: 'Start Here'
        },
        {
          title: 'Dashboard Overview',
          content: 'Your dashboard shows key metrics and quick actions. Customize it to show what matters most to you.',
          action: 'View Dashboard'
        },
        {
          title: 'Student Management',
          content: 'Add, edit, and manage student records. Track attendance, grades, and assignments in one place.',
          action: 'Go to Students'
        },
        {
          title: 'Communications Hub',
          content: 'Send SMS and email campaigns to contacts organized in groups. Track delivery and engagement.',
          action: 'View Communications'
        }
      ]
    },
    {
      id: 2,
      title: 'Communications Mastery',
      description: 'Master SMS and email campaigns in 5 minutes',
      icon: '💬',
      duration: '5 min',
      steps: [
        {
          title: 'Adding Contacts',
          content: 'Import contacts via CSV or add them individually. Organize them into groups like "Parents" or "Grade 10".',
          action: 'Add Contacts'
        },
        {
          title: 'Creating Groups',
          content: 'Groups help you target specific audiences. Create groups by class, grade, department, or custom criteria.',
          action: 'Manage Groups'
        },
        {
          title: 'Building Campaigns',
          content: 'Create SMS or email campaigns with templates. Write your message, select recipients, and schedule delivery.',
          action: 'Create Campaign'
        },
        {
          title: 'Tracking Results',
          content: 'Monitor campaign performance with real-time analytics. Track open rates, delivery, and engagement.',
          action: 'View Analytics'
        },
        {
          title: 'Managing Credits',
          content: 'Buy SMS and email credits. SMS costs R0.25, Email costs R0.10. Monitor your balance and usage.',
          action: 'Buy Credits'
        }
      ]
    },
    {
      id: 3,
      title: 'Library Management',
      description: 'Set up and manage your school library resources',
      icon: '📚',
      duration: '6 min',
      steps: [
        {
          title: 'Creating Sections',
          content: 'Organize library resources into sections like "Textbooks", "Study Notes", "Past Exams", etc.',
          action: 'Create Section'
        },
        {
          title: 'Uploading Resources',
          content: 'Upload PDFs, images, videos, and links. Set access levels for different grades or student groups.',
          action: 'Upload Resource'
        },
        {
          title: 'Managing Access',
          content: 'Control who can view and download each resource. Set permissions by grade, class, or user role.',
          action: 'Set Permissions'
        },
        {
          title: 'Tracking Usage',
          content: 'See which resources are popular. Track downloads, views, and likes to understand student preferences.',
          action: 'View Statistics'
        }
      ]
    },
    {
      id: 4,
      title: 'Advanced Features',
      description: 'Explore powerful features for administrators',
      icon: '⚡',
      duration: '10 min',
      steps: [
        {
          title: 'Student Enrollment',
          content: 'Bulk import students or add them manually. Organize by grade, class, and stream.',
          action: 'Add Students'
        },
        {
          title: 'Staff Management',
          content: 'Manage teacher and staff information. Assign responsibilities and set user permissions.',
          action: 'Manage Staff'
        },
        {
          title: 'Attendance Tracking',
          content: 'Record daily attendance. Generate reports and identify patterns.',
          action: 'Record Attendance'
        },
        {
          title: 'Grade Management',
          content: 'Create subjects, set grading scales, and record student grades efficiently.',
          action: 'Manage Grades'
        }
      ]
    }
  ];

  const hints = [
    {
      id: 1,
      title: 'Pro Tip: Organize Contacts',
      content: 'Create separate groups for parents, students, and staff. This makes targeting communications much easier.',
      type: 'tip',
      page: 'Contacts'
    },
    {
      id: 2,
      title: 'Did You Know?',
      content: 'You can schedule campaigns to send at optimal times. Your recipients will receive messages even if you\'re not online.',
      type: 'info',
      page: 'Campaigns'
    },
    {
      id: 3,
      title: 'Save Money',
      content: 'Email campaigns are cheaper than SMS (R0.10 vs R0.25). Consider using email when possible to reduce costs.',
      type: 'info',
      page: 'Credits'
    },
    {
      id: 4,
      title: 'Best Practice',
      content: 'Always test campaigns with a small group first before sending to large audiences.',
      type: 'warning',
      page: 'Campaigns'
    },
    {
      id: 5,
      title: 'Security Reminder',
      content: 'Keep your login credentials secure. Never share your password with anyone, including staff members.',
      type: 'warning',
      page: 'Dashboard'
    }
  ];

  const handleTutorialStart = (tutorial: (typeof tutorials)[number]) => {
    setCurrentTutorial(tutorial);
    setCurrentStep(0);
  };

  const handleNextStep = () => {
    if (currentStep < currentTutorial.steps.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handlePrevStep = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleCloseTutorial = () => {
    setCurrentTutorial(null);
    setCurrentStep(0);
  };

  if (currentTutorial) {
    const step = currentTutorial.steps[currentStep];
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full">
          {/* Header */}
          <div className="bg-gradient-to-r from-indigo-600 to-purple-600 p-6 text-white rounded-t-xl">
            <div className="flex justify-between items-start mb-4">
              <div>
                <p className="text-indigo-100 text-sm">
                  {currentTutorial.icon} {currentTutorial.title}
                </p>
                <h2 className="text-2xl font-bold mt-2">{step.title}</h2>
              </div>
              <button
                onClick={handleCloseTutorial}
                className="p-1 hover:bg-white/20 rounded transition"
              >
                <X size={24} />
              </button>
            </div>
            <div className="flex justify-between items-center text-sm text-indigo-100">
              <span>Step {currentStep + 1} of {currentTutorial.steps.length}</span>
              <span>{currentTutorial.duration}</span>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="h-1 bg-slate-200">
            <div
              className="h-1 bg-indigo-600 transition-all duration-300"
              style={{ width: `${((currentStep + 1) / currentTutorial.steps.length) * 100}%` }}
            />
          </div>

          {/* Content */}
          <div className="p-8">
            <div className="mb-8">
              <p className="text-lg text-slate-700 leading-relaxed">{step.content}</p>
            </div>

            {/* Action Button */}
            <button className="w-full px-4 py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition font-medium mb-6">
              {step.action}
            </button>

            {/* Navigation */}
            <div className="flex gap-4">
              <button
                onClick={handlePrevStep}
                disabled={currentStep === 0}
                className="flex-1 px-4 py-2 border border-slate-300 rounded-lg hover:bg-slate-50 transition font-medium disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <ChevronLeft size={18} /> Previous
              </button>
              <button
                onClick={handleNextStep}
                disabled={currentStep === currentTutorial.steps.length - 1}
                className="flex-1 px-4 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition font-medium disabled:opacity-50 flex items-center justify-center gap-2"
              >
                Next <ChevronRight size={18} />
              </button>
            </div>

            {currentStep === currentTutorial.steps.length - 1 && (
              <button
                onClick={handleCloseTutorial}
                className="w-full mt-3 px-4 py-2 border border-slate-300 rounded-lg hover:bg-slate-50 transition font-medium"
              >
                Complete Tutorial
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <PageErrorBoundary pageName="Onboarding">
      <DashboardLayout>
        <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="font-display text-3xl font-bold text-foreground">Learning Center</h1>
          <p className="text-muted-foreground mt-1">Master Academixy with our interactive tutorials and guides</p>
        </div>

        {/* Tutorials Section */}
        <div>
          <h2 className="font-display text-2xl font-bold text-foreground mb-6">Available Tutorials</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {tutorials.map((tutorial) => (
              <Card key={tutorial.id} className="border-border bg-card hover:shadow-lg transition cursor-pointer" onClick={() => handleTutorialStart(tutorial)}>
                <CardContent className="p-6">
                  <div className="text-4xl mb-4">{tutorial.icon}</div>
                  <h3 className="text-lg font-semibold text-foreground mb-2 group-hover:text-primary transition">
                    {tutorial.title}
                  </h3>
                  <p className="text-muted-foreground mb-4">{tutorial.description}</p>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{tutorial.duration}</span>
                    <Button size="sm" className="flex items-center gap-2">
                      <Play size={16} /> Start
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        {/* Hints & Tips Section */}
        <div>
          <h2 className="font-display text-2xl font-bold text-foreground mb-6">Helpful Hints & Tips</h2>
          <div className="space-y-4">
            {hints.map((hint) => {
              const bgColors: Record<string, string> = {
                tip: 'bg-blue-50 border-blue-200',
                info: 'bg-green-50 border-green-200',
                warning: 'bg-orange-50 border-orange-200'
              };

              const iconColors: Record<string, string> = {
                tip: 'text-blue-600',
                info: 'text-green-600',
                warning: 'text-orange-600'
              };

              return (
                <div
                  key={hint.id}
                  className={`border rounded-lg p-6 flex gap-4 items-start ${bgColors[hint.type]}`}
                >
                  <div className={`flex-shrink-0 mt-1 ${iconColors[hint.type]}`}>
                    {hint.type === 'tip' && <Lightbulb size={24} />}
                    {hint.type === 'info' && <BookOpen size={24} />}
                    {hint.type === 'warning' && <AlertCircle size={24} />}
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-slate-900 mb-2">{hint.title}</h3>
                    <p className="text-slate-700 mb-2">{hint.content}</p>
                    <span className="text-xs font-medium text-slate-500">Used on: {hint.page}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* FAQ Section */}
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-2xl">Frequently Asked Questions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {[
                {
                  q: 'How do I reset my password?',
                  a: 'Click on your profile icon and select "Settings". Choose "Change Password" and follow the prompts.'
                },
                {
                  q: 'How much do SMS and emails cost?',
                  a: 'SMS messages cost R0.25 each and emails cost R0.10 each. Prices may vary with bulk purchases.'
                },
                {
                  q: 'Can I schedule campaigns?',
                  a: 'Yes! When creating a campaign, you can choose to schedule it for a future date and time.'
                },
                {
                  q: 'How do I export reports?',
                  a: 'Most reports have an export button in the top right corner. Choose your preferred format (PDF, Excel, etc.)'
                }
              ].map((faq, idx) => (
                <div key={idx} className="border border-border rounded-lg p-4 hover:shadow-sm transition">
                  <h4 className="font-semibold text-foreground mb-2">{faq.q}</h4>
                  <p className="text-muted-foreground">{faq.a}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
    </PageErrorBoundary>
  );
}
