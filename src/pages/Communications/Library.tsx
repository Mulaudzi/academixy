import React, { useState } from 'react';
import { Book, Search, Filter, Download, Eye, Heart, MoreVertical, Plus, X } from 'lucide-react';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { PageErrorBoundary } from '@/components/errors/PageErrorBoundary';

export default function Library() {
  const [selectedSection, setSelectedSection] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);

  const sections = [
    { id: 'all', name: 'All Resources', count: 342 },
    { id: 'textbooks', name: 'Textbooks', count: 128, access: 'Grades 8-12' },
    { id: 'notes', name: 'Study Notes', count: 95, access: 'All Students' },
    { id: 'exams', name: 'Past Exams', count: 67, access: 'Grades 10-12' },
    { id: 'videos', name: 'Video Lessons', count: 42, access: 'All Grades' },
    { id: 'reference', name: 'Reference Materials', count: 10, access: 'Staff Only' },
  ];

  const resources = [
    {
      id: 1,
      title: 'Mathematics Textbook Grade 10',
      category: 'Textbooks',
      format: 'PDF',
      size: '24 MB',
      access: 'Grades 8-12',
      downloads: 342,
      likes: 89,
      uploadedDate: '2024-01-15'
    },
    {
      id: 2,
      title: 'English Literature Summary',
      category: 'Study Notes',
      format: 'PDF',
      size: '3.2 MB',
      access: 'All Students',
      downloads: 156,
      likes: 45,
      uploadedDate: '2024-01-14'
    },
    {
      id: 3,
      title: 'Science Practical Videos',
      category: 'Video Lessons',
      format: 'Video',
      size: '456 MB',
      access: 'All Grades',
      downloads: 89,
      likes: 67,
      uploadedDate: '2024-01-13'
    },
    {
      id: 4,
      title: '2023 Mathematics Final Exam',
      category: 'Past Exams',
      format: 'PDF',
      size: '2.8 MB',
      access: 'Grades 10-12',
      downloads: 234,
      likes: 112,
      uploadedDate: '2024-01-12'
    },
    {
      id: 5,
      title: 'History Timeline Poster',
      category: 'Reference Materials',
      format: 'Image',
      size: '5.1 MB',
      access: 'Staff Only',
      downloads: 45,
      likes: 23,
      uploadedDate: '2024-01-11'
    },
    {
      id: 6,
      title: 'Chemistry Lab Guide',
      category: 'Textbooks',
      format: 'PDF',
      size: '18 MB',
      access: 'Grades 8-12',
      downloads: 178,
      likes: 92,
      uploadedDate: '2024-01-10'
    },
  ];

  const filteredResources = resources.filter(resource => {
    const matchesSearch = resource.title.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesSection = selectedSection === 'all' || resource.category.toLowerCase() === selectedSection.toLowerCase();
    return matchesSearch && matchesSection;
  });

  const getFormatIcon = (format: string) => {
    const icons: Record<string, string> = {
      'PDF': '📄',
      'Video': '🎥',
      'Image': '🖼️',
      'Link': '🔗'
    };
    return icons[format] || '📎';
  };

  return (
    <PageErrorBoundary pageName="Library">
      <DashboardLayout>
        <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-start">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">School Library</h1>
            <p className="text-muted-foreground mt-1">Access and manage educational resources and materials</p>
          </div>
          <Button variant="gold" onClick={() => setShowAddModal(true)}>
            <Plus className="w-4 h-4 mr-2" /> Add Resource
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card className="border-border bg-card">
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground mb-1">Total Resources</p>
              <p className="text-2xl font-bold text-foreground">342</p>
            </CardContent>
          </Card>
          <Card className="border-border bg-card">
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground mb-1">Total Downloads</p>
              <p className="text-2xl font-bold text-foreground">1,044</p>
            </CardContent>
          </Card>
          <Card className="border-border bg-card">
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground mb-1">Total Likes</p>
              <p className="text-2xl font-bold text-foreground">440</p>
            </CardContent>
          </Card>
          <Card className="border-border bg-card">
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground mb-1">Storage Used</p>
              <p className="text-2xl font-bold text-foreground">2.3 GB</p>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Sidebar - Sections */}
          <div className="lg:col-span-1">
            <Card className="border-border bg-card sticky top-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Filter size={18} /> Sections
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {sections.map((section) => (
                  <button
                    key={section.id}
                    onClick={() => setSelectedSection(section.id)}
                    className={`w-full text-left px-4 py-3 rounded-lg transition ${
                      selectedSection === section.id
                        ? 'bg-primary/10 text-primary font-medium border border-primary'
                        : 'hover:bg-secondary text-foreground'
                    }`}
                  >
                    <div className="flex justify-between items-center">
                      <span>{section.name}</span>
                      <Badge variant="secondary">{section.count}</Badge>
                    </div>
                    {section.access && <p className="text-xs text-muted-foreground mt-1">{section.access}</p>}
                  </button>
                ))}
              </CardContent>
            </Card>
          </div>

          {/* Main Content */}
          <div className="lg:col-span-3">
            {/* Search Bar */}
            <div className="mb-6">
              <div className="relative">
                <Search className="absolute left-4 top-3 text-muted-foreground" size={20} />
                <Input
                  type="text"
                  placeholder="Search resources..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-12"
                />
              </div>
            </div>

            {/* Resources Grid */}
            <div className="space-y-4">
              {filteredResources.length > 0 ? (
                filteredResources.map((resource) => (
                  <Card key={resource.id} className="border-border bg-card hover:shadow-md transition">
                    <CardContent className="p-6">
                      <div className="flex gap-4">
                        {/* Icon */}
                        <div className="text-4xl">{getFormatIcon(resource.format)}</div>

                        {/* Content */}
                        <div className="flex-1">
                          <div className="flex justify-between items-start mb-2">
                            <div>
                              <h4 className="font-semibold text-foreground text-lg mb-1">{resource.title}</h4>
                              <div className="flex gap-2 flex-wrap">
                                <Badge variant="outline">{resource.format}</Badge>
                                <Badge variant="outline">{resource.category}</Badge>
                                <Badge variant="outline">{resource.access}</Badge>
                              </div>
                            </div>
                            <button className="p-2 text-muted-foreground hover:text-foreground opacity-100 transition">
                              <MoreVertical size={18} />
                            </button>
                          </div>

                          {/* Stats */}
                          <div className="flex gap-6 text-sm text-muted-foreground mt-3">
                            <span>{resource.size}</span>
                            <span>Uploaded: {resource.uploadedDate}</span>
                            <div className="flex items-center gap-1">
                              <Download size={16} /> {resource.downloads} downloads
                            </div>
                            <div className="flex items-center gap-1">
                              <Heart size={16} /> {resource.likes} likes
                            </div>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" className="p-2">
                            <Eye size={18} />
                          </Button>
                          <Button variant="outline" size="sm" className="p-2">
                            <Download size={18} />
                          </Button>
                          <Button variant="outline" size="sm" className="p-2">
                            <Heart size={18} />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))
              ) : (
                <Card className="border-border bg-card">
                  <CardContent className="p-12 text-center">
                    <Book size={48} className="mx-auto text-muted-foreground mb-4" />
                    <p className="text-muted-foreground">No resources found</p>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Add Resource Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <Card className="border-border bg-card max-w-md w-full mx-4">
            <CardHeader className="flex justify-between items-center pb-3 border-b border-border">
              <CardTitle>Add New Resource</CardTitle>
              <button onClick={() => setShowAddModal(false)} className="p-1 hover:bg-secondary rounded">
                <X size={20} />
              </button>
            </CardHeader>

            <CardContent className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">Resource Title</label>
                <Input type="text" placeholder="Enter title" />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-2">Category</label>
                <select className="w-full px-4 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary">
                  <option>Textbooks</option>
                  <option>Study Notes</option>
                  <option>Past Exams</option>
                  <option>Video Lessons</option>
                  <option>Reference Materials</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-2">Access Level</label>
                <select className="w-full px-4 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary">
                  <option>All Students</option>
                  <option>All Grades</option>
                  <option>Grades 8-12</option>
                  <option>Grades 10-12</option>
                  <option>Staff Only</option>
                </select>
              </div>

              <div className="flex gap-3">
                <Button
                  variant="outline"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button variant="gold" className="flex-1">
                  Add Resource
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </DashboardLayout>
    </PageErrorBoundary>
  );
}
