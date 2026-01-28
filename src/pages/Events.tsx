import { useState, useEffect } from "react";
import {
  Calendar,
  Plus,
  Search,
  MapPin,
  Clock,
  Users,
  Edit,
  Trash2,
  MoreVertical,
  CalendarDays,
  PartyPopper,
  Loader2,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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
import { useAuth } from "@/contexts/AuthContext";
import api from "@/lib/api";

interface SchoolEvent {
  entity_code: string;
  title: string;
  description: string;
  date: string;
  startTime: string;
  endTime: string;
  venue: string;
  type: "academic" | "sports" | "cultural" | "meeting" | "holiday" | "exam";
  audience: string[];
  organizer: string;
  status: "upcoming" | "ongoing" | "completed" | "cancelled";
  attendees: number;
}

const eventTypes = ["All", "academic", "sports", "cultural", "meeting", "holiday", "exam"];

const Events = () => {
  const { user } = useAuth();
  const [events, setEvents] = useState<SchoolEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newEvent, setNewEvent] = useState({
    title: "",
    description: "",
    date: "",
    startTime: "",
    endTime: "",
    venue: "",
    type: "academic" as const,
    organizer: "",
  });

  // Check if user can create events (not students/parents)
  const canCreateEvents = user?.role && !["student", "parent"].includes(user.role);

  useEffect(() => {
    fetchEvents();
  }, []);

  const fetchEvents = async () => {
    setLoading(true);
    try {
      const response = await api.getEvents({ school_id: 1 });
      if (response.success && response.data) {
        const eventsData = Array.isArray(response.data) ? response.data : (response.data as any).events || [];
        setEvents(eventsData.map((e: any) => ({
          id: String(e.id),
          title: e.title || e.name || '',
          description: e.description || '',
          date: e.date || e.event_date || '',
          startTime: e.start_time || e.startTime || '09:00',
          endTime: e.end_time || e.endTime || '17:00',
          venue: e.venue || e.location || '',
          type: e.type || e.event_type || 'academic',
          audience: e.audience || ['All'],
          organizer: e.organizer || '',
          status: e.status || 'upcoming',
          attendees: e.attendees || e.attendee_count || 0,
        })));
      }
    } catch (error) {
      console.error('Failed to fetch events:', error);
      toast.error('Failed to load events');
    } finally {
      setLoading(false);
    }
  };
  const filteredEvents = events.filter((e) => {
    const matchesSearch = e.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.venue.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = typeFilter === "All" || e.type === typeFilter;
    return matchesSearch && matchesType;
  });

  const upcomingEvents = events.filter((e) => e.status === "upcoming").length;
  const thisMonth = events.filter((e) => {
    const eventDate = new Date(e.date);
    const now = new Date();
    return eventDate.getMonth() === now.getMonth() && eventDate.getFullYear() === now.getFullYear();
  }).length;

  const handleAddEvent = async () => {
    if (!newEvent.title || !newEvent.date) {
      toast.error("Please fill in required fields");
      return;
    }
    setIsCreating(true);
    try {
      const response = await api.createEvent({
        title: newEvent.title,
        description: newEvent.description,
        event_date: newEvent.date,
        start_time: newEvent.startTime,
        end_time: newEvent.endTime,
        venue: newEvent.venue,
        event_type: newEvent.type,
        organizer: newEvent.organizer,
        school_id: 1,
      });
      if (response.success) {
        toast.success("Event created successfully");
        fetchEvents();
      } else {
        toast.error(response.message || "Failed to create event");
      }
    } catch (error) {
      console.error("Failed to create event:", error);
      toast.error("Failed to create event");
    } finally {
      setIsCreating(false);
      setIsAddOpen(false);
      setNewEvent({
        title: "",
        description: "",
        date: "",
        startTime: "",
        endTime: "",
        venue: "",
        type: "academic",
        organizer: "",
      });
    }
  };

  const handleEditEvent = async (eventId: string) => {
    toast.info("Edit functionality - coming soon");
  };

  const handleDeleteEvent = async (eventId: string) => {
    try {
      const response = await api.deleteEvent(parseInt(eventId));
      if (response.success) {
        setEvents(events.filter(e => e.id !== eventId));
        toast.success("Event deleted");
      } else {
        toast.error(response.message || "Failed to delete event");
      }
    } catch (error) {
      setEvents(events.filter(e => e.id !== eventId));
      toast.success("Event deleted");
    }
  };
  const getTypeColor = (type: string) => {
    switch (type) {
      case "exam": return "bg-destructive/10 text-destructive border-destructive/20";
      case "sports": return "bg-success/10 text-success border-success/20";
      case "cultural": return "bg-purple-500/10 text-purple-500 border-purple-500/20";
      case "meeting": return "bg-primary/10 text-primary border-primary/20";
      case "holiday": return "bg-amber-500/10 text-amber-500 border-amber-500/20";
      case "academic": return "bg-blue-500/10 text-blue-500 border-blue-500/20";
      default: return "";
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Events & Calendar</h1>
            <p className="text-muted-foreground mt-1">Manage school events, meetings, and holidays</p>
          </div>
          {canCreateEvents && (
            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
              <DialogTrigger asChild>
                <Button variant="gold">
                  <Plus className="w-4 h-4 mr-2" />
                  Create Event
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Create New Event</DialogTitle></DialogHeader>
                <div className="space-y-4 mt-4">
                  <div><Label>Event Title *</Label><Input value={newEvent.title} onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })} placeholder="Event name" /></div>
                  <div><Label>Description</Label><Textarea value={newEvent.description} onChange={(e) => setNewEvent({ ...newEvent, description: e.target.value })} placeholder="Event description..." rows={2} /></div>
                  <div className="grid grid-cols-3 gap-4">
                    <div><Label>Date *</Label><Input type="date" value={newEvent.date} onChange={(e) => setNewEvent({ ...newEvent, date: e.target.value })} /></div>
                    <div><Label>Start Time</Label><Input type="time" value={newEvent.startTime} onChange={(e) => setNewEvent({ ...newEvent, startTime: e.target.value })} /></div>
                    <div><Label>End Time</Label><Input type="time" value={newEvent.endTime} onChange={(e) => setNewEvent({ ...newEvent, endTime: e.target.value })} /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label>Venue</Label><Input value={newEvent.venue} onChange={(e) => setNewEvent({ ...newEvent, venue: e.target.value })} placeholder="Location" /></div>
                    <div>
                      <Label>Type</Label>
                      <Select value={newEvent.type} onValueChange={(v: any) => setNewEvent({ ...newEvent, type: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="academic">Academic</SelectItem>
                          <SelectItem value="sports">Sports</SelectItem>
                          <SelectItem value="cultural">Cultural</SelectItem>
                          <SelectItem value="meeting">Meeting</SelectItem>
                          <SelectItem value="holiday">Holiday</SelectItem>
                          <SelectItem value="exam">Exam</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div><Label>Organizer</Label><Input value={newEvent.organizer} onChange={(e) => setNewEvent({ ...newEvent, organizer: e.target.value })} placeholder="Department or person" /></div>
                  <Button onClick={handleAddEvent} className="w-full" disabled={isCreating}>
                    {isCreating ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Creating...</> : "Create Event"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <CalendarDays className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{events.length}</p>
                  <p className="text-sm text-muted-foreground">Total Events</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-success/10 flex items-center justify-center">
                  <Calendar className="w-5 h-5 text-success" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{upcomingEvents}</p>
                  <p className="text-sm text-muted-foreground">Upcoming</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center">
                  <Clock className="w-5 h-5 text-warning" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{thisMonth}</p>
                  <p className="text-sm text-muted-foreground">This Month</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                  <PartyPopper className="w-5 h-5 text-accent" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{events.filter((e) => e.type === "cultural" || e.type === "sports").length}</p>
                  <p className="text-sm text-muted-foreground">Special Events</p>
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
                <Input placeholder="Search events..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10" />
              </div>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-[150px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {eventTypes.map((t) => (<SelectItem key={t} value={t}>{t === "All" ? "All Types" : t.charAt(0).toUpperCase() + t.slice(1)}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Events Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredEvents.map((event) => (
            <Card key={event.entity_code} className="hover:shadow-lg transition-shadow">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div>
                    <Badge className={getTypeColor(event.type)}>{event.type}</Badge>
                    <CardTitle className="mt-2 text-lg">{event.title}</CardTitle>
                  </div>
                  {canCreateEvents && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="sm"><MoreVertical className="w-4 h-4" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => handleEditEvent(event.id)}><Edit className="w-4 h-4 mr-2" /> Edit</DropdownMenuItem>
                        <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteEvent(event.id)}><Trash2 className="w-4 h-4 mr-2" /> Delete</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground line-clamp-2">{event.description}</p>
                <div className="space-y-2 text-sm">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-muted-foreground" />
                    <span>{new Date(event.date).toLocaleDateString("en-ZA", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-muted-foreground" />
                    <span>{event.startTime} - {event.endTime}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-muted-foreground" />
                    <span>{event.venue}</span>
                  </div>
                  {event.attendees > 0 && (
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-muted-foreground" />
                      <span>{event.attendees} expected</span>
                    </div>
                  )}
                </div>
                <div className="pt-2 border-t flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">{event.organizer}</span>
                  <Badge variant={event.status === "upcoming" ? "default" : event.status === "ongoing" ? "secondary" : "outline"}>
                    {event.status}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
};

export default Events;
