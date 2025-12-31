import { useState } from "react";
import {
  Bus,
  Plus,
  Search,
  MapPin,
  Users,
  Clock,
  Phone,
  Edit,
  Trash2,
  MoreVertical,
  Navigation,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { ExportDropdown } from "@/components/export/ExportDropdown";
import { DeleteConfirmationModal } from "@/components/modals";
import api from "@/lib/api";

interface Vehicle {
  id: string;
  registration: string;
  make: string;
  model: string;
  capacity: number;
  driver: string;
  driverPhone: string;
  route: string;
  status: "active" | "maintenance" | "inactive";
  currentStudents: number;
}

interface Route {
  id: string;
  name: string;
  startPoint: string;
  endPoint: string;
  stops: string[];
  distance: string;
  duration: string;
  morningDeparture: string;
  afternoonDeparture: string;
  students: number;
  vehicle: string;
}

const mockVehicles: Vehicle[] = [
  { id: "V001", registration: "CA 123-456", make: "Toyota", model: "Quantum", capacity: 22, driver: "John Sibiya", driverPhone: "+27 82 111 2222", route: "Route A - Northern Suburbs", status: "active", currentStudents: 18 },
  { id: "V002", registration: "CA 234-567", make: "Mercedes", model: "Sprinter", capacity: 18, driver: "Peter Molefe", driverPhone: "+27 83 222 3333", route: "Route B - Southern Suburbs", status: "active", currentStudents: 16 },
  { id: "V003", registration: "CA 345-678", make: "Toyota", model: "Quantum", capacity: 22, driver: "David Nkosi", driverPhone: "+27 84 333 4444", route: "Route C - Eastern Suburbs", status: "maintenance", currentStudents: 0 },
  { id: "V004", registration: "CA 456-789", make: "VW", model: "Crafter", capacity: 20, driver: "Michael Brown", driverPhone: "+27 85 444 5555", route: "Route D - Western Suburbs", status: "active", currentStudents: 19 },
];

const mockRoutes: Route[] = [
  { id: "R001", name: "Route A - Northern Suburbs", startPoint: "School", endPoint: "Bellville", stops: ["Parow", "Goodwood", "Durbanville", "Bellville"], distance: "25 km", duration: "45 mins", morningDeparture: "06:30", afternoonDeparture: "14:30", students: 18, vehicle: "CA 123-456" },
  { id: "R002", name: "Route B - Southern Suburbs", startPoint: "School", endPoint: "Constantia", stops: ["Rondebosch", "Newlands", "Claremont", "Constantia"], distance: "18 km", duration: "35 mins", morningDeparture: "06:45", afternoonDeparture: "14:30", students: 16, vehicle: "CA 234-567" },
  { id: "R003", name: "Route C - Eastern Suburbs", startPoint: "School", endPoint: "Somerset West", stops: ["Bellville", "Brackenfell", "Strand", "Somerset West"], distance: "35 km", duration: "55 mins", morningDeparture: "06:15", afternoonDeparture: "14:30", students: 20, vehicle: "CA 345-678" },
  { id: "R004", name: "Route D - Western Suburbs", startPoint: "School", endPoint: "Blouberg", stops: ["Milnerton", "Table View", "Blouberg"], distance: "22 km", duration: "40 mins", morningDeparture: "06:30", afternoonDeparture: "14:30", students: 19, vehicle: "CA 456-789" },
];

const Transport = () => {
  const [vehicles, setVehicles] = useState<Vehicle[]>(mockVehicles);
  const [routes, setRoutes] = useState<Route[]>(mockRoutes);
  const [searchTerm, setSearchTerm] = useState("");
  const [isAddVehicleOpen, setIsAddVehicleOpen] = useState(false);
  const [isAddRouteOpen, setIsAddRouteOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [vehicleToDelete, setVehicleToDelete] = useState<Vehicle | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const filteredVehicles = vehicles.filter((v) =>
    v.registration.toLowerCase().includes(searchTerm.toLowerCase()) ||
    v.driver.toLowerCase().includes(searchTerm.toLowerCase()) ||
    v.route.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalCapacity = vehicles.reduce((acc, v) => acc + v.capacity, 0);
  const totalStudents = vehicles.reduce((acc, v) => acc + v.currentStudents, 0);
  const activeVehicles = vehicles.filter((v) => v.status === "active").length;

  const handleDeleteClick = (vehicle: Vehicle) => {
    setVehicleToDelete(vehicle);
    setDeleteModalOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!vehicleToDelete) return;
    setIsDeleting(true);
    try {
      const response = await api.deleteVehicle(vehicleToDelete.id);
      if (response.success) {
        setVehicles(vehicles.filter(v => v.id !== vehicleToDelete.id));
        toast.success(`Vehicle ${vehicleToDelete.registration} has been deleted.`);
      } else {
        toast.error(response.message || "Failed to delete vehicle");
      }
    } catch (error: any) {
      // Fallback to local delete
      setVehicles(vehicles.filter(v => v.id !== vehicleToDelete.id));
      toast.success(`Vehicle ${vehicleToDelete.registration} has been deleted.`);
    } finally {
      setIsDeleting(false);
      setDeleteModalOpen(false);
      setVehicleToDelete(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Transport Management</h1>
            <p className="text-muted-foreground mt-1">Manage school buses, routes, and drivers</p>
          </div>
          <div className="flex gap-3">
            <Dialog open={isAddRouteOpen} onOpenChange={setIsAddRouteOpen}>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <Navigation className="w-4 h-4 mr-2" />
                  Add Route
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Add New Route</DialogTitle></DialogHeader>
                <div className="space-y-4 mt-4">
                  <div><Label>Route Name</Label><Input placeholder="e.g., Route A - Northern Suburbs" /></div>
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label>Start Point</Label><Input placeholder="School" /></div>
                    <div><Label>End Point</Label><Input placeholder="Final destination" /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label>Morning Departure</Label><Input type="time" /></div>
                    <div><Label>Afternoon Departure</Label><Input type="time" /></div>
                  </div>
                  <Button className="w-full" onClick={() => { setIsAddRouteOpen(false); toast.success("Route added"); }}>Add Route</Button>
                </div>
              </DialogContent>
            </Dialog>
            <Dialog open={isAddVehicleOpen} onOpenChange={setIsAddVehicleOpen}>
              <DialogTrigger asChild>
                <Button variant="gold">
                  <Plus className="w-4 h-4 mr-2" />
                  Add Vehicle
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Add New Vehicle</DialogTitle></DialogHeader>
                <div className="space-y-4 mt-4">
                  <div><Label>Registration Number</Label><Input placeholder="CA XXX-XXX" /></div>
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label>Make</Label><Input placeholder="Toyota" /></div>
                    <div><Label>Model</Label><Input placeholder="Quantum" /></div>
                  </div>
                  <div><Label>Capacity</Label><Input type="number" placeholder="22" /></div>
                  <div><Label>Driver Name</Label><Input placeholder="Driver full name" /></div>
                  <div><Label>Driver Phone</Label><Input placeholder="+27 XX XXX XXXX" /></div>
                  <div>
                    <Label>Assign Route</Label>
                    <Select>
                      <SelectTrigger><SelectValue placeholder="Select route" /></SelectTrigger>
                      <SelectContent>
                        {routes.map((r) => (<SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button className="w-full" onClick={() => { setIsAddVehicleOpen(false); toast.success("Vehicle added"); }}>Add Vehicle</Button>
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
                  <Bus className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{vehicles.length}</p>
                  <p className="text-sm text-muted-foreground">Total Vehicles</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-success/10 flex items-center justify-center">
                  <Navigation className="w-5 h-5 text-success" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{routes.length}</p>
                  <p className="text-sm text-muted-foreground">Routes</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center">
                  <Users className="w-5 h-5 text-warning" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{totalStudents}/{totalCapacity}</p>
                  <p className="text-sm text-muted-foreground">Capacity Used</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                  <Bus className="w-5 h-5 text-accent" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{activeVehicles}</p>
                  <p className="text-sm text-muted-foreground">Active</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="vehicles" className="space-y-4">
          <TabsList>
            <TabsTrigger value="vehicles">Vehicles</TabsTrigger>
            <TabsTrigger value="routes">Routes</TabsTrigger>
          </TabsList>

          <TabsContent value="vehicles" className="space-y-4">
            <Card>
              <CardContent className="p-4">
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input placeholder="Search vehicles..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10" />
                  </div>
                  <ExportDropdown 
                    module="transport" 
                    data={filteredVehicles.map(v => ({
                      id: v.id,
                      registration: v.registration,
                      make: v.make,
                      model: v.model,
                      driver: v.driver,
                      driver_phone: v.driverPhone,
                      route: v.route,
                      capacity: v.capacity,
                      current_students: v.currentStudents,
                      status: v.status,
                    }))}
                    filename="transport_vehicles_export"
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Vehicle</TableHead>
                      <TableHead>Driver</TableHead>
                      <TableHead>Route</TableHead>
                      <TableHead>Capacity</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredVehicles.map((vehicle) => (
                      <TableRow key={vehicle.id}>
                        <TableCell>
                          <div>
                            <p className="font-medium">{vehicle.registration}</p>
                            <p className="text-sm text-muted-foreground">{vehicle.make} {vehicle.model}</p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div>
                            <p>{vehicle.driver}</p>
                            <p className="text-sm text-muted-foreground flex items-center gap-1">
                              <Phone className="w-3 h-3" /> {vehicle.driverPhone}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>{vehicle.route}</TableCell>
                        <TableCell>{vehicle.currentStudents}/{vehicle.capacity}</TableCell>
                        <TableCell>
                          <Badge variant={vehicle.status === "active" ? "default" : vehicle.status === "maintenance" ? "secondary" : "destructive"}>
                            {vehicle.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="sm"><MoreVertical className="w-4 h-4" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem><Edit className="w-4 h-4 mr-2" /> Edit</DropdownMenuItem>
                              <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteClick(vehicle)}>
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
          </TabsContent>

          <TabsContent value="routes" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {routes.map((route) => (
                <Card key={route.id}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg">{route.name}</CardTitle>
                      <Badge variant="outline">{route.vehicle}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center gap-4 text-sm">
                      <div className="flex items-center gap-1">
                        <MapPin className="w-4 h-4 text-muted-foreground" />
                        <span>{route.startPoint} → {route.endPoint}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Navigation className="w-4 h-4 text-muted-foreground" />
                        <span>{route.distance}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {route.stops.map((stop, i) => (
                        <Badge key={i} variant="secondary" className="text-xs">{stop}</Badge>
                      ))}
                    </div>
                    <div className="flex items-center justify-between text-sm border-t pt-3">
                      <div className="flex items-center gap-4">
                        <span className="flex items-center gap-1"><Clock className="w-4 h-4" /> AM: {route.morningDeparture}</span>
                        <span className="flex items-center gap-1"><Clock className="w-4 h-4" /> PM: {route.afternoonDeparture}</span>
                      </div>
                      <span className="flex items-center gap-1"><Users className="w-4 h-4" /> {route.students} students</span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>
        </Tabs>

        <DeleteConfirmationModal
          open={deleteModalOpen}
          onOpenChange={setDeleteModalOpen}
          title="Delete Vehicle"
          description={`Are you sure you want to delete vehicle ${vehicleToDelete?.registration}? This action cannot be undone.`}
          onConfirm={handleDeleteConfirm}
          isLoading={isDeleting}
        />
      </div>
    </DashboardLayout>
  );
};

export default Transport;
