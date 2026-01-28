import React, { useState } from 'react';
import { MessageCircle, Send, Mail, Zap, Library, CheckCircle, BookOpen, HelpCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PageErrorBoundary } from '@/components/errors/PageErrorBoundary';

export default function CommunicationsHub() {
  const features = [
    {
      icon: MessageCircle,
      title: 'Contacts',
      description: 'Manage school contacts and organize them into groups',
      href: '/communications/contacts',
      color: 'from-blue-500 to-blue-600',
      stats: '2,450 contacts'
    },
    {
      icon: Send,
      title: 'SMS Campaigns',
      description: 'Send targeted SMS messages to groups of contacts',
      href: '/communications/campaigns',
      color: 'from-purple-500 to-purple-600',
      stats: '24 campaigns'
    },
    {
      icon: Mail,
      title: 'Email Campaigns',
      description: 'Create and send professional email campaigns',
      href: '/communications/campaigns',
      color: 'from-green-500 to-green-600',
      stats: '18 campaigns'
    },
    {
      icon: Zap,
      title: 'Credits & Wallet',
      description: 'Buy and manage SMS/Email credits with pricing transparency',
      href: '/communications/credits',
      color: 'from-orange-500 to-orange-600',
      stats: 'R 2,450 balance'
    },
    {
      icon: Library,
      title: 'Library',
      description: 'Manage school resources, books, and downloadable materials',
      href: '/communications/library',
      color: 'from-indigo-500 to-indigo-600',
      stats: '342 resources'
    },
    {
      icon: CheckCircle,
      title: 'Profile Setup',
      description: 'Complete your school profile with required documents',
      href: '/communications/profile-setup',
      color: 'from-pink-500 to-pink-600',
      stats: '6/8 complete'
    },
    {
      icon: BookOpen,
      title: 'Onboarding',
      description: 'Access guided tutorials and system walkthrough',
      href: '/communications/onboarding',
      color: 'from-teal-500 to-teal-600',
      stats: 'Tutorial mode'
    },
    {
      icon: HelpCircle,
      title: 'Help & Support',
      description: 'Get contextual hints and access support resources',
      href: '/support',
      color: 'from-cyan-500 to-cyan-600',
      stats: 'Always available'
    }
  ];

  return (
    <PageErrorBoundary pageName="Communications Hub">
      <DashboardLayout>
        <div className="space-y-6">
        {/* Hero Section */}
        <div>
          <h1 className="font-display text-3xl font-bold text-foreground">Communications Hub</h1>
          <p className="text-muted-foreground mt-1">Manage all your school communications in one place. Send campaigns, organize contacts, manage resources, and track your credit usage.</p>
          <div className="flex gap-4 mt-4">
            <Button variant="gold" asChild>
              <Link to="/communications/contacts">
                <MessageCircle className="w-4 h-4 mr-2" /> Get Started
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/support">Learn More</Link>
            </Button>
          </div>
        </div>

        {/* Stats Bar */}
        <div className="grid grid-cols-4 gap-4">
          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <p className="text-muted-foreground text-sm mb-2">Total Contacts</p>
              <p className="text-3xl font-bold text-foreground">2,450</p>
              <p className="text-xs text-muted-foreground mt-2">+85 this month</p>
            </CardContent>
          </Card>
          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <p className="text-muted-foreground text-sm mb-2">Campaigns Sent</p>
              <p className="text-3xl font-bold text-foreground">42</p>
              <p className="text-xs text-muted-foreground mt-2">89.3% open rate</p>
            </CardContent>
          </Card>
          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <p className="text-muted-foreground text-sm mb-2">Credits Balance</p>
              <p className="text-3xl font-bold text-foreground">R 2,450</p>
              <p className="text-xs text-muted-foreground mt-2">9,800 SMS credits</p>
            </CardContent>
          </Card>
          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <p className="text-muted-foreground text-sm mb-2">Profile Complete</p>
              <p className="text-3xl font-bold text-foreground">75%</p>
              <p className="text-xs text-muted-foreground mt-2">2 items remaining</p>
            </CardContent>
          </Card>
        </div>

        {/* Quick Actions */}
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-lg">Quick Actions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Button variant="outline" asChild className="h-auto flex-col py-4">
                <Link to="/communications/contacts">
                  <div className="text-2xl mb-2">👥</div>
                  <p className="text-sm">Add Contacts</p>
                </Link>
              </Button>
              <Button variant="outline" asChild className="h-auto flex-col py-4">
                <Link to="/communications/campaigns">
                  <div className="text-2xl mb-2">📨</div>
                  <p className="text-sm">Send Campaign</p>
                </Link>
              </Button>
              <Button variant="outline" asChild className="h-auto flex-col py-4">
                <Link to="/communications/credits">
                  <div className="text-2xl mb-2">💳</div>
                  <p className="text-sm">Buy Credits</p>
                </Link>
              </Button>
              <Button variant="outline" asChild className="h-auto flex-col py-4">
                <Link to="/communications/library">
                  <div className="text-2xl mb-2">📚</div>
                  <p className="text-sm">Manage Library</p>
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Feature Grid */}
        <div>
          <h2 className="font-display text-2xl font-bold text-foreground mb-6">Core Features</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <Card key={feature.title} className="border-border bg-card hover:shadow-lg transition cursor-pointer">
                  <Link to={feature.href} className="block">
                    {/* Icon Background */}
                    <div className={`bg-gradient-to-br ${feature.color} h-24 flex items-center justify-center`}>
                      <Icon size={32} className="text-white" />
                    </div>

                    {/* Content */}
                    <CardContent className="p-4">
                      <h3 className="font-semibold text-foreground mb-2">{feature.title}</h3>
                      <p className="text-sm text-muted-foreground mb-3">{feature.description}</p>
                      <p className="text-xs font-medium text-primary">{feature.stats}</p>
                    </CardContent>
                  </Link>
                </Card>
              );
            })}
          </div>
        </div>

        {/* Tips Section */}
        <Card className="border-blue-200 bg-blue-50">
          <CardContent className="p-6">
            <h3 className="font-semibold text-blue-900 mb-4">💡 Pro Tips</h3>
            <ul className="space-y-2 text-blue-800 text-sm">
              <li>• Organize contacts into groups for targeted messaging</li>
              <li>• Use templates for consistent email communications</li>
              <li>• Monitor your credit balance to avoid running out during campaigns</li>
              <li>• Check campaign analytics to improve engagement rates</li>
              <li>• Complete your profile setup to unlock advanced features</li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
    </PageErrorBoundary>
  );
}
