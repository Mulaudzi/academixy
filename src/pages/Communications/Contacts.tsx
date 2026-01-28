import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Edit2, Upload, Search, Filter } from 'lucide-react';
import { api } from '@/lib/api';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PageErrorBoundary } from '@/components/errors/PageErrorBoundary';
import { PageLoadingFallback } from '@/components/errors/PageLoadingFallback';

interface Contact {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  contact_type: 'parent' | 'student' | 'staff' | 'external';
  relationship?: string;
  is_opted_out: boolean;
}

interface ContactGroup {
  id: number;
  name: string;
  group_type: string;
  member_count: number;
}

export default function ContactsPage() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [groups, setGroups] = useState<ContactGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    contact_type: 'parent' as const,
    relationship: '',
  });

  // Fetch contacts and groups
  useEffect(() => {
    fetchData();
  }, [selectedGroup]);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Get contacts
      const contactsRes = await api.get(`/contacts?school_id=${localStorage.getItem('school_id')}&group_id=${selectedGroup || ''}`);
      setContacts(contactsRes.data?.contacts || []);

      // Get groups
      const groupsRes = await api.get(`/contact-groups?school_id=${localStorage.getItem('school_id')}`);
      setGroups(groupsRes.data?.groups || []);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/contacts', {
        school_id: localStorage.getItem('school_id'),
        ...formData,
        created_by: localStorage.getItem('user_id'),
      });
      setFormData({ first_name: '', last_name: '', email: '', phone: '', contact_type: 'parent', relationship: '' });
      setShowModal(false);
      fetchData();
    } catch (error) {
      console.error('Error adding contact:', error);
    }
  };

  const handleDeleteContact = async (id: number) => {
    if (confirm('Are you sure you want to delete this contact?')) {
      try {
        await api.delete(`/contacts/${id}`);
        fetchData();
      } catch (error) {
        console.error('Error deleting contact:', error);
      }
    }
  };

  const handleImportCSV = async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('school_id', localStorage.getItem('school_id') || '');
    formData.append('group_id', selectedGroup?.toString() || '');

    try {
      const response = await api.post('/contacts/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      alert(`Import completed: ${response.data?.imported} imported, ${response.data?.skipped} skipped`);
      setShowImport(false);
      fetchData();
    } catch (error) {
      console.error('Error importing contacts:', error);
    }
  };

  const filteredContacts = contacts.filter(c =>
    c.first_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.last_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.phone.includes(searchTerm)
  );

  if (loading && contacts.length === 0) {
    return <PageLoadingFallback title="Contacts" />;
  }

  return (
    <PageErrorBoundary pageName="Contacts">
      <DashboardLayout>
        <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Contacts</h1>
            <p className="text-muted-foreground mt-1">Manage your school communication contacts</p>
          </div>
          <div className="flex gap-3">
            <Button
              variant="outline"
              onClick={() => setShowImport(true)}
            >
              <Upload className="w-4 h-4 mr-2" /> Import CSV
            </Button>
            <Button
              variant="gold"
              onClick={() => setShowModal(true)}
            >
              <Plus className="w-4 h-4 mr-2" /> Add Contact
            </Button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="border-border">
            <CardContent className="p-6">
              <p className="text-muted-foreground text-sm mb-2">Total Contacts</p>
              <p className="text-3xl font-bold text-foreground">{contacts.length}</p>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-6">
              <p className="text-muted-foreground text-sm mb-2">Groups</p>
              <p className="text-3xl font-bold text-foreground">{groups.length}</p>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-6">
              <p className="text-muted-foreground text-sm mb-2">Parents</p>
              <p className="text-3xl font-bold text-foreground">{contacts.filter(c => c.contact_type === 'parent').length}</p>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-6">
              <p className="text-muted-foreground text-sm mb-2">Opted Out</p>
              <p className="text-3xl font-bold text-destructive">{contacts.filter(c => c.is_opted_out).length}</p>
            </CardContent>
          </Card>
        </div>

        {/* Groups Filter */}
        <div className="flex gap-2 overflow-x-auto pb-2 border-b border-border">
          <Button
            variant={selectedGroup === null ? "gold" : "outline"}
            onClick={() => setSelectedGroup(null)}
            className="whitespace-nowrap"
          >
            All Contacts
          </Button>
          {groups.map(group => (
            <Button
              key={group.id}
              variant={selectedGroup === group.id ? "gold" : "outline"}
              onClick={() => setSelectedGroup(group.id)}
              className="whitespace-nowrap"
            >
              {group.name} ({group.member_count})
            </Button>
          ))}
        </div>

        {/* Search & Filter */}
        <div className="flex gap-3">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search contacts..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
          <Button variant="outline">
            <Filter className="w-4 h-4 mr-2" /> Filter
          </Button>
        </div>

        {/* Contacts Table */}
        <Card className="border-border">
          <Table>
            <TableHeader>
              <TableHead className="text-foreground">Name</TableHead>
              <TableHead className="text-foreground">Email</TableHead>
              <TableHead className="text-foreground">Phone</TableHead>
              <TableHead className="text-foreground">Type</TableHead>
              <TableHead className="text-foreground">Status</TableHead>
              <TableHead className="text-right text-foreground">Actions</TableHead>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                    Loading contacts...
                  </TableCell>
                </TableRow>
              ) : filteredContacts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                    No contacts found
                  </TableCell>
                </TableRow>
              ) : (
                filteredContacts.map(contact => (
                  <TableRow key={contact.id}>
                    <TableCell className="text-foreground">
                      <div className="font-medium">{contact.first_name} {contact.last_name}</div>
                      {contact.relationship && <div className="text-sm text-muted-foreground">{contact.relationship}</div>}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{contact.email}</TableCell>
                    <TableCell className="text-muted-foreground">{contact.phone}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="bg-blue-100 text-blue-700 border-0">
                        {contact.contact_type}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {contact.is_opted_out ? (
                        <Badge variant="destructive" className="bg-red-100 text-red-700 border-0">
                          Opted Out
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="bg-green-100 text-green-700 border-0">
                          Active
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="ghost">
                          <Edit2 className="w-4 h-4" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => handleDeleteContact(contact.id)}>
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>

      {/* Add Contact Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-lg max-w-md w-full p-6">
            <h2 className="text-2xl font-bold text-slate-900 mb-4">Add Contact</h2>
            <form onSubmit={handleAddContact} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <input
                  type="text"
                  placeholder="First Name *"
                  required
                  value={formData.first_name}
                  onChange={(e) => setFormData({...formData, first_name: e.target.value})}
                  className="px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
                <input
                  type="text"
                  placeholder="Last Name"
                  value={formData.last_name}
                  onChange={(e) => setFormData({...formData, last_name: e.target.value})}
                  className="px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>
              <input
                type="email"
                placeholder="Email"
                value={formData.email}
                onChange={(e) => setFormData({...formData, email: e.target.value})}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
              <input
                type="tel"
                placeholder="Phone *"
                required
                value={formData.phone}
                onChange={(e) => setFormData({...formData, phone: e.target.value})}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
              <select
                value={formData.contact_type}
                onChange={(e) => setFormData({...formData, contact_type: e.target.value as any})}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              >
                <option value="parent">Parent</option>
                <option value="student">Student</option>
                <option value="staff">Staff</option>
                <option value="external">External</option>
              </select>
              <input
                type="text"
                placeholder="Relationship (e.g., Father, Mother)"
                value={formData.relationship}
                onChange={(e) => setFormData({...formData, relationship: e.target.value})}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
              <div className="flex gap-3 pt-4">
                <button
                  type="submit"
                  className="flex-1 bg-indigo-600 text-white py-2 rounded-lg hover:bg-indigo-700 transition font-medium"
                >
                  Add Contact
                </button>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 bg-slate-200 text-slate-700 py-2 rounded-lg hover:bg-slate-300 transition font-medium"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import CSV Modal */}
      {showImport && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-lg max-w-md w-full p-6">
            <h2 className="text-2xl font-bold text-slate-900 mb-4">Import Contacts</h2>
            <div className="border-2 border-dashed border-slate-300 rounded-lg p-8 text-center">
              <Upload className="mx-auto mb-3 text-slate-400" size={32} />
              <p className="text-slate-700 font-medium mb-1">Drag and drop CSV file here</p>
              <p className="text-slate-600 text-sm mb-4">or click to select</p>
              <input
                type="file"
                accept=".csv"
                onChange={(e) => {
                  if (e.target.files?.[0]) {
                    handleImportCSV(e.target.files[0]);
                  }
                }}
                className="hidden"
                id="csv-upload"
              />
              <label htmlFor="csv-upload" className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition font-medium cursor-pointer inline-block">
                Select File
              </label>
            </div>
            <Button
              onClick={() => setShowImport(false)}
              variant="outline"
              className="w-full mt-4"
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
      </div>
    </DashboardLayout>
    </PageErrorBoundary>
  );
}
