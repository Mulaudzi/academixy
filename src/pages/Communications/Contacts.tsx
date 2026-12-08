import { canAct } from '@/config/navigationAccess';
import { useConfirmAction } from "@/components/ui/confirm-action";
import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Trash2, Edit2, Upload, Search } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import {SmsPortalLink} from '@/components/communications/SmsPortalLink';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
import {useRequestLease} from '@/hooks/useRequestLease';
import {useAuth} from '@/contexts/AuthContext';
import {schoolTerminology} from '@/lib/schoolProfile';

interface Contact {
  id: number;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  contact_type: 'parent' | 'student' | 'staff' | 'external';
  source_type?: 'student' | 'parent' | 'teacher' | 'staff' | 'driver' | 'manual' | 'external';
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
  const confirmAction = useConfirmAction();
  const {user}=useAuth();
  const canManage=canAct(user,'contacts.manage');
  const terms=schoolTerminology(user?.school_type);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [groups, setGroups] = useState<ContactGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError,setLoadError]=useState('');
  const [contactsUnavailable,setContactsUnavailable]=useState(false);
  const [showModal, setShowModal] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showGroupModal,setShowGroupModal]=useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [contactFilter, setContactFilter] = useState<'all' | Contact['contact_type']>('all');
  const [selectedGroup, setSelectedGroup] = useState<number | null>(null);
  const [newContactGroup,setNewContactGroup]=useState<number|null>(null);
  const [groupDraft,setGroupDraft]=useState({name:'',description:''});
  const [searchTerm, setSearchTerm] = useState('');
  const beginLoad=useRequestLease(String(selectedGroup??'all'));
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    contact_type: 'parent' as Contact['contact_type'],
    relationship: '',
  });

  const fetchData = useCallback(async () => {
    const lease=beginLoad('contacts');setLoading(true);setLoadError('');
    try {
      const path=selectedGroup===null?'/contacts':`/contacts?group_id=${encodeURIComponent(String(selectedGroup))}`;
      const[contactsRes,groupsRes]=await Promise.all([
        api.get<{contacts:Contact[]}>(path,{signal:lease.signal}),
        api.get<{groups:ContactGroup[]}>('/contact-groups',{signal:lease.signal}),
      ]);
      if(!lease.current())return;
      setContacts(contactsRes.data?.contacts||[]);setGroups(groupsRes.data?.groups||[]);setContactsUnavailable(false);
    } catch (error) {
      if(lease.current()) {
        setContacts([]);
        setGroups([]);
        const unavailable = error instanceof ApiError && error.status === 503;
        setContactsUnavailable(unavailable);
        setLoadError(unavailable ? 'School contacts are currently unavailable in Academixy. Use the SMS Portal to manage SMS contacts and campaigns.' : error instanceof Error ? error.message : 'Unable to load contacts');
      }
    } finally {
      if(lease.current())setLoading(false);lease.finish();
    }
  }, [selectedGroup,beginLoad]);

  // Fetch contacts and groups
  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      if (editingId) await api.put(`/contacts/${editingId}`, formData);
      else {
        const created=await api.post<{id:number}>('/contacts',formData);
        if(newContactGroup)await api.post(`/contact-groups/${newContactGroup}/contacts/${created.data.id}`,{});
      }
      setFormData({ first_name: '', last_name: '', email: '', phone: '', contact_type: 'parent', relationship: '' });
      setEditingId(null);
      setNewContactGroup(null);
      setShowModal(false);
      await fetchData();
      toast.success(editingId ? 'Contact updated' : 'Contact added');
    } catch (error) {
      console.error('Error adding contact:', error);
      toast.error(error instanceof Error ? error.message : 'Unable to save contact');
    } finally {
      setSaving(false);
    }
  };

  const openAddContact = () => {
    setEditingId(null);
    setFormData({ first_name: '', last_name: '', email: '', phone: '', contact_type: 'parent', relationship: '' });
    setNewContactGroup(selectedGroup);
    setShowModal(true);
  };

  const handleCreateGroup=async(event:React.FormEvent)=>{
    event.preventDefault();if(!groupDraft.name.trim()||saving)return;setSaving(true);
    try{const created=await api.post<{id:number}>('/contact-groups',{name:groupDraft.name.trim(),description:groupDraft.description.trim(),group_type:'custom'});setSelectedGroup(created.data.id);setGroupDraft({name:'',description:''});setShowGroupModal(false);await fetchData();toast.success('Contact group created');}
    catch(error){toast.error(error instanceof Error?error.message:'Unable to create contact group');}
    finally{setSaving(false);}
  };

  const openEditContact = (contact: Contact) => {
    if (contact.source_type && !['manual', 'external'].includes(contact.source_type)) {
      toast.info('Edit this linked contact from the corresponding person profile.');
      return;
    }
    setEditingId(contact.id);
    setFormData({
      first_name: contact.first_name ?? '', last_name: contact.last_name ?? '',
      email: contact.email ?? '', phone: contact.phone ?? '',
      contact_type: contact.contact_type, relationship: contact.relationship ?? '',
    });
    setShowModal(true);
  };

  const handleDeleteContact = async (id: number) => {
    if (await confirmAction({ title: 'Delete contact?', description: 'This removes the contact from the schoolâ€™s contact list.', action: 'Delete contact', destructive: true })) {
      try {
        await api.delete(`/contacts/${id}`);
        await fetchData();
        toast.success('Contact deleted');
      } catch (error) {
        console.error('Error deleting contact:', error);
        toast.error(error instanceof Error ? error.message : 'Unable to delete contact');
      }
    }
  };

  const handleImportCSV = async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('group_id', selectedGroup?.toString() || '');

    try {
      const response = await api.post<{imported: number; skipped: number}>('/contacts/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast(`Import completed: ${response.data?.imported} imported, ${response.data?.skipped} skipped`);
      setShowImport(false);
      await fetchData();
    } catch (error) {
      console.error('Error importing contacts:', error);
      toast.error(error instanceof Error?error.message:'Unable to import contacts');
    }
  };

  const filteredContacts = contacts.filter(c => {
    const search = searchTerm.toLowerCase();
    return (contactFilter === 'all' || c.contact_type === contactFilter) && (
      (c.first_name ?? '').toLowerCase().includes(search) ||
      (c.last_name ?? '').toLowerCase().includes(search) ||
      (c.email ?? '').toLowerCase().includes(search) ||
      (c.phone ?? '').includes(search)
    );
  });

  if (contactsUnavailable) {
    return <DashboardLayout><section className="space-y-4">
      <h1 className="text-3xl font-bold">Contacts</h1>
      <div className="space-y-3 rounded-xl border bg-card p-4">
        <p role="status">{loadError}</p>
        <div className="flex flex-wrap gap-2">
          <SmsPortalLink />
          <Button variant="outline" disabled={loading} onClick={() => void fetchData()}>Retry school contacts</Button>
        </div>
      </div>
    </section></DashboardLayout>;
  }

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
          {canManage&&<div className="flex gap-3">
            <Button
              variant="outline"
              disabled={loading} onClick={() => setShowImport(true)}
            >
              <Upload className="w-4 h-4 mr-2" /> Import CSV
            </Button>
            <Button
              variant="gold"
              disabled={loading}
              onClick={openAddContact}
            >
              <Plus className="w-4 h-4 mr-2" /> Add Contact
            </Button>
          </div>}
        </div>
        {loadError&&<div role="alert" className="flex items-center justify-between gap-4 rounded-lg border border-destructive/40 bg-destructive/5 p-4"><span>{loadError}</span><Button variant="outline" onClick={()=>void fetchData()}>Retry</Button></div>}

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
              <p className="text-muted-foreground text-sm mb-2">{terms.guardianPlural}</p>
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
          {canManage&&<Button variant="outline" disabled={loading} onClick={()=>setShowGroupModal(true)} className="whitespace-nowrap"><Plus className="mr-2 h-4 w-4"/>New group</Button>}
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
          <select
            aria-label="Filter contacts by type"
            value={contactFilter}
            onChange={(event) => setContactFilter(event.target.value as typeof contactFilter)}
            className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground"
          >
            <option value="all">All types</option>
            <option value="parent">{terms.guardianPlural}</option>
            <option value="student">{terms.learnerPlural}</option>
            <option value="staff">Staff</option>
            <option value="external">External</option>
          </select>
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
                      {canManage&&<div className="flex justify-end gap-2">
                        <Button size="sm" variant="ghost" onClick={() => openEditContact(contact)} title={contact.source_type && !['manual', 'external'].includes(contact.source_type) ? 'Edit from person profile' : 'Edit contact'}>
                          <Edit2 className="w-4 h-4" />
                        </Button>
                        <Button size="sm" variant="ghost" disabled={Boolean(contact.source_type && !['manual', 'external'].includes(contact.source_type))} onClick={() => handleDeleteContact(contact.id)} title={contact.source_type && !['manual', 'external'].includes(contact.source_type) ? 'Linked contacts cannot be deleted' : 'Delete contact'}>
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>}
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
            <h2 className="text-2xl font-bold text-slate-900 mb-4">{editingId ? 'Edit Contact' : 'Add Contact'}</h2>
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
                onChange={(e) => setFormData({...formData, contact_type: e.target.value as typeof formData.contact_type})}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              >
                <option value="parent">Parent</option>
                <option value="student">Student</option>
                <option value="staff">Staff</option>
                <option value="external">External</option>
              </select>
              {!editingId&&<select aria-label="Add contact to group" value={newContactGroup??''} onChange={event=>setNewContactGroup(event.target.value?Number(event.target.value):null)} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"><option value="">No group</option>{groups.map(group=><option key={group.id} value={group.id}>{group.name}</option>)}</select>}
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
                  disabled={saving}
                  className="flex-1 bg-indigo-600 text-white py-2 rounded-lg hover:bg-indigo-700 transition font-medium"
                >
                  {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Add Contact'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => { setShowModal(false); setEditingId(null); }}
                  className="flex-1 bg-slate-200 text-slate-700 py-2 rounded-lg hover:bg-slate-300 transition font-medium"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showGroupModal&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><div role="dialog" aria-label="Create contact group" className="w-full max-w-md rounded-xl bg-white p-6 shadow-lg"><h2 className="mb-4 text-2xl font-bold text-slate-900">Create contact group</h2><form onSubmit={handleCreateGroup} className="space-y-4"><Input required maxLength={100} placeholder="Group name" value={groupDraft.name} onChange={event=>setGroupDraft(current=>({...current,name:event.target.value}))}/><Input maxLength={500} placeholder="Description (optional)" value={groupDraft.description} onChange={event=>setGroupDraft(current=>({...current,description:event.target.value}))}/><div className="flex gap-3"><Button type="submit" disabled={saving} className="flex-1">{saving?'Creating…':'Create group'}</Button><Button type="button" variant="outline" disabled={saving} onClick={()=>setShowGroupModal(false)} className="flex-1">Cancel</Button></div></form></div></div>}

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
