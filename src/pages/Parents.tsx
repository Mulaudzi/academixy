import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Users,
  Plus,
  Search,
  Filter,
  MoreVertical,
  Edit,
  Trash2,
  Eye,
  Phone,
  Mail,
  Link2,
  UserPlus,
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
import { toast } from "sonner";

interface Parent {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  occupation: string;
  address: string;
  linkedStudents: { id: string; name: string; grade: string; relation: string }[];
  emergencyContact: boolean;
  status: "active" | "inactive";
}

const mockParents: Parent[] = [
  {
    id: "P001",
    firstName: "Mary",
    lastName: "Johnson",
    email: "mary.johnson@email.com",
    phone: "+27 82 123 4567",
    occupation: "Doctor",
    address: "123 Main Street, Cape Town",
    linkedStudents: [
      { id: "S001", name: "Sarah Johnson", grade: "Grade 10", relation: "Mother" },
      { id: "S002", name: "James Johnson", grade: "Grade 8", relation: "Mother" },
    ],
    emergencyContact: true,
    status: "active",
  },
  {
    id: "P002",
    firstName: "Robert",
    lastName: "Johnson",
    email: "robert.johnson@email.com",
    phone: "+27 82 234 5678",
    occupation: "Engineer",
    address: "123 Main Street, Cape Town",
    linkedStudents: [
      { id: "S001", name: "Sarah Johnson", grade: "Grade 10", relation: "Father" },
      { id: "S002", name: "James Johnson", grade: "Grade 8", relation: "Father" },
    ],
    emergencyContact: false,
    status: "active",
  },
  {
    id: "P003",
    firstName: "Lisa",
    lastName: "Van Der Merwe",
    email: "lisa.vdm@email.com",
    phone: "+27 83 345 6789",
    occupation: "Lawyer",
    address: "456 Oak Avenue, Johannesburg",
    linkedStudents: [
      { id: "S003", name: "Peter Van Der Merwe", grade: "Grade 11", relation: "Mother" },
    ],
    emergencyContact: true,
    status: "active",
  },
  {
    id: "P004",
    firstName: "David",
    lastName: "Nkosi",
    email: "david.nkosi@email.com",
    phone: "+27 84 456 7890",
    occupation: "Business Owner",
    address: "789 Pine Road, Durban",
    linkedStudents: [
      { id: "S004", name: "Thabo Nkosi", grade: "Grade 9", relation: "Father" },
    ],
    emergencyContact: true,
    status: "active",
  },
];

const mockStudents = [
  { id: "S001", name: "Sarah Johnson", grade: "Grade 10" },
  { id: "S002", name: "James Johnson", grade: "Grade 8" },
  { id: "S003", name: "Peter Van Der Merwe", grade: "Grade 11" },
  { id: "S004", name: "Thabo Nkosi", grade: "Grade 9" },
  { id: "S005", name: "Emma Williams", grade: "Grade 10" },
];

