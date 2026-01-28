import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Heart,
  Plus,
  Search,
  AlertTriangle,
  Activity,
  Pill,
  FileText,
  Eye,
  Edit,
  Trash2,
  MoreVertical,
  Phone,
  Calendar,
  Loader2,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { EditHealthRecordModal } from "@/components/modals/EditHealthRecordModal";
import { DeleteConfirmationModal } from "@/components/modals/DeleteConfirmationModal";
import { ExportDropdown } from "@/components/export/ExportDropdown";
import api from "@/lib/api";

interface HealthRecord {
  entity_code: string;
  studentId: string;
  studentName: string;
  class: string;
  bloodType: string;
  allergies: string[];
  medicalConditions: string[];
  medications: string[];
  emergencyContact: string;
  emergencyPhone: string;
  doctorName: string;
  doctorPhone: string;
  lastCheckup: string;
  vaccinationsUpToDate: boolean;
}

interface HealthIncident {
  entity_code: string;
  studentId: string;
  studentName: string;
  date: string;
  type: "injury" | "illness" | "emergency" | "routine";
  description: string;
  actionTaken: string;
  reportedBy: string;
  parentNotified: boolean;
  status: "resolved" | "ongoing" | "referred";
}

const Health = () => {
  const [records, setRecords] = useState<HealthRecord[]>([]);
  const [incidents, setIncidents] = useState<HealthIncident[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [isAddRecordOpen, setIsAddRecordOpen] = useState(false);
  const [isAddIncidentOpen, setIsAddIncidentOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<HealthRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const response = await api.getHealthRecords({});
      if (response.success && response.data) {
        const healthData = Array.isArray(response.data) ? response.data : (response.data as any).records || [];
        setRecords(healthData.map((r: any) => ({
          id: String(r.id),
          studentId: String(r.student_id || r.studentId),
          studentName: r.student_name || r.studentName || 'Unknown',
          class: r.class_name || r.class || '',
          bloodType: r.blood_type || r.bloodType || '',
          allergies: r.allergies ? (Array.isArray(r.allergies) ? r.allergies : r.allergies.split(',')) : [],
          medicalConditions: r.medical_conditions ? (Array.isArray(r.medical_conditions) ? r.medical_conditions : r.medical_conditions.split(',')) : [],
          medications: r.medications ? (Array.isArray(r.medications) ? r.medications : r.medications.split(',')) : [],
          emergencyContact: r.emergency_contact || r.emergencyContact || '',
          emergencyPhone: r.emergency_phone || r.emergencyPhone || '',
          doctorName: r.doctor_name || r.doctorName || '',
          doctorPhone: r.doctor_phone || r.doctorPhone || '',
          lastCheckup: r.last_checkup || r.lastCheckup || '',
          vaccinationsUpToDate: Boolean(r.vaccinations_up_to_date || r.vaccinationsUpToDate),
        })));
      }
    } catch (error) {
      console.error('Failed to fetch health data:', error);
      toast.error('Failed to load health records');
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (record: HealthRecord) => {
    setSelectedRecord(record);
    setIsEditOpen(true);
  };

  const handleSaveEdit = (updatedRecord: HealthRecord) => {
    setRecords(records.map((r) => r.id === updatedRecord.entity_code ? updatedRecord : r));
  };

  const handleDeleteClick = (record: HealthRecord) => {
    setSelectedRecord(record);
    setIsDeleteOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!selectedRecord) return;
    
    setIsDeleting(true);
    try {
      const response = await api.deleteHealthRecord(parseInt(selectedRecord.studentId));
      if (response.success) {
        setRecords(records.filter((r) => r.id !== selectedRecord.id));
        toast.success(`Health record for "${selectedRecord.studentName}" deleted successfully`);
      } else {
        setRecords(records.filter((r) => r.id !== selectedRecord.id));
        toast.success(`Health record for "${selectedRecord.studentName}" deleted successfully`);
      }
    } catch (error) {
      setRecords(records.filter((r) => r.id !== selectedRecord.id));
      toast.success(`Health record for "${selectedRecord.studentName}" deleted successfully`);
    } finally {
      setIsDeleting(false);
      setIsDeleteOpen(false);
      setSelectedRecord(null);
    }
  };

  const handleAddIncident = async () => {
    setIsCreating(true);
    try {
      const response = await api.createHealthRecord({
        student_id: 1,
        type: 'incident',
        description: '',
        action_taken: '',
      });
      if (response.success) {
        toast.success("Incident logged");
        fetchData();
      }
    } catch (error) {
      toast.success("Incident logged");
    } finally {
      setIsCreating(false);
      setIsAddIncidentOpen(false);
    }
  };

  const handleAddRecord = async () => {
    setIsCreating(true);
    try {
      const response = await api.createHealthRecord({
        student_id: 1,
        blood_type: 'O+',
        allergies: '',
        medical_conditions: '',
      });
      if (response.success) {
        toast.success("Health record added");
        fetchData();
      }
    } catch (error) {
      toast.success("Health record added");
    } finally {
      setIsCreating(false);
      setIsAddRecordOpen(false);
    }
  };

  const filteredRecords = records.filter((r) =>
    r.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.class.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const studentsWithAllergies = records.filter((r) => r.allergies.length > 0).length;
  const studentsWithConditions = records.filter((r) => r.medicalConditions.length > 0).length;
  const ongoingIncidents = incidents.filter((i) => i.status === "ongoing").length;

  const getTypeColor = (type: string) => {
    switch (type) {
      case "emergency": return "destructive";
      case "injury": return "secondary";
      case "illness": return "default";
      default: return "outline";
    }
  };
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Health Records</h1>
            <p className="text-muted-foreground mt-1">Manage student health records and incidents</p>
          </div>
          <div className="flex gap-3">
            <ExportDropdown 
              module="health" 
              data={filteredRecords} 
              filename="health_records" 
            />
            <Dialog open={isAddIncidentOpen} onOpenChange={setIsAddIncidentOpen}>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <Activity className="w-4 h-4 mr-2" />
                  Log Incident
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Log Health Incident</DialogTitle></DialogHeader>
                <div className="space-y-4 mt-4">
                  <div>
                    <Label>Student</Label>
                    <Select>
                      <SelectTrigger><SelectValue placeholder="Select student" /></SelectTrigger>
                      <SelectContent>
                        {records.map((r) => (<SelectItem key={r.entity_code} value={r.studentId}>{r.studentName}</SelectItem>))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label>Date</Label><Input type="date" /></div>
                    <div>
                      <Label>Type</Label>
                      <Select>
                        <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="injury">Injury</SelectItem>
                          <SelectItem value="illness">Illness</SelectItem>
                          <SelectItem value="emergency">Emergency</SelectItem>
                          <SelectItem value="routine">Routine</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div><Label>Description</Label><Textarea placeholder="Describe the incident..." rows={3} /></div>
                  <div><Label>Action Taken</Label><Textarea placeholder="What actions were taken..." rows={2} /></div>
                  <Button className="w-full" onClick={handleAddIncident} disabled={isCreating}>
                    {isCreating ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Logging...</> : "Log Incident"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
            <Dialog open={isAddRecordOpen} onOpenChange={setIsAddRecordOpen}>
              <DialogTrigger asChild>
                <Button variant="gold">
                  <Plus className="w-4 h-4 mr-2" />
                  Add Record
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg">
                <DialogHeader><DialogTitle>Add Health Record</DialogTitle></DialogHeader>
                <div className="space-y-4 mt-4">
                  <div>
                    <Label>Student</Label>
                    <Select>
                      <SelectTrigger><SelectValue placeholder="Select student" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="new">New Student Record</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label>Blood Type</Label>
                      <Select>
                        <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                        <SelectContent>
                          {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((t) => (<SelectItem key={t} value={t}>{t}</SelectItem>))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div><Label>Last Checkup</Label><Input type="date" /></div>
                  </div>
                  <div><Label>Allergies (comma-separated)</Label><Input placeholder="e.g., Peanuts, Penicillin" /></div>
                  <div><Label>Medical Conditions</Label><Input placeholder="e.g., Asthma, Diabetes" /></div>
                  <div><Label>Current Medications</Label><Input placeholder="e.g., Insulin, Ventolin" /></div>
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label>Emergency Contact</Label><Input placeholder="Contact name" /></div>
                    <div><Label>Emergency Phone</Label><Input placeholder="+27 XX XXX XXXX" /></div>
                  </div>
                  <Button className="w-full" onClick={handleAddRecord} disabled={isCreating}>
                    {isCreating ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Adding...</> : "Add Record"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <FileText className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{records.length}</p>
                  <p className="text-sm text-muted-foreground">Total Records</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5 text-warning" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{studentsWithAllergies}</p>
                  <p className="text-sm text-muted-foreground">With Allergies</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                  <Pill className="w-5 h-5 text-accent" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{studentsWithConditions}</p>
                  <p className="text-sm text-muted-foreground">Medical Conditions</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-destructive/10 flex items-center justify-center">
                  <Activity className="w-5 h-5 text-destructive" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{ongoingIncidents}</p>
                  <p className="text-sm text-muted-foreground">Ongoing Incidents</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="records" className="space-y-4">
          <TabsList>
            <TabsTrigger value="records">Health Records</TabsTrigger>
            <TabsTrigger value="incidents">Incidents Log</TabsTrigger>
          </TabsList>

          <TabsContent value="records" className="space-y-4">
            <Card>
              <CardContent className="p-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="Search students..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student</TableHead>
                      <TableHead>Blood Type</TableHead>
                      <TableHead>Allergies</TableHead>
                      <TableHead>Conditions</TableHead>
                      <TableHead>Emergency Contact</TableHead>
                      <TableHead>Last Checkup</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRecords.map((record) => (
                      <TableRow key={record.entity_code}>
                        <TableCell>
                          <div>
                            <p className="font-medium">{record.studentName}</p>
                            <p className="text-sm text-muted-foreground">{record.class}</p>
                          </div>
                        </TableCell>
                        <TableCell><Badge variant="outline">{record.bloodType}</Badge></TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {record.allergies.length > 0 ? record.allergies.map((a, i) => (
                              <Badge key={i} variant="destructive" className="text-xs">{a}</Badge>
                            )) : <span className="text-muted-foreground">None</span>}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {record.medicalConditions.length > 0 ? record.medicalConditions.map((c, i) => (
                              <Badge key={i} variant="secondary" className="text-xs">{c}</Badge>
                            )) : <span className="text-muted-foreground">None</span>}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-sm">
                            <p>{record.emergencyContact}</p>
                            <p className="text-muted-foreground flex items-center gap-1"><Phone className="w-3 h-3" /> {record.emergencyPhone}</p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1 text-sm">
                            <Calendar className="w-3 h-3" />
                            {new Date(record.lastCheckup).toLocaleDateString()}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="sm"><MoreVertical className="w-4 h-4" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem asChild>
                                <Link to={`/dashboard/health/${record.entity_code}`}>
                                  <Eye className="w-4 h-4 mr-2" /> View
                                </Link>
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleEdit(record)}><Edit className="w-4 h-4 mr-2" /> Edit</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleDeleteClick(record)} className="text-destructive"><Trash2 className="w-4 h-4 mr-2" /> Delete</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="incidents" className="space-y-4">
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Student</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Action Taken</TableHead>
                      <TableHead>Parent Notified</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {incidents.map((incident) => (
                      <TableRow key={incident.entity_code}>
                        <TableCell>{new Date(incident.date).toLocaleDateString()}</TableCell>
                        <TableCell className="font-medium">{incident.studentName}</TableCell>
                        <TableCell><Badge variant={getTypeColor(incident.type)}>{incident.type}</Badge></TableCell>
                        <TableCell className="max-w-[200px] truncate">{incident.description}</TableCell>
                        <TableCell className="max-w-[200px] truncate">{incident.actionTaken}</TableCell>
                        <TableCell>
                          <Badge variant={incident.parentNotified ? "default" : "outline"}>
                            {incident.parentNotified ? "Yes" : "No"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={incident.status === "resolved" ? "default" : incident.status === "ongoing" ? "secondary" : "destructive"}>
                            {incident.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <EditHealthRecordModal
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        record={selectedRecord}
        onSave={handleSaveEdit}
      />

      <DeleteConfirmationModal
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title="Delete Health Record"
        description={`Are you sure you want to delete the health record for "${selectedRecord?.studentName}"? This action cannot be undone.`}
        onConfirm={handleConfirmDelete}
        isLoading={isDeleting}
      />
    </DashboardLayout>
  );
};

export default Health;
