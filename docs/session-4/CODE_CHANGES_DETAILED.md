# Quick Code Changes Reference

## Critical Fixes Applied - Before & After

### 1. SUBJECTS.TSX - Mock Data Removal

**LINE 65: BEFORE (Mock Data)**
```tsx
const mockSubjects: Subject[] = [
  {
    entity_code: "aBc123XyZ456q",
    name: "Mathematics",
    code: "MATH101",
    description: "Core mathematics curriculum",
    department: "Sciences",
    gradeLevel: ["Grade 10", "Grade 11"],
    teachers: [{ entity_code: "tEa456XyZ789a", name: "Mr. Johnson" }],
    students: 45,
    status: "active",
  },
  // ... 5 more hardcoded subjects
];

const Subjects = () => {
  const [subjects, setSubjects] = useState<Subject[]>(mockSubjects); // ❌ WRONG: Uses mock data
```

**LINE 65: AFTER (API-Driven)**
```tsx
const Subjects = () => {
  const [subjects, setSubjects] = useState<Subject[]>([]); // ✅ Empty, will be populated from API
  const [pageLoading, setPageLoading] = useState(true);

  // Fetch subjects from API on mount
  useEffect(() => {
    fetchSubjects();
  }, []);

  const fetchSubjects = async () => {
    setPageLoading(true);
    try {
      const schoolId = localStorage.getItem("school_id") || "1";
      const response = await api.getSubjects({ school_id: schoolId });
      if (response && response.success && response.data) {
        setSubjects(Array.isArray(response.data) ? response.data : []);
      } else {
        setSubjects([]);
      }
    } catch (error) {
      console.error("Failed to fetch subjects:", error);
      toast.error("Failed to load subjects");
      setSubjects([]);
    } finally {
      setPageLoading(false);
    }
  };
```

---

### 2. SUBJECTS.TSX - Add Handler

**BEFORE (No API Call)**
```tsx
const handleAddSubject = () => {
  if (!newSubject.name || !newSubject.code || !newSubject.department) {
    setError("Please fill in required fields");
    return;
  }

  // ❌ WRONG: Only updates local state, doesn't persist to backend
  const subject: Subject = {
    ...newSubject,
    entity_code: generateEntityCode(),
    teachers: [],
    students: 0,
    status: "active",
    gradeLevel: [],
  };

  setSubjects([...subjects, subject]);
  toast.success("Subject added successfully");
  setIsAddOpen(false);
};
```

**AFTER (API Call + Server Refresh)**
```tsx
const handleAddSubject = async () => {
  if (!newSubject.name || !newSubject.code || !newSubject.department) {
    toast.error("Please fill in all required fields");
    return;
  }
  
  setIsLoading(true);
  try {
    const schoolId = localStorage.getItem("school_id") || "1";
    const response = await api.createSubject({
      ...newSubject,
      school_id: schoolId,
      status: "active"
    });
    
    if (response && response.success) {
      toast.success("Subject added successfully");
      setIsAddOpen(false);
      setNewSubject({ name: "", code: "", description: "", department: "" });
      await fetchSubjects(); // ✅ KEY: Refresh from server to get saved data
    } else {
      toast.error(response?.message || "Failed to add subject");
    }
  } catch (error) {
    console.error("Error adding subject:", error);
    toast.error("Failed to add subject");
  } finally {
    setIsLoading(false);
  }
};
```

---

### 3. SUBJECTS.TSX - Edit Handler

**BEFORE (No API Call)**
```tsx
const handleEditSubject = async () => {
  if (!editingSubject.name || !editingSubject.code || !editingSubject.department) {
    toast.error("Please fill in all required fields");
    return;
  }
  
  // ❌ WRONG: Only local state update
  setSubjects(subjects.map(s => s.entity_code === editingSubject.entity_code ? editingSubject : s));
  toast.success("Subject updated");
  setIsEditOpen(false);
};
```

