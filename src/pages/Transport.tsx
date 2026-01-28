import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Bus,
  Plus,
  Search,
  MapPin,
  Users,
  Clock,
  Phone,
  Eye,
  Edit,
  Trash2,
  MoreVertical,
  Navigation,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { ExportDropdown } from "@/components/export/ExportDropdown";
import { DeleteConfirmationModal } from "@/components/modals";
import api from "@/lib/api";

interface Vehicle {
  entity_code: string;
  registration: string;
  make: string;
  model: string;
  capacity: number;
  driver: string;
  driver_phone: string;
  route: string;
  status: "active" | "maintenance" | "inactive";
  current_students: number;
}

interface Route {
  entity_code: string;
  name: string;
  start_point: string;
  end_point: string;
  stops: string[];
  distance: string;
  duration: string;
  morning_departure: string;
  afternoon_departure: string;
  students: number;
  vehicle: string;
}

interface TransportStats {
  total_vehicles: number;
  total_routes: number;
  total_students: number;
  total_capacity: number;
  active_vehicles: number;
}

const Transport = () => {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [stats, setStats] = useState<TransportStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [isAddVehicleOpen, setIsAddVehicleOpen] = useState(false);
  const [isAddRouteOpen, setIsAddRouteOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [vehicleToDelete, setVehicleToDelete] = useState<Vehicle | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [newVehicle, setNewVehicle] = useState({
    registration: "",
    make: "",
    model: "",
    capacity: 22,
    driver: "",
    driver_phone: "",
    route_id: ""
  });

  const [newRoute, setNewRoute] = useState({
    name: "",
    start_point: "",
    end_point: "",
    morning_departure: "",
    afternoon_departure: "",
    stops: ""
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const schoolId = localStorage.getItem("school_id") || "1";
      const [vehiclesRes, routesRes, statsRes] = await Promise.all([
        api.getVehicles({ school_id: schoolId }),
        api.getRoutes({ school_id: schoolId }),
        api.getTransportStats(schoolId)
      ]);

      if (vehiclesRes.success) {
        setVehicles((vehiclesRes.data as Vehicle[]) || []);
      }
      if (routesRes.success) {
        setRoutes((routesRes.data as Route[]) || []);
      }
      if (statsRes.success) {
        setStats(statsRes.data as TransportStats);
      }
    } catch (error) {
      console.error("Failed to fetch transport data:", error);
      toast.error("Failed to load transport data");
    } finally {
      setLoading(false);
    }
  };

  const filteredVehicles = vehicles.filter((v) =>
    v.registration.toLowerCase().includes(searchTerm.toLowerCase()) ||
    v.driver.toLowerCase().includes(searchTerm.toLowerCase()) ||
    v.route.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalCapacity = stats?.total_capacity || vehicles.reduce((acc, v) => acc + v.capacity, 0);
  const totalStudents = stats?.total_students || vehicles.reduce((acc, v) => acc + v.current_students, 0);
  const activeVehicles = stats?.active_vehicles || vehicles.filter((v) => v.status === "active").length;

  const handleAddVehicle = async () => {
    setIsSaving(true);
    try {
      const schoolId = localStorage.getItem("school_id") || "1";
      const response = await api.addVehicle({
        ...newVehicle,
        school_id: schoolId,
        status: "active",
        current_students: 0
      });

      if (response.success) {
        toast.success("Vehicle added successfully");
        setIsAddVehicleOpen(false);
        setNewVehicle({ registration: "", make: "", model: "", capacity: 22, driver: "", driver_phone: "", route_id: "" });
        fetchData();
      } else {
        toast.error(response.message || "Failed to add vehicle");
      }
    } catch (error) {
      console.error("Failed to add vehicle:", error);
      toast.error("Failed to add vehicle");
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddRoute = async () => {
    setIsSaving(true);
    try {
      if (!newRoute.name || !newRoute.start_point || !newRoute.end_point || !newRoute.morning_departure || !newRoute.afternoon_departure) {
        toast.error("Please fill in all required fields");
        setIsSaving(false);
        return;
      }

      const schoolId = localStorage.getItem("school_id") || "1";
      const response = await api.addRoute({
        ...newRoute,
        school_id: schoolId,
        stops: newRoute.stops ? newRoute.stops.split(",").map(s => s.trim()).filter(s => s) : [],
        status: "active"
      });

      if (response.success) {
        toast.success("Route added successfully");
        setIsAddRouteOpen(false);
        setNewRoute({ name: "", start_point: "", end_point: "", morning_departure: "", afternoon_departure: "", stops: "" });
        fetchData();
      } else {
        toast.error(response.message || "Failed to add route");
      }
    } catch (error) {
      console.error("Failed to add route:", error);
      toast.error("Failed to add route");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteClick = (vehicle: Vehicle) => {
    setVehicleToDelete(vehicle);
    setDeleteModalOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!vehicleToDelete) return;
    setIsDeleting(true);
    try {
      const response = await api.deleteVehicle(vehicleToDelete.entity_code);
      if (response.success) {
        setVehicles(vehicles.filter(v => v.entity_code !== vehicleToDelete.entity_code));
        toast.success(`Vehicle ${vehicleToDelete.registration} has been deleted.`);
      } else {
        toast.error(response.message || "Failed to delete vehicle");
      }
    } catch (error) {
      console.error("Failed to delete vehicle:", error);
      toast.error("Failed to delete vehicle");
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
                  <div>
                    <Label>Route Name</Label>
                    <Input 
                      value={newRoute.name}
                      onChange={(e) => setNewRoute({...newRoute, name: e.target.value})}
                      placeholder="e.g., Route A - Northern Suburbs" 
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Start Point</Label>
                      <Input 
                        value={newRoute.start_point}
                        onChange={(e) => setNewRoute({...newRoute, start_point: e.target.value})}
                        placeholder="School" 
                      />
                    </div>
                    <div>
                      <Label>End Point</Label>
                      <Input 
                        value={newRoute.end_point}
                        onChange={(e) => setNewRoute({...newRoute, end_point: e.target.value})}
                        placeholder="Final destination" 
                      />
                    </div>
                  </div>
                  <div>
                    <Label>Stops (comma-separated)</Label>
                    <Input 
                      value={newRoute.stops}
                      onChange={(e) => setNewRoute({...newRoute, stops: e.target.value})}
                      placeholder="Stop 1, Stop 2, Stop 3" 
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Morning Departure</Label>
                      <Input 
                        type="time"
                        value={newRoute.morning_departure}
                        onChange={(e) => setNewRoute({...newRoute, morning_departure: e.target.value})}
                      />
                    </div>
                    <div>
                      <Label>Afternoon Departure</Label>
                      <Input 
                        type="time"
                        value={newRoute.afternoon_departure}
                        onChange={(e) => setNewRoute({...newRoute, afternoon_departure: e.target.value})}
                      />
                    </div>
                  </div>
                  <Button className="w-full" onClick={handleAddRoute} disabled={isSaving}>
                    {isSaving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    Add Route
                  </Button>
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
                  <div>
                    <Label>Registration Number</Label>
                    <Input 
                      value={newVehicle.registration} 
                      onChange={(e) => setNewVehicle({...newVehicle, registration: e.target.value})}
                      placeholder="CA XXX-XXX" 
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Make</Label>
                      <Input 
                        value={newVehicle.make}
                        onChange={(e) => setNewVehicle({...newVehicle, make: e.target.value})}
                        placeholder="Toyota" 
                      />
                    </div>
                    <div>
                      <Label>Model</Label>
                      <Input 
                        value={newVehicle.model}
                        onChange={(e) => setNewVehicle({...newVehicle, model: e.target.value})}
                        placeholder="Quantum" 
                      />
                    </div>
                  </div>
                  <div>
                    <Label>Capacity</Label>
                    <Input 
                      type="number" 
                      value={newVehicle.capacity}
                      onChange={(e) => setNewVehicle({...newVehicle, capacity: parseInt(e.target.value)})}
                      placeholder="22" 
                    />
                  </div>
                  <div>
                    <Label>Driver Name</Label>
                    <Input 
                      value={newVehicle.driver}
                      onChange={(e) => setNewVehicle({...newVehicle, driver: e.target.value})}
                      placeholder="Driver full name" 
                    />
                  </div>
                  <div>
                    <Label>Driver Phone</Label>
                    <Input 
                      value={newVehicle.driver_phone}
                      onChange={(e) => setNewVehicle({...newVehicle, driver_phone: e.target.value})}
                      placeholder="+27 XX XXX XXXX" 
                    />
                  </div>
                  <div>
                    <Label>Assign Route</Label>
                    <Select value={newVehicle.route_id} onValueChange={(v) => setNewVehicle({...newVehicle, route_id: v})}>
                      <SelectTrigger><SelectValue placeholder="Select route" /></SelectTrigger>
                      <SelectContent>
                        {routes.map((r) => (<SelectItem key={r.entity_code} value={r.entity_code}>{r.name}</SelectItem>))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button className="w-full" onClick={handleAddVehicle} disabled={isSaving}>
                    {isSaving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    Add Vehicle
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
                  <Bus className="w-5 h-5 text-primary" />
                </div>
                <div>
                  {loading ? <Skeleton className="h-8 w-12" /> : <p className="text-2xl font-bold">{vehicles.length}</p>}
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
                  {loading ? <Skeleton className="h-8 w-12" /> : <p className="text-2xl font-bold">{routes.length}</p>}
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
                  {loading ? <Skeleton className="h-8 w-20" /> : <p className="text-2xl font-bold">{totalStudents}/{totalCapacity}</p>}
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
                  {loading ? <Skeleton className="h-8 w-12" /> : <p className="text-2xl font-bold">{activeVehicles}</p>}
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
                      driver_phone: v.driver_phone,
                      route: v.route,
                      capacity: v.capacity,
                      current_students: v.current_students,
                      status: v.status,
                    }))}
                    filename="transport_vehicles_export"
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-0">
                {loading ? (
                  <div className="p-6 space-y-4">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="flex items-center gap-4">
                        <Skeleton className="h-12 w-32" />
                        <Skeleton className="h-12 w-32" />
                        <Skeleton className="h-12 w-48" />
                        <Skeleton className="h-12 w-24" />
                      </div>
                    ))}
                  </div>
                ) : filteredVehicles.length === 0 ? (
                  <div className="p-6 text-center text-muted-foreground">
                    <Bus className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>No vehicles found</p>
                  </div>
                ) : (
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
                        <TableRow key={vehicle.entity_code}>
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
                                <Phone className="w-3 h-3" /> {vehicle.driver_phone}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell>{vehicle.route}</TableCell>
                          <TableCell>{vehicle.current_students}/{vehicle.capacity}</TableCell>
                          <TableCell>
                            <Badge variant={vehicle.status === "active" ? "default" : vehicle.status === "maintenance" ? "secondary" : "destructive"}>
                              {vehicle.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild><Button variant="ghost" size="sm"><MoreVertical className="w-4 h-4" /></Button></DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem asChild>
                                  <Link to={`/dashboard/transport/${vehicle.entity_code}`}>
                                    <Eye className="w-4 h-4 mr-2" /> View
                                  </Link>
                                </DropdownMenuItem>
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
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="routes" className="space-y-4">
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <Card key={i}>
                    <CardHeader className="pb-3">
                      <Skeleton className="h-6 w-48" />
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <Skeleton className="h-4 w-full" />
                      <div className="flex gap-2">
                        <Skeleton className="h-6 w-16" />
                        <Skeleton className="h-6 w-16" />
                        <Skeleton className="h-6 w-16" />
                      </div>
                      <Skeleton className="h-4 w-32" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : routes.length === 0 ? (
              <Card>
                <CardContent className="p-6 text-center text-muted-foreground">
                  <Navigation className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>No routes found</p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {routes.map((route) => (
                  <Card key={route.entity_code}>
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
                          <span>{route.start_point} → {route.end_point}</span>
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
                          <span className="flex items-center gap-1"><Clock className="w-4 h-4" /> AM: {route.morning_departure}</span>
                          <span className="flex items-center gap-1"><Clock className="w-4 h-4" /> PM: {route.afternoon_departure}</span>
                        </div>
                        <Badge variant="outline" className="flex items-center gap-1">
                          <Users className="w-3 h-3" /> {route.students}
                        </Badge>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      <DeleteConfirmationModal
        open={deleteModalOpen}
        onOpenChange={setDeleteModalOpen}
        onConfirm={handleDeleteConfirm}
        title="Delete Vehicle"
        description={`Are you sure you want to delete vehicle ${vehicleToDelete?.registration}? This action cannot be undone.`}
        isLoading={isDeleting}
      />
    </DashboardLayout>
  );
};

export default Transport;