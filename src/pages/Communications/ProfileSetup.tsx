import React, { useState } from 'react';
import { CheckCircle, Circle, AlertCircle, ChevronRight, Edit2, Clock, Star } from 'lucide-react';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PageErrorBoundary } from '@/components/errors/PageErrorBoundary';

export default function ProfileSetup() {
  const [items, setItems] = useState([
    {
      id: 1,
      title: 'Complete School Information',
      description: 'Enter school name, address, contact information, and other basic details',
      category: 'School Profile',
      status: 'completed',
      priority: 'high',
      dueDate: '2024-01-10',
      completedDate: '2024-01-08'
    },
    {
      id: 2,
      title: 'Upload School Logo',
      description: 'Upload a clear school logo for branding and identification',
      category: 'Branding',
      status: 'completed',
      priority: 'high',
      dueDate: '2024-01-15',
      completedDate: '2024-01-12'
    },
    {
      id: 3,
      title: 'Add Principal Information',
      description: 'Include principal name, contact details, and profile photo',
      category: 'School Profile',
      status: 'in-progress',
      priority: 'high',
      dueDate: '2024-01-20'
    },
    {
      id: 4,
      title: 'Configure Academic Calendar',
      description: 'Set up term dates, holidays, and important academic dates',
      category: 'Settings',
      status: 'in-progress',
      priority: 'high',
      dueDate: '2024-01-25'
    },
    {
      id: 5,
      title: 'Set Up Grade Structure',
      description: 'Define grades, streams, and class configurations',
      category: 'Academic Structure',
      status: 'pending',
      priority: 'medium',
      dueDate: '2024-02-01'
    },
    {
      id: 6,
      title: 'Configure User Roles',
      description: 'Set up administrator, teacher, and staff roles with permissions',
      category: 'Security',
      status: 'pending',
      priority: 'medium',
      dueDate: '2024-02-05'
    },
    {
      id: 7,
      title: 'Verify Payment Methods',
      description: 'Add and verify payment methods for tuition and fees',
      category: 'Finance',
      status: 'pending',
      priority: 'medium',
      dueDate: '2024-02-10'
    },
    {
      id: 8,
      title: 'Enable Notifications',
      description: 'Configure email and SMS notification preferences',
      category: 'Settings',
      status: 'pending',
      priority: 'low',
      dueDate: '2024-02-15'
    }
  ]);

  const completedCount = items.filter(i => i.status === 'completed').length;
  const progressPercentage = Math.round((completedCount / items.length) * 100);

  const handleToggleComplete = (id: number) => {
    setItems(items.map(item =>
      item.id === id
        ? {
            ...item,
            status: item.status === 'completed' ? 'pending' : 'completed',
            completedDate: item.status === 'completed' ? null : new Date().toISOString().split('T')[0]
          }
        : item
    ));
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle size={20} className="text-green-600" />;
      case 'in-progress':
        return <Clock size={20} className="text-orange-600 animate-pulse" />;
      default:
        return <Circle size={20} className="text-slate-400" />;
    }
  };

  const getPriorityBadge = (priority: string) => {
    const colors: Record<string, string> = {
      high: 'bg-red-100 text-red-800',
      medium: 'bg-orange-100 text-orange-800',
      low: 'bg-blue-100 text-blue-800'
    };
    return colors[priority] || colors.low;
  };

  const categories = [...new Set(items.map(i => i.category))];

  return (
    <PageErrorBoundary pageName="Profile Setup">
      <DashboardLayout>
        <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="font-display text-3xl font-bold text-foreground">Profile Setup Checklist</h1>
          <p className="text-muted-foreground mt-1">Complete your school profile to unlock all features</p>
        </div>

        {/* Progress Card */}
        <Card className="bg-gradient-to-r from-primary to-primary/80 border-0 text-primary-foreground">
          <CardContent className="p-8">
            <div className="flex justify-between items-start mb-6">
              <div>
                <p className="text-primary-foreground/80 text-sm mb-2">PROFILE COMPLETION</p>
                <h2 className="text-4xl font-bold mb-2">{progressPercentage}%</h2>
                <p className="text-primary-foreground/80">{completedCount} of {items.length} items completed</p>
              </div>
              <Star className="w-12 h-12 text-yellow-400" fill="currentColor" />
            </div>

            {/* Progress Bar */}
            <div className="w-full bg-primary-foreground/20 rounded-full h-3">
              <div
                className="bg-primary-foreground h-3 rounded-full transition-all duration-500"
                style={{ width: `${progressPercentage}%` }}
              />
            </div>

            {/* Benefits */}
            <div className="mt-6 text-sm text-primary-foreground/80">
              <p>✓ Complete profile to access: Advanced analytics, Custom reports, Premium features</p>
            </div>
          </CardContent>
        </Card>

        {/* Alerts */}
        {items.some(i => i.status === 'in-progress') && (
          <div className="bg-orange-50 border border-orange-200 rounded-lg p-4 mb-6 flex items-start gap-3">
            <AlertCircle size={20} className="text-orange-600 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-orange-900 mb-1">Items In Progress</h3>
              <p className="text-orange-800 text-sm">You have {items.filter(i => i.status === 'in-progress').length} item(s) in progress. Complete them to improve your profile score.</p>
            </div>
          </div>
        )}

        {/* Items by Category */}
        <div className="space-y-8">
          {categories.map(category => (
            <div key={category}>
              <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                <div className="w-1 h-6 bg-indigo-600 rounded" />
                {category}
              </h3>

              <div className="space-y-3">
                {items
                  .filter(item => item.category === category)
                  .map(item => (
                    <div
                      key={item.id}
                      className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 hover:shadow-md transition group"
                    >
                      <div className="flex gap-4">
                        {/* Checkbox */}
                        <button
                          onClick={() => handleToggleComplete(item.id)}
                          className="flex-shrink-0 mt-1 hover:scale-110 transition"
                        >
                          {getStatusIcon(item.status)}
                        </button>

                        {/* Content */}
                        <div className="flex-1">
                          <div className="flex items-start justify-between mb-2">
                            <div>
                              <h4
                                className={`font-semibold mb-1 ${
                                  item.status === 'completed'
                                    ? 'text-slate-500 line-through'
                                    : 'text-slate-900'
                                }`}
                              >
                                {item.title}
                              </h4>
                              <p
                                className={`text-sm ${
                                  item.status === 'completed' ? 'text-slate-400' : 'text-slate-600'
                                }`}
                              >
                                {item.description}
                              </p>
                            </div>
                          </div>

                          {/* Tags and Info */}
                          <div className="flex items-center gap-2 flex-wrap mt-3">
                            <span className={`text-xs px-2 py-1 rounded font-medium ${getPriorityBadge(item.priority)}`}>
                              {item.priority.charAt(0).toUpperCase() + item.priority.slice(1)} Priority
                            </span>
                            <span className="text-xs text-slate-500 flex items-center gap-1">
                              <Clock size={14} />
                              Due: {item.dueDate}
                            </span>
                            {item.status === 'completed' && item.completedDate && (
                              <span className="text-xs text-green-600 flex items-center gap-1">
                                <CheckCircle size={14} />
                                Completed: {item.completedDate}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Action Button */}
                        <button className="flex-shrink-0 p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition opacity-100">
                          <ChevronRight size={20} />
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>

        {/* Completion Message */}
        {progressPercentage === 100 && (
          <Card className="border-success bg-success/5">
            <CardContent className="p-6 text-center">
              <CheckCircle className="w-12 h-12 mx-auto text-success mb-4" fill="currentColor" />
              <h3 className="text-lg font-semibold text-foreground mb-2">Profile Setup Complete!</h3>
              <p className="text-muted-foreground mb-4">Congratulations! Your school profile is fully set up. You now have access to all premium features.</p>
              <Button variant="gold">
                View Dashboard
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
    </PageErrorBoundary>
  );
}