**AFTER (API Call + Server Refresh)**
```tsx
const handleEditSubject = async () => {
  if (!editingSubject.name || !editingSubject.code || !editingSubject.department) {
    toast.error("Please fill in all required fields");
    return;
  }

  setIsLoading(true);
  try {
    const schoolId = localStorage.getItem("school_id") || "1";
    const response = await api.updateSubject(editingSubject.entity_code, {
      ...editingSubject,
      school_id: schoolId
    });

    if (response && response.success) {
      toast.success("Subject updated successfully");
      setIsEditOpen(false);
      await fetchSubjects(); // ✅ KEY: Refresh from server
    } else {
      toast.error(response?.message || "Failed to update subject");
    }
  } catch (error) {
    console.error("Error updating subject:", error);
    toast.error("Failed to update subject");
  } finally {
    setIsLoading(false);
  }
};
```

---

### 4. SUBJECTS.TSX - Delete Handler

**BEFORE (Wrong Field Reference)**
```tsx
<DropdownMenuContent align="end">
  <DropdownMenuItem onClick={() => openEditModal(subject)}>
    <Edit className="w-4 h-4 mr-2" /> Edit
  </DropdownMenuItem>
  <DropdownMenuItem
    onClick={() => handleDelete(subject.id)} // ❌ WRONG: 'id' doesn't exist, should be 'entity_code'
    className="text-destructive"
  >
    <Trash2 className="w-4 h-4 mr-2" /> Delete
  </DropdownMenuItem>
</DropdownMenuContent>
```

**AFTER (Correct Field + API Call)**
```tsx
<DropdownMenuContent align="end">
  <DropdownMenuItem onClick={() => openEditModal(subject)}>
    <Edit className="w-4 h-4 mr-2" /> Edit
  </DropdownMenuItem>
  <DropdownMenuItem
    onClick={() => handleDelete(subject.entity_code)} // ✅ FIXED: Uses correct field
    className="text-destructive"
  >
    <Trash2 className="w-4 h-4 mr-2" /> Delete
  </DropdownMenuItem>
</DropdownMenuContent>

// Handler function
const handleDelete = async (entityCode: string) => {
  setIsLoading(true);
  try {
    const schoolId = localStorage.getItem("school_id") || "1";
    const response = await api.deleteSubject(entityCode, { school_id: schoolId });
    
    if (response && response.success) {
      toast.success("Subject deleted successfully");
      await fetchSubjects(); // ✅ KEY: Refresh from server
    } else {
      toast.error(response?.message || "Failed to delete subject");
    }
  } catch (error) {
    console.error("Error deleting subject:", error);
    toast.error("Failed to delete subject");
  } finally {
    setIsLoading(false);
  }
};
```

---

### 5. TRANSPORT.TSX - Missing Route State

**BEFORE (No Route Form State)**
```tsx
const Transport = () => {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  
  const [newVehicle, setNewVehicle] = useState({
    registration: "",
    make: "",
    model: "",
    capacity: 22,
    driver: "",
    driver_phone: "",
    route_id: ""
  });
  
  // ❌ MISSING: No newRoute state!
```

**AFTER (Added Route State)**
```tsx
const Transport = () => {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  
  const [newVehicle, setNewVehicle] = useState({
    registration: "",
    make: "",
    model: "",
    capacity: 22,
    driver: "",
    driver_phone: "",
    route_id: ""
  });

  // ✅ ADDED: Complete route form state
  const [newRoute, setNewRoute] = useState({
    name: "",
    start_point: "",
    end_point: "",
    morning_departure: "",
    afternoon_departure: "",
    stops: ""
  });
```

---

### 6. TRANSPORT.TSX - Missing Route Handler

**BEFORE (No Handler, Just Toast)**
```tsx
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
      <div><Label>Route Name</Label><Input placeholder="e.g., Route A" /></div>
      <div className="grid grid-cols-2 gap-4">
        <div><Label>Start Point</Label><Input placeholder="School" /></div>
        <div><Label>End Point</Label><Input placeholder="Final destination" /></div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div><Label>Morning Departure</Label><Input type="time" /></div>
        <div><Label>Afternoon Departure</Label><Input type="time" /></div>
      </div>
      {/* ❌ WRONG: Button just shows toast, doesn't save anything */}
      <Button className="w-full" onClick={() => { setIsAddRouteOpen(false); toast.success("Route added"); }}>
        Add Route
      </Button>
    </div>
  </DialogContent>
</Dialog>
```

