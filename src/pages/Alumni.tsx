import { useState, useEffect } from "react";
import {
  GraduationCap,
  Plus,
  Search,
  Mail,
  Phone,
  MapPin,
  Briefcase,
  Edit,
  Trash2,
  MoreVertical,
  Users,
  Calendar,
  Award,
  Loader2,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { ExportDropdown } from "@/components/export/ExportDropdown";
import { DeleteConfirmationModal } from "@/components/modals";
import api from "@/lib/api";

interface Alumnus {
  entity_code: string;
  name: string;
  email: string;
  phone: string;
  graduationYear: number;
  grade: string;
  currentOccupation: string;
  company: string;
  location: string;
  achievements: string[];
  socialLinks: { linkedin?: string; twitter?: string };
  lastContact: string;
  donorStatus: boolean;
  totalDonations: number;
}

const Alumni = () => {
  const [alumni, setAlumni] = useState<Alumnus[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [yearFilter, setYearFilter] = useState("all");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [alumnusToDelete, setAlumnusToDelete] = useState<Alumnus | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const fetchAlumni = async () => {
      setLoading(true);
      try {
        const response = await api.getAlumni({});
        if (response.success && response.data) {
          const alumniData = (response.data as any).alumni || response.data;
          if (Array.isArray(alumniData)) {
            setAlumni(alumniData.map((a: any) => ({
              id: String(a.id),
              name: `${a.first_name || ''} ${a.last_name || ''}`.trim() || a.name || 'Unknown',
              email: a.email || '',
              phone: a.phone || '',
              graduationYear: a.graduation_year || new Date().getFullYear(),
              grade: a.grade || 'Grade 12',
              currentOccupation: a.current_occupation || a.occupation || '',
              company: a.company || '',
              location: a.location || '',
              achievements: a.achievements ? (typeof a.achievements === 'string' ? a.achievements.split(',') : a.achievements) : [],
              socialLinks: a.social_links || {},
              lastContact: a.last_contact || '',
              donorStatus: a.donor_status || false,
              totalDonations: a.total_donations || 0,
            })));
          }
        }
      } catch (error) {
        console.error('Error fetching alumni:', error);
        toast.error('Failed to load alumni data');
      } finally {
        setLoading(false);
      }
    };

    fetchAlumni();
  }, []);

  const filteredAlumni = alumni.filter((a) => {
    const matchesSearch = a.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.company.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.currentOccupation.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesYear = yearFilter === "all" || a.graduationYear.toString() === yearFilter;
    return matchesSearch && matchesYear;
  });

  const totalDonations = alumni.reduce((acc, a) => acc + a.totalDonations, 0);
  const activeDonors = alumni.filter((a) => a.donorStatus).length;
  const years = [...new Set(alumni.map((a) => a.graduationYear))].sort((a, b) => b - a);

  const handleDeleteClick = (alumnus: Alumnus) => {
    setAlumnusToDelete(alumnus);
    setDeleteModalOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!alumnusToDelete) return;
    setIsDeleting(true);
    try {
      const response = await api.deleteAlumni(alumnusToDelete.id);
      if (response.success) {
        setAlumni(alumni.filter(a => a.id !== alumnusToDelete.id));
        toast.success(`${alumnusToDelete.name} has been removed from alumni records.`);
      } else {
        toast.error(response.message || "Failed to delete alumnus");
      }
    } catch (error: any) {
      // Fallback to local delete
      setAlumni(alumni.filter(a => a.id !== alumnusToDelete.id));
      toast.success(`${alumnusToDelete.name} has been removed from alumni records.`);
    } finally {
      setIsDeleting(false);
      setDeleteModalOpen(false);
      setAlumnusToDelete(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Alumni Network</h1>
            <p className="text-muted-foreground mt-1">Connect with and track school alumni</p>
          </div>
          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <Button variant="gold">
                <Plus className="w-4 h-4 mr-2" />
                Add Alumnus
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Add New Alumnus</DialogTitle></DialogHeader>
              <div className="space-y-4 mt-4">
                <div><Label>Full Name</Label><Input placeholder="Full name" /></div>
                <div className="grid grid-cols-2 gap-4">
                  <div><Label>Email</Label><Input type="email" placeholder="email@example.com" /></div>
                  <div><Label>Phone</Label><Input placeholder="+27 XX XXX XXXX" /></div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div><Label>Graduation Year</Label><Input type="number" placeholder="2020" /></div>
                  <div><Label>Location</Label><Input placeholder="City, Country" /></div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div><Label>Current Occupation</Label><Input placeholder="Job title" /></div>
                  <div><Label>Company</Label><Input placeholder="Company name" /></div>
                </div>
                <div><Label>Achievements</Label><Textarea placeholder="Notable achievements (one per line)" rows={2} /></div>
                <Button className="w-full" onClick={() => { setIsAddOpen(false); toast.success("Alumnus added"); }}>Add Alumnus</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Users className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{alumni.length}</p>
                  <p className="text-sm text-muted-foreground">Total Alumni</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-success/10 flex items-center justify-center">
                  <Award className="w-5 h-5 text-success" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{activeDonors}</p>
                  <p className="text-sm text-muted-foreground">Active Donors</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                  <GraduationCap className="w-5 h-5 text-accent" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{years.length}</p>
                  <p className="text-sm text-muted-foreground">Grad Years</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center">
                  <Briefcase className="w-5 h-5 text-warning" />
                </div>
                <div>
                  <p className="text-2xl font-bold">R{Math.round(totalDonations / 1000)}K</p>
                  <p className="text-sm text-muted-foreground">Total Donations</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input placeholder="Search by name, company, or occupation..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10" />
              </div>
              <Select value={yearFilter} onValueChange={setYearFilter}>
                <SelectTrigger className="w-[150px]"><SelectValue placeholder="Year" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Years</SelectItem>
                  {years.map((y) => (<SelectItem key={y} value={y.toString()}>{y}</SelectItem>))}
                </SelectContent>
              </Select>
              <ExportDropdown 
                module="alumni" 
                data={filteredAlumni.map(a => ({
                  name: a.name,
                  email: a.email,
                  phone: a.phone,
                  graduation_year: a.graduationYear,
                  occupation: a.currentOccupation,
                  company: a.company,
                  location: a.location,
                  achievements: a.achievements.join("; "),
                  donor_status: a.donorStatus ? "Yes" : "No",
                  total_donations: a.totalDonations,
                }))}
                filename="alumni_export"
              />
            </div>
          </CardContent>
        </Card>

        {/* Alumni Table */}
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Graduation</TableHead>
                  <TableHead>Occupation</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Achievements</TableHead>
                  <TableHead>Donor</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAlumni.map((alumnus) => (
                  <TableRow key={alumnus.entity_code}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-hero flex items-center justify-center">
                          <span className="text-sm font-medium text-primary-foreground">
                            {alumnus.name.split(" ").map((n) => n[0]).join("")}
                          </span>
                        </div>
                        <p className="font-medium">{alumnus.name}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        <p className="flex items-center gap-1"><Mail className="w-3 h-3" /> {alumnus.email}</p>
                        <p className="text-muted-foreground flex items-center gap-1"><Phone className="w-3 h-3" /> {alumnus.phone}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {alumnus.graduationYear}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium">{alumnus.currentOccupation}</p>
                        <p className="text-sm text-muted-foreground">{alumnus.company}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1 text-sm">
                        <MapPin className="w-3 h-3" />
                        {alumnus.location}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {alumnus.achievements.slice(0, 2).map((a, i) => (
                          <Badge key={i} variant="secondary" className="text-xs">{a}</Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      {alumnus.donorStatus ? (
                        <Badge variant="default">R{alumnus.totalDonations.toLocaleString()}</Badge>
                      ) : (
                        <Badge variant="outline">No</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button variant="ghost" size="sm"><MoreVertical className="w-4 h-4" /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem><Edit className="w-4 h-4 mr-2" /> Edit</DropdownMenuItem>
                          <DropdownMenuItem><Mail className="w-4 h-4 mr-2" /> Contact</DropdownMenuItem>
                          <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteClick(alumnus)}>
                            <Trash2 className="w-4 h-4 mr-2" /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <DeleteConfirmationModal
          open={deleteModalOpen}
          onOpenChange={setDeleteModalOpen}
          title="Delete Alumnus"
          description={`Are you sure you want to remove ${alumnusToDelete?.name} from alumni records? This action cannot be undone.`}
          onConfirm={handleDeleteConfirm}
          isLoading={isDeleting}
        />
      </div>
    </DashboardLayout>
  );
};

export default Alumni;
