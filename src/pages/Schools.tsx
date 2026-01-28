import { useState } from "react";
import { motion } from "framer-motion";
import {
  Building2,
  Plus,
  Search,
  Edit,
  Trash2,
  Eye,
  MoreVertical,
  Users,
  GraduationCap,
  CreditCard,
  CheckCircle,
  XCircle,
  MapPin,
  Phone,
  Mail,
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
  DialogDescription,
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
import { useToast } from "@/hooks/use-toast";

interface School {
  entity_code: string;
  name: string;
  code: string;
  address: string;
  city: string;
  province: string;
  phone: string;
  email: string;
  principal: string;
  subscription_tier: "essential" | "prestige" | "legacy";
  is_active: boolean;
  student_count: number;
  teacher_count: number;
  monthly_revenue: number;
  created_at: string;
}

const mockSchools: School[] = [
  {
    id: 1,
    name: "Stellenbosch Academy",
    code: "STB001",
    address: "123 Main Road",
    city: "Stellenbosch",
    province: "Western Cape",
    phone: "+27 21 555 0100",
    email: "admin@stellenbosch.edu.za",
    principal: "Dr. Sarah van der Merwe",
    subscription_tier: "legacy",
    is_active: true,
    student_count: 1247,
    teacher_count: 89,
    monthly_revenue: 125000,
    created_at: "2022-01-15",
  },
  {
    id: 2,
    name: "Johannesburg Preparatory",
    code: "JHB002",
    address: "45 Oxford Road",
    city: "Johannesburg",
    province: "Gauteng",
    phone: "+27 11 555 0200",
    email: "info@jhbprep.co.za",
    principal: "Mr. Michael Nkosi",
    subscription_tier: "prestige",
    is_active: true,
    student_count: 856,
    teacher_count: 62,
    monthly_revenue: 85000,
    created_at: "2022-06-20",
  },
  {
    id: 3,
    name: "Cape Town International",
    code: "CPT003",
    address: "78 Sea Point Drive",
    city: "Cape Town",
    province: "Western Cape",
    phone: "+27 21 555 0300",
    email: "hello@ctint.edu.za",
    principal: "Mrs. Elizabeth Botha",
    subscription_tier: "prestige",
    is_active: true,
    student_count: 642,
    teacher_count: 48,
    monthly_revenue: 75000,
    created_at: "2023-01-10",
  },
  {
    id: 4,
    name: "Durban High School",
    code: "DUR004",
    address: "12 Beach Road",
    city: "Durban",
    province: "KwaZulu-Natal",
    phone: "+27 31 555 0400",
    email: "admin@durbanhigh.co.za",
    principal: "Mr. James Pillay",
    subscription_tier: "essential",
    is_active: false,
    student_count: 0,
    teacher_count: 0,
    monthly_revenue: 0,
    created_at: "2023-08-05",
  },
];

const Schools = () => {
  const [schools, setSchools] = useState<School[]>(mockSchools);
  const [searchQuery, setSearchQuery] = useState("");
  const [tierFilter, setTierFilter] = useState<string>("all");
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [newSchool, setNewSchool] = useState({
    name: "",
    code: "",
    address: "",
    city: "",
    province: "",
    phone: "",
    email: "",
    principal: "",
    subscription_tier: "essential",
  });
  const { toast } = useToast();

  const filteredSchools = schools.filter((school) => {
    const matchesSearch =
      school.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      school.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      school.city.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesTier = tierFilter === "all" || school.subscription_tier === tierFilter;
    return matchesSearch && matchesTier;
  });

  const totalStudents = schools.reduce((sum, s) => sum + s.student_count, 0);
  const totalRevenue = schools.reduce((sum, s) => sum + s.monthly_revenue, 0);
  const activeSchools = schools.filter((s) => s.is_active).length;

  const handleAddSchool = () => {
    const school: School = {
      id: schools.length + 1,
      ...newSchool,
      subscription_tier: newSchool.subscription_tier as School["subscription_tier"],
      is_active: true,
      student_count: 0,
      teacher_count: 0,
      monthly_revenue: 0,
      created_at: new Date().toISOString().split("T")[0],
    };
    setSchools([...schools, school]);
    setIsAddDialogOpen(false);
    setNewSchool({
      name: "",
      code: "",
      address: "",
      city: "",
      province: "",
      phone: "",
      email: "",
      principal: "",
      subscription_tier: "essential",
    });
    toast({
      title: "School Created",
      description: `${school.name} has been added successfully.`,
    });
  };

  const getTierBadge = (tier: string) => {
    switch (tier) {
      case "legacy":
        return <Badge variant="gold">Legacy</Badge>;
      case "prestige":
        return <Badge variant="default">Prestige</Badge>;
      default:
        return <Badge variant="secondary">Essential</Badge>;
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Schools Management</h1>
            <p className="text-muted-foreground font-body mt-1">
              Manage all schools in the Academixy network
            </p>
          </div>
          <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="gold">
                <Plus className="w-4 h-4 mr-2" />
                Add School
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle className="font-display text-xl">Add New School</DialogTitle>
                <DialogDescription className="font-body">
                  Register a new school to the Academixy network.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>School Name</Label>
                    <Input
                      value={newSchool.name}
                      onChange={(e) => setNewSchool({ ...newSchool, name: e.target.value })}
                      placeholder="School name"
                    />
                  </div>
                  <div>
                    <Label>School Code</Label>
                    <Input
                      value={newSchool.code}
                      onChange={(e) => setNewSchool({ ...newSchool, code: e.target.value })}
                      placeholder="ABC001"
                    />
                  </div>
                </div>
                <div>
                  <Label>Address</Label>
                  <Input
                    value={newSchool.address}
                    onChange={(e) => setNewSchool({ ...newSchool, address: e.target.value })}
                    placeholder="Street address"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>City</Label>
                    <Input
                      value={newSchool.city}
                      onChange={(e) => setNewSchool({ ...newSchool, city: e.target.value })}
                      placeholder="City"
                    />
                  </div>
                  <div>
                    <Label>Province</Label>
                    <Select
                      value={newSchool.province}
                      onValueChange={(value) => setNewSchool({ ...newSchool, province: value })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select province" />
                      </SelectTrigger>
                      <SelectContent>
                        {["Western Cape", "Gauteng", "KwaZulu-Natal", "Eastern Cape", "Free State", "Mpumalanga", "Limpopo", "North West", "Northern Cape"].map((p) => (
                          <SelectItem key={p} value={p}>{p}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Phone</Label>
                    <Input
                      value={newSchool.phone}
                      onChange={(e) => setNewSchool({ ...newSchool, phone: e.target.value })}
                      placeholder="+27 21 555 0100"
                    />
                  </div>
                  <div>
                    <Label>Email</Label>
                    <Input
                      type="email"
                      value={newSchool.email}
                      onChange={(e) => setNewSchool({ ...newSchool, email: e.target.value })}
                      placeholder="admin@school.edu.za"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Principal</Label>
                    <Input
                      value={newSchool.principal}
                      onChange={(e) => setNewSchool({ ...newSchool, principal: e.target.value })}
                      placeholder="Dr. Name"
                    />
                  </div>
                  <div>
                    <Label>Subscription Tier</Label>
                    <Select
                      value={newSchool.subscription_tier}
                      onValueChange={(value) => setNewSchool({ ...newSchool, subscription_tier: value })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="essential">Essential</SelectItem>
                        <SelectItem value="prestige">Prestige</SelectItem>
                        <SelectItem value="legacy">Legacy</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={() => setIsAddDialogOpen(false)}>Cancel</Button>
                <Button variant="gold" onClick={handleAddSchool}>Add School</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                <Building2 className="w-6 h-6 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">{schools.length}</p>
                <p className="text-sm text-muted-foreground font-body">Total Schools</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-success/10 flex items-center justify-center">
                <CheckCircle className="w-6 h-6 text-success" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">{activeSchools}</p>
                <p className="text-sm text-muted-foreground font-body">Active Schools</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-accent/10 flex items-center justify-center">
                <Users className="w-6 h-6 text-accent" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">{totalStudents.toLocaleString()}</p>
                <p className="text-sm text-muted-foreground font-body">Total Students</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-warning/10 flex items-center justify-center">
                <CreditCard className="w-6 h-6 text-warning" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">R{(isFinite(totalRevenue) ? (totalRevenue / 1000).toFixed(0) : '0')}K</p>
                <p className="text-sm text-muted-foreground font-body">Monthly Revenue</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card className="border-border">
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search schools..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
              <Select value={tierFilter} onValueChange={setTierFilter}>
                <SelectTrigger className="w-full sm:w-48">
                  <SelectValue placeholder="Subscription" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Tiers</SelectItem>
                  <SelectItem value="essential">Essential</SelectItem>
                  <SelectItem value="prestige">Prestige</SelectItem>
                  <SelectItem value="legacy">Legacy</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Schools Table */}
        <Card className="border-border">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>School</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Principal</TableHead>
                  <TableHead>Students</TableHead>
                  <TableHead>Subscription</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSchools.map((school, index) => (
                  <motion.tr
                    key={school.entity_code}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className="group"
                  >
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-gradient-hero flex items-center justify-center text-primary-foreground font-bold">
                          {school.name.charAt(0)}
                        </div>
                        <div>
                          <p className="font-medium text-foreground">{school.name}</p>
                          <p className="text-xs text-muted-foreground">{school.code}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1 text-sm">
                        <MapPin className="w-3 h-3 text-muted-foreground" />
                        {school.city}, {school.province}
                      </div>
                    </TableCell>
                    <TableCell>{school.principal}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Users className="w-4 h-4 text-muted-foreground" />
                        {school.student_count.toLocaleString()}
                      </div>
                    </TableCell>
                    <TableCell>{getTierBadge(school.subscription_tier)}</TableCell>
                    <TableCell>
                      {school.is_active ? (
                        <Badge variant="success" className="gap-1">
                          <CheckCircle className="w-3 h-3" />
                          Active
                        </Badge>
                      ) : (
                        <Badge variant="destructive" className="gap-1">
                          <XCircle className="w-3 h-3" />
                          Inactive
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="iconSm">
                            <MoreVertical className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem>
                            <Eye className="w-4 h-4 mr-2" />
                            View Details
                          </DropdownMenuItem>
                          <DropdownMenuItem>
                            <Edit className="w-4 h-4 mr-2" />
                            Edit School
                          </DropdownMenuItem>
                          <DropdownMenuItem className="text-destructive">
                            <Trash2 className="w-4 h-4 mr-2" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </motion.tr>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default Schools;