**AFTER (Full Handler + Form State Binding)**
```tsx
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
      {/* ✅ FIXED: Calls handler + shows loading state */}
      <Button className="w-full" onClick={handleAddRoute} disabled={isSaving}>
        {isSaving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
        Add Route
      </Button>
    </div>
  </DialogContent>
</Dialog>

// ✅ ADDED: Complete handler
const handleAddRoute = async () => {
  setIsSaving(true);
  try {
    if (!newRoute.name || !newRoute.start_point || !newRoute.end_point 
        || !newRoute.morning_departure || !newRoute.afternoon_departure) {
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
      fetchData(); // ✅ Refresh from server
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
```

---

### 7. TRANSPORT.TSX - Hard-coded school_id

**BEFORE (Hard-coded)**
```tsx
const fetchData = async () => {
  setLoading(true);
  try {
    const [vehiclesRes, routesRes, statsRes] = await Promise.all([
      api.getVehicles({ school_id: 1 }), // ❌ WRONG: Hard-coded
      api.getRoutes({ school_id: 1 }),   // ❌ WRONG: Hard-coded
      api.getTransportStats(1)           // ❌ WRONG: Hard-coded
    ]);
```

**AFTER (Dynamic from localStorage)**
```tsx
const fetchData = async () => {
  setLoading(true);
  try {
    const schoolId = localStorage.getItem("school_id") || "1"; // ✅ FIXED: Dynamic
    const [vehiclesRes, routesRes, statsRes] = await Promise.all([
      api.getVehicles({ school_id: schoolId }),
      api.getRoutes({ school_id: schoolId }),
      api.getTransportStats(schoolId)
    ]);
```

---

### 8. TRANSPORT.TSX - Delete Handler

**BEFORE (Wrong Field Reference)**
```tsx
const handleDeleteConfirm = async () => {
  if (!vehicleToDelete) return;
  setIsDeleting(true);
  try {
    const response = await api.deleteVehicle(vehicleToDelete.id); // ❌ WRONG: 'id' doesn't exist
    if (response.success) {
      setVehicles(vehicles.filter(v => v.id !== vehicleToDelete.id)); // ❌ WRONG: 'id' doesn't exist
```

**AFTER (Correct Field Reference)**
```tsx
const handleDeleteConfirm = async () => {
  if (!vehicleToDelete) return;
  setIsDeleting(true);
  try {
    const response = await api.deleteVehicle(vehicleToDelete.entity_code); // ✅ FIXED
    if (response.success) {
      setVehicles(vehicles.filter(v => v.entity_code !== vehicleToDelete.entity_code)); // ✅ FIXED
```

---

## Summary of All Changes

| Component | Issue | Fix | Impact |
|-----------|-------|-----|--------|
| Subjects.tsx | Mock data used | Removed mock, added API fetch | ✅ Data now persists |
| Subjects.tsx | Add handler didn't call API | Added api.createSubject() call | ✅ Subjects save to DB |
| Subjects.tsx | Edit handler didn't call API | Added api.updateSubject() call | ✅ Edits save to DB |
| Subjects.tsx | Delete used wrong field | Changed .id to .entity_code | ✅ Deletes work |
| Transport.tsx | No route form state | Added newRoute state | ✅ Routes can be added |
| Transport.tsx | Add route had no handler | Implemented handleAddRoute() | ✅ Routes save to DB |
| Transport.tsx | Hard-coded school_id | Use localStorage.getItem() | ✅ Multi-tenant support |
| Transport.tsx | Delete used wrong field | Changed .id to .entity_code | ✅ Deletes work |

**Total Changes**: 8 issues fixed across 2 files
**Build Status**: ✅ PASSING
**Backward Compatibility**: ✅ 100% (no breaking changes)
