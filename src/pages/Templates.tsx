import { canAct } from '@/config/navigationAccess';
import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Search,
  Plus,
  Edit,
  Trash2,
  Copy,
  Mail,
  MessageSquare,
  MoreVertical,
  Eye,
  Loader2,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import api from "@/lib/api";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {useSuggestionShortcut} from '@/hooks/useSuggestionShortcut';
import { useAuth } from '@/contexts/AuthContext';

interface Template {
  id: number;
  entity_code?: string;
  name: string;
  type: "sms" | "email";
  subject?: string;
  body: string;
  placeholders?: string[];
  category?: string;
  status: "active" | "inactive";
  created_at?: string;
}
type Placeholder={name:string;token:string};

const ScopedTemplates = () => {
  const { user } = useAuth();
  const canCreate = canAct(user, 'templates.create');
  const canEdit = canAct(user, 'templates.update');
  const canDelete = canAct(user, 'templates.delete');
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);
  const [previewTemplate, setPreviewTemplate] = useState<Template | null>(null);
  const [placeholders,setPlaceholders]=useState<Placeholder[]>([]);
  const [newTemplate, setNewTemplate] = useState<Partial<Template>>({
    name: "",
    type: "sms",
    subject: "",
    body: "",
    category: "General",
    status: "active",
  });
  const applyNewSuggestion=useCallback((field:string,value:string)=>setNewTemplate(current=>field==='subject'?{...current,subject:value}:field==='content'?{...current,body:value}:current),[]);
  const applyEditSuggestion=useCallback((field:string,value:string)=>setEditingTemplate(current=>current?(field==='subject'?{...current,subject:value}:field==='content'?{...current,body:value}:current):current),[]);
  const newSuggestion=useSuggestionShortcut('message-template',{title:newTemplate.name,category:newTemplate.category,subject:newTemplate.subject,content:newTemplate.body},applyNewSuggestion,isAddOpen&&!isSubmitting);
  const editSuggestion=useSuggestionShortcut('message-template',{title:editingTemplate?.name,category:editingTemplate?.category,subject:editingTemplate?.subject,content:editingTemplate?.body},applyEditSuggestion,!!editingTemplate&&!isSubmitting);

  useEffect(() => {
    loadTemplates();
  }, []);

  const loadTemplates = async () => {
    try {
      setLoading(true);
      const [response,catalog] = await Promise.all([api.getTemplates<Template[]>(),api.getTemplatePlaceholders<Placeholder[]>()]);
      if (Array.isArray(response.data)) {
        setTemplates(response.data);
      } else {
        toast.error("Failed to load templates");
      }
      setPlaceholders(Array.isArray(catalog.data)?catalog.data:[]);
    } catch (error: unknown) {
      console.error("Error loading templates:", error);
      toast.error("Failed to load templates");
    } finally {
      setLoading(false);
    }
  };

  const filteredTemplates = templates.filter(t => {
    const matchesSearch = t.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = typeFilter === "all" || t.type === typeFilter;
    return matchesSearch && matchesType;
  });

  const addPlaceholder=(token:string)=>setNewTemplate(current=>({...current,body:`${current.body??''}${current.body?' ':''}${token}`}));

  const handleAddTemplate = async () => {
    if (!newTemplate.name?.trim() || !newTemplate.body?.trim() || (newTemplate.type==='email'&&!newTemplate.subject?.trim())) {
      toast.error("Please fill in all required fields");
      return;
    }

    setIsSubmitting(true);
    try {
      const templateData = {
        name: newTemplate.name,
        type: newTemplate.type,
        subject: newTemplate.subject || undefined,
        content: newTemplate.body,
        category: newTemplate.category || "General",
        status: newTemplate.status || "active",
      };

      const response = await api.createTemplate(templateData);
      if (response.success) {
        toast.success("Template created successfully");
        setIsAddOpen(false);
        setNewTemplate({ name: "", type: "sms", subject: "", body: "", category: "General", status: "active" });
        await loadTemplates();
      } else {
        toast.error(response.message || "Failed to create template");
      }
    } catch (error: unknown) {
      console.error("Error creating template:", error);
      toast.error(error instanceof Error ? error.message : "Failed to create template");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteTemplate = async (id: number) => {
    try {
      const response = await api.deleteTemplate(id);
      if (response.success) {
        setTemplates(templates.filter(t => t.id !== id));
        toast.success("Template deleted");
        await loadTemplates();
      } else {
        toast.error("Failed to delete template");
      }
    } catch (error: unknown) {
      console.error("Error deleting template:", error);
      toast.error(error instanceof Error ? error.message : "Failed to delete template");
    }
  };

  const handleUpdateTemplate=async()=>{
    if(!editingTemplate||!editingTemplate.name.trim()||!editingTemplate.body.trim()||(editingTemplate.type==='email'&&!editingTemplate.subject?.trim())){toast.error('Please fill in all required fields');return;}
    setIsSubmitting(true);
    try{await api.updateTemplate(editingTemplate.id,{name:editingTemplate.name,type:editingTemplate.type,category:editingTemplate.category??'General',subject:editingTemplate.subject||'',content:editingTemplate.body,status:editingTemplate.status});toast.success('Template updated');setEditingTemplate(null);await loadTemplates();}
    catch(error){console.error('Error updating template:',error);toast.error(error instanceof Error?error.message:'Failed to update template');}
    finally{setIsSubmitting(false);}
  };
  const duplicateTemplate=(template:Template)=>{setNewTemplate({name:`${template.name} copy`,type:template.type,subject:template.subject??'',body:template.body,category:template.category??'General',status:'active'});setIsAddOpen(true);};

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {loading ? (
          <div className="flex items-center justify-center min-h-screen">
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <p className="text-muted-foreground">Loading templates...</p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-bold text-foreground">Message Templates</h1>
                <p className="text-muted-foreground font-body mt-1">Create and manage SMS & email templates</p>
              </div>
              {canCreate && <Dialog open={isAddOpen} onOpenChange={open=>{if(open)setIsAddOpen(true);else if(!isSubmitting)setIsAddOpen(false);}}>
                <DialogTrigger asChild>
                  <Button variant="gold"><Plus className="w-4 h-4 mr-2" />Create Template</Button>
                </DialogTrigger>
                <DialogContent className="max-w-2xl" onKeyDown={newSuggestion.onKeyDown}>
                  <DialogHeader><DialogTitle>Create Message Template</DialogTitle></DialogHeader>
                  <fieldset disabled={isSubmitting} className="grid gap-4 py-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div><Label>Template Name</Label><Input value={newTemplate.name} onChange={e => setNewTemplate({ ...newTemplate, name: e.target.value })} placeholder="e.g., Fee Reminder" /></div>
                      <div><Label>Type</Label>
                        <Select value={newTemplate.type} onValueChange={v => setNewTemplate({ ...newTemplate, type: v as typeof newTemplate.type })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="sms">SMS</SelectItem>
                            <SelectItem value="email">Email</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div><Label>Category</Label>
                        <Select value={newTemplate.category} onValueChange={v => setNewTemplate({ ...newTemplate, category: v })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="General">General</SelectItem>
                            <SelectItem value="Finance">Finance</SelectItem>
                            <SelectItem value="Attendance">Attendance</SelectItem>
                            <SelectItem value="Academic">Academic</SelectItem>
                            <SelectItem value="Events">Events</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      {newTemplate.type === "email" && (
                        <div><Label>Subject</Label><Input data-suggestion-field="subject" value={newTemplate.subject} onChange={e => setNewTemplate({ ...newTemplate, subject: e.target.value })} placeholder="Email subject line" /></div>
                      )}
                    </div>
                    <div>
                      <Label>Message Body</Label>
                      <Textarea 
                        data-suggestion-field="content"
                        value={newTemplate.body} 
                        onChange={e => setNewTemplate({ ...newTemplate, body: e.target.value })} 
                        placeholder="Use {placeholders} for dynamic content..."
                        rows={6}
                      />
                      <p className="mt-2 text-xs text-muted-foreground">Press Ctrl+Space in the subject or message for a school-aware draft suggestion. {newSuggestion.message}</p>
                      <p className="text-xs text-muted-foreground mt-2">Insert a supported placeholder:</p>
                      <div className="mt-2 flex flex-wrap gap-2">{placeholders.map(placeholder=><Button key={placeholder.name} type="button" size="sm" variant="outline" onClick={()=>addPlaceholder(placeholder.token)}>{placeholder.token}</Button>)}</div>
                      {!!newTemplate.body&&<p className="mt-2 rounded border bg-muted/40 p-3 text-sm"><strong>Preview:</strong> {newTemplate.body}</p>}
                    </div>
                  </fieldset>
                  <div className="flex justify-end gap-3">
                    <Button variant="outline" disabled={isSubmitting} onClick={() => setIsAddOpen(false)}>Cancel</Button>
                    <Button variant="gold" onClick={handleAddTemplate} disabled={isSubmitting||newSuggestion.busy}>
                      {isSubmitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                      Create Template
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>}
            </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                <MessageSquare className="w-6 h-6 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold">{templates.filter(t => t.type === "sms").length}</p>
                <p className="text-sm text-muted-foreground">SMS Templates</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-accent/10 flex items-center justify-center">
                <Mail className="w-6 h-6 text-accent" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold">{templates.filter(t => t.type === "email").length}</p>
                <p className="text-sm text-muted-foreground">Email Templates</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-success/10 flex items-center justify-center">
                <Copy className="w-6 h-6 text-success" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold">{templates.filter(t => t.status === "active").length}</p>
                <p className="text-sm text-muted-foreground">Active</p>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="border-border">
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input placeholder="Search templates..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-10" />
              </div>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="sms">SMS</SelectItem>
                  <SelectItem value="email">Email</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Template Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="hidden md:table-cell">Category</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredTemplates.map((template, index) => (
                  <motion.tr key={template.entity_code??template.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: index * 0.03 }} className="group">
                    <TableCell>
                      <div className="flex items-center gap-3">
                        {template.type === "sms" ? <MessageSquare className="w-4 h-4 text-primary" /> : <Mail className="w-4 h-4 text-accent" />}
                        <span className="font-medium">{template.name}</span>
                      </div>
                    </TableCell>
                    <TableCell><Badge variant="outline" className="capitalize">{template.type}</Badge></TableCell>
                    <TableCell className="hidden md:table-cell">{template.category || "General"}</TableCell>
                    <TableCell>
                      <Badge className={template.status === "active" ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}>{template.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon"><MoreVertical className="w-4 h-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => setPreviewTemplate(template)}><Eye className="w-4 h-4 mr-2" />Preview</DropdownMenuItem>
                          {canEdit && <DropdownMenuItem onClick={() => setEditingTemplate(template)}><Edit className="w-4 h-4 mr-2" />Edit</DropdownMenuItem>}
                          {canCreate && <DropdownMenuItem onClick={() => duplicateTemplate(template)}><Copy className="w-4 h-4 mr-2" />Duplicate</DropdownMenuItem>}
                          {canDelete && <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteTemplate(template.id)}><Trash2 className="w-4 h-4 mr-2" />Delete</DropdownMenuItem>}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </motion.tr>
                ))}
              </TableBody>
            </Table>

            {filteredTemplates.length === 0 && !loading && (
              <div className="text-center py-8 text-muted-foreground">
                No templates found. Create a new template to get started.
              </div>
            )}
          </CardContent>
        </Card>
        <Dialog open={!!previewTemplate} onOpenChange={open=>{if(!open)setPreviewTemplate(null);}}><DialogContent><DialogHeader><DialogTitle>{previewTemplate?.name}</DialogTitle></DialogHeader>{previewTemplate?.subject&&<p><strong>Subject:</strong> {previewTemplate.subject}</p>}<div className="whitespace-pre-wrap rounded border bg-muted/40 p-4">{previewTemplate?.body}</div><p className="text-xs text-muted-foreground">Placeholders remain visible until a real recipient is selected during sending.</p></DialogContent></Dialog>
        <Dialog open={!!editingTemplate} onOpenChange={open=>{if(!open&&!isSubmitting)setEditingTemplate(null);}}><DialogContent className="max-w-2xl" onKeyDown={editSuggestion.onKeyDown}><DialogHeader><DialogTitle>Edit Message Template</DialogTitle></DialogHeader>{editingTemplate&&<div className="space-y-4"><fieldset disabled={isSubmitting} className="space-y-4"><div className="grid gap-4 sm:grid-cols-2"><div><Label>Name</Label><Input value={editingTemplate.name} onChange={event=>setEditingTemplate({...editingTemplate,name:event.target.value})}/></div><div><Label>Type</Label><Select value={editingTemplate.type} onValueChange={value=>setEditingTemplate({...editingTemplate,type:value as Template['type']})}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="sms">SMS</SelectItem><SelectItem value="email">Email</SelectItem></SelectContent></Select></div></div><div><Label>Category</Label><Select value={editingTemplate.category??'General'} onValueChange={value=>setEditingTemplate({...editingTemplate,category:value})}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{['General','Finance','Attendance','Academic','Events'].map(category=><SelectItem key={category} value={category}>{category}</SelectItem>)}</SelectContent></Select></div>{editingTemplate.type==='email'&&<div><Label>Subject</Label><Input data-suggestion-field="subject" value={editingTemplate.subject??''} onChange={event=>setEditingTemplate({...editingTemplate,subject:event.target.value})}/></div>}<div><Label>Message body</Label><Textarea data-suggestion-field="content" rows={7} value={editingTemplate.body} onChange={event=>setEditingTemplate({...editingTemplate,body:event.target.value})}/><p className="mt-2 text-xs text-muted-foreground">Press Ctrl+Space for a school-aware draft suggestion. {editSuggestion.message}</p><div className="mt-2 flex flex-wrap gap-2">{placeholders.map(placeholder=><Button key={placeholder.name} type="button" size="sm" variant="outline" onClick={()=>setEditingTemplate({...editingTemplate,body:`${editingTemplate.body}${editingTemplate.body?' ':''}${placeholder.token}`})}>{placeholder.token}</Button>)}</div></div><div><Label>Status</Label><Select value={editingTemplate.status} onValueChange={value=>setEditingTemplate({...editingTemplate,status:value as Template['status']})}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="inactive">Inactive</SelectItem></SelectContent></Select></div></fieldset><div className="flex justify-end gap-2"><Button variant="outline" disabled={isSubmitting} onClick={()=>setEditingTemplate(null)}>Cancel</Button><Button disabled={isSubmitting||editSuggestion.busy} onClick={()=>void handleUpdateTemplate()}>{isSubmitting?'Saving…':'Save changes'}</Button></div></div>}</DialogContent></Dialog>
          </>
        )}
      </div>
    </DashboardLayout>
  );
};

const Templates = () => {
  const {user,currentSchoolId,isLoading}=useAuth();
  const token=api.getToken();
  const scope=JSON.stringify([user?.id??null,currentSchoolId??user?.school_id??null,user?.role??'',token]);
  return user&&token&&!isLoading?<ScopedTemplates key={scope}/>:null;
};

export default Templates;