const Parents = () => {
  const [parents, setParents] = useState<Parent[]>(mockParents);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isLinkOpen, setIsLinkOpen] = useState(false);
  const [selectedParent, setSelectedParent] = useState<Parent | null>(null);
  const [newParent, setNewParent] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    occupation: "",
    address: "",
  });

  const filteredParents = parents.filter((parent) => {
    const matchesSearch =
      `${parent.firstName} ${parent.lastName}`.toLowerCase().includes(searchTerm.toLowerCase()) ||
      parent.email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === "all" || parent.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleAddParent = () => {
    const parent: Parent = {
      id: `P${String(parents.length + 1).padStart(3, "0")}`,
      ...newParent,
      linkedStudents: [],
      emergencyContact: false,
      status: "active",
    };
    setParents([...parents, parent]);
    setIsAddOpen(false);
    setNewParent({ firstName: "", lastName: "", email: "", phone: "", occupation: "", address: "" });
    toast.success("Parent added successfully");
  };

  const handleLinkStudent = (studentId: string, relation: string) => {
    if (!selectedParent) return;
    const student = mockStudents.find((s) => s.id === studentId);
    if (!student) return;

    setParents(parents.map((p) => {
      if (p.id === selectedParent.id) {
        return {
          ...p,
          linkedStudents: [...p.linkedStudents, { ...student, relation }],
        };
      }
      return p;
    }));
    setIsLinkOpen(false);
    toast.success(`Linked ${student.name} as ${relation}`);
  };

  const handleDelete = (id: string) => {
    setParents(parents.filter((p) => p.id !== id));
    toast.success("Parent removed successfully");
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Parents & Guardians</h1>
            <p className="text-muted-foreground mt-1">
              Manage parent profiles and student linkages
            </p>
          </div>
          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <Button variant="gold">
                <Plus className="w-4 h-4 mr-2" />
                Add Parent
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Add New Parent/Guardian</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 mt-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>First Name</Label>
                    <Input
                      value={newParent.firstName}
                      onChange={(e) => setNewParent({ ...newParent, firstName: e.target.value })}
                      placeholder="First name"
                    />
                  </div>
                  <div>
                    <Label>Last Name</Label>
                    <Input
                      value={newParent.lastName}
                      onChange={(e) => setNewParent({ ...newParent, lastName: e.target.value })}
                      placeholder="Last name"
                    />
                  </div>
                </div>
                <div>
                  <Label>Email</Label>
                  <Input
                    type="email"
                    value={newParent.email}
                    onChange={(e) => setNewParent({ ...newParent, email: e.target.value })}
                    placeholder="email@example.com"
                  />
                </div>
                <div>
                  <Label>Phone</Label>
                  <Input
                    value={newParent.phone}
                    onChange={(e) => setNewParent({ ...newParent, phone: e.target.value })}
                    placeholder="+27 XX XXX XXXX"
                  />
                </div>
                <div>
                  <Label>Occupation</Label>
                  <Input
                    value={newParent.occupation}
                    onChange={(e) => setNewParent({ ...newParent, occupation: e.target.value })}
                    placeholder="Occupation"
                  />
                </div>
                <div>
                  <Label>Address</Label>
                  <Input
                    value={newParent.address}
                    onChange={(e) => setNewParent({ ...newParent, address: e.target.value })}
                    placeholder="Full address"
                  />
                </div>
                <Button onClick={handleAddParent} className="w-full">
                  Add Parent
                </Button>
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
                  <p className="text-2xl font-bold">{parents.length}</p>
                  <p className="text-sm text-muted-foreground">Total Parents</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-success/10 flex items-center justify-center">
                  <Link2 className="w-5 h-5 text-success" />
                </div>
                <div>
                  <p className="text-2xl font-bold">
                    {parents.reduce((acc, p) => acc + p.linkedStudents.length, 0)}
                  </p>
                  <p className="text-sm text-muted-foreground">Total Links</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center">
                  <Phone className="w-5 h-5 text-warning" />
                </div>
                <div>
                  <p className="text-2xl font-bold">
                    {parents.filter((p) => p.emergencyContact).length}
                  </p>
                  <p className="text-sm text-muted-foreground">Emergency Contacts</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                  <Mail className="w-5 h-5 text-accent" />
                </div>
                <div>
                  <p className="text-2xl font-bold">
                    {parents.filter((p) => p.status === "active").length}
                  </p>
                  <p className="text-sm text-muted-foreground">Active Parents</p>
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
                <Input
                  placeholder="Search by name or email..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[180px]">
                  <Filter className="w-4 h-4 mr-2" />
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Parents Table */}
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Parent</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Occupation</TableHead>
                  <TableHead>Linked Students</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredParents.map((parent) => (
                  <TableRow key={parent.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-hero flex items-center justify-center">
                          <span className="text-sm font-medium text-primary-foreground">
                            {parent.firstName[0]}{parent.lastName[0]}
                          </span>
                        </div>
                        <div>
                          <p className="font-medium">{parent.firstName} {parent.lastName}</p>
                          <p className="text-sm text-muted-foreground">{parent.id}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        <p className="flex items-center gap-1">
                          <Mail className="w-3 h-3" /> {parent.email}
                        </p>
                        <p className="flex items-center gap-1 text-muted-foreground">
                          <Phone className="w-3 h-3" /> {parent.phone}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell>{parent.occupation}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {parent.linkedStudents.map((student) => (
                          <Badge key={student.id} variant="outline" className="text-xs">
                            {student.name} ({student.relation})
                          </Badge>
                        ))}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2"
                          onClick={() => {
                            setSelectedParent(parent);
                            setIsLinkOpen(true);
                          }}
                        >
                          <UserPlus className="w-3 h-3" />
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={parent.status === "active" ? "default" : "secondary"}>
                        {parent.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm">
                            <MoreVertical className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem asChild>
                            <Link to={`/dashboard/parents/${parent.id}`}>
                              <Eye className="w-4 h-4 mr-2" /> View Profile
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem>
                            <Edit className="w-4 h-4 mr-2" /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleDelete(parent.id)}
                            className="text-destructive"
                          >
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

        {/* Link Student Dialog */}
        <Dialog open={isLinkOpen} onOpenChange={setIsLinkOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Link Student to {selectedParent?.firstName} {selectedParent?.lastName}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 mt-4">
              {mockStudents
                .filter((s) => !selectedParent?.linkedStudents.find((ls) => ls.id === s.id))
                .map((student) => (
                  <div key={student.id} className="flex items-center justify-between p-3 border rounded-lg">
                    <div>
                      <p className="font-medium">{student.name}</p>
                      <p className="text-sm text-muted-foreground">{student.grade}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => handleLinkStudent(student.id, "Mother")}>
                        Mother
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => handleLinkStudent(student.id, "Father")}>
                        Father
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => handleLinkStudent(student.id, "Guardian")}>
                        Guardian
                      </Button>
                    </div>
                  </div>
                ))}
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
};

export default Parents;
