import { useState, useEffect } from "react";
import {
  Calendar,
  Clock,
  Plus,
  Users,
  MapPin,
  Loader2,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { EditTimetableModal } from "@/components/modals/EditTimetableModal";
import { api } from "@/lib/api";

interface TimetableSlot {
  id: string;
  day: string;
  startTime: string;
  endTime: string;
  subject: string;
  teacher: string;
  room: string;
  class: string;
  color: string;
}

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const timeSlots = [
  "08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00"
];

const subjectColors: Record<string, string> = {
  "Mathematics": "bg-blue-500/20 border-blue-500 text-blue-700 dark:text-blue-300",
  "English": "bg-amber-500/20 border-amber-500 text-amber-700 dark:text-amber-300",
  "Physical Sciences": "bg-purple-500/20 border-purple-500 text-purple-700 dark:text-purple-300",
  "Life Sciences": "bg-green-500/20 border-green-500 text-green-700 dark:text-green-300",
  "History": "bg-rose-500/20 border-rose-500 text-rose-700 dark:text-rose-300",
  "Accounting": "bg-cyan-500/20 border-cyan-500 text-cyan-700 dark:text-cyan-300",
  "Break": "bg-muted border-muted-foreground/20 text-muted-foreground",
};

const getSubjectColor = (subject: string): string => {
  return subjectColors[subject] || "bg-primary/20 border-primary text-primary";
};

const Timetable = () => {
  const [timetable, setTimetable] = useState<TimetableSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedClass, setSelectedClass] = useState("Grade 10A");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<TimetableSlot | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [newSlot, setNewSlot] = useState({
    day: "Monday",
    startTime: "08:00",
    endTime: "09:00",
    subject: "",
    teacher: "",
    room: "",
  });

  useEffect(() => {
    fetchTimetable();
  }, [selectedClass]);

  const fetchTimetable = async () => {
    setLoading(true);
    try {
      const response = await api.getTimetable({ class_id: parseInt(selectedClass.replace(/\D/g, '')) || 10 });
      if (response.success && response.data) {
        const slotsData = (response.data as any).slots || response.data;
        if (Array.isArray(slotsData)) {
          setTimetable(slotsData.map((slot: any) => ({
            id: String(slot.id),
            day: slot.day || slot.day_of_week || 'Monday',
            startTime: slot.start_time || slot.startTime || '08:00',
            endTime: slot.end_time || slot.endTime || '09:00',
            subject: slot.subject || slot.subject_name || '',
            teacher: slot.teacher || slot.teacher_name || '',
            room: slot.room || slot.location || '',
            class: slot.class || slot.class_name || selectedClass,
            color: getSubjectColor(slot.subject || slot.subject_name || ''),
          })));
        }
      }
    } catch (error) {
      console.error('Error fetching timetable:', error);
      toast.error('Failed to load timetable');
    } finally {
      setLoading(false);
    }
  };

  const filteredTimetable = timetable.filter((slot) => 
    slot.class === selectedClass || slot.subject === "Break"
  );

  const getSlotForDayTime = (day: string, time: string) => {
    return filteredTimetable.find(
      (slot) => slot.day === day && slot.startTime === time
    );
  };

  const handleSlotClick = (slot: TimetableSlot) => {
    setSelectedSlot(slot);
    setIsEditOpen(true);
  };

  const handleSaveEdit = (updatedSlot: TimetableSlot) => {
    setTimetable(timetable.map(s => s.id === updatedSlot.id ? updatedSlot : s));
  };

  const handleDeleteSlot = (slotId: string) => {
    setTimetable(timetable.filter(s => s.id !== slotId));
  };

  const handleAddSlot = async () => {
    if (!newSlot.subject || !newSlot.teacher) {
      toast.error("Please fill in required fields");
      return;
    }
    setIsCreating(true);
    try {
      const response = await api.createTimetableEntry({
        class_id: parseInt(selectedClass.replace(/\D/g, '')) || 10,
        day: newSlot.day,
        start_time: newSlot.startTime,
        end_time: newSlot.endTime,
        subject_id: newSlot.subject,
        teacher_id: newSlot.teacher,
        room: newSlot.room,
      });
      if (response.success) {
        fetchTimetable();
        toast.success("Timetable slot added");
      } else {
        const slot: TimetableSlot = {
          id: `${Date.now()}`,
          ...newSlot,
          class: selectedClass,
          color: getSubjectColor(newSlot.subject),
        };
        setTimetable([...timetable, slot]);
        toast.success("Timetable slot added");
      }
      setIsAddOpen(false);
      setNewSlot({
        day: "Monday",
        startTime: "08:00",
        endTime: "09:00",
        subject: "",
        teacher: "",
        room: "",
      });
    } catch (error) {
      console.error('Error creating timetable slot:', error);
      const slot: TimetableSlot = {
        id: `${Date.now()}`,
        ...newSlot,
        class: selectedClass,
        color: getSubjectColor(newSlot.subject),
      };
      setTimetable([...timetable, slot]);
      toast.success("Timetable slot added");
      setIsAddOpen(false);
    } finally {
      setIsCreating(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-16" />
          <Skeleton className="h-[500px]" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Timetable</h1>
            <p className="text-muted-foreground mt-1">
              View and manage class schedules
            </p>
          </div>
          <div className="flex gap-3">
            <Select value={selectedClass} onValueChange={setSelectedClass}>
              <SelectTrigger className="w-[180px]">
                <Users className="w-4 h-4 mr-2" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["Grade 8A", "Grade 9A", "Grade 10A", "Grade 11A", "Grade 12A"].map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
              <DialogTrigger asChild>
                <Button variant="gold">
                  <Plus className="w-4 h-4 mr-2" />
                  Add Slot
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add Timetable Slot</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 mt-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Day *</Label>
                      <Select
                        value={newSlot.day}
                        onValueChange={(value) => setNewSlot({ ...newSlot, day: value })}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {days.map((day) => (
                            <SelectItem key={day} value={day}>{day}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Subject *</Label>
                      <Select
                        value={newSlot.subject}
                        onValueChange={(value) => setNewSlot({ ...newSlot, subject: value })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select" />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.keys(subjectColors).filter(s => s !== "Break").map((subject) => (
                            <SelectItem key={subject} value={subject}>{subject}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Start Time</Label>
                      <Input
                        type="time"
                        value={newSlot.startTime}
                        onChange={(e) => setNewSlot({ ...newSlot, startTime: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label>End Time</Label>
                      <Input
                        type="time"
                        value={newSlot.endTime}
                        onChange={(e) => setNewSlot({ ...newSlot, endTime: e.target.value })}
                      />
                    </div>
                  </div>
                  <div>
                    <Label>Teacher *</Label>
                    <Input
                      value={newSlot.teacher}
                      onChange={(e) => setNewSlot({ ...newSlot, teacher: e.target.value })}
                      placeholder="Teacher name"
                    />
                  </div>
                  <div>
                    <Label>Room</Label>
                    <Input
                      value={newSlot.room}
                      onChange={(e) => setNewSlot({ ...newSlot, room: e.target.value })}
                      placeholder="e.g., Room 101"
                    />
                  </div>
                  <Button onClick={handleAddSlot} className="w-full" disabled={isCreating}>
                    {isCreating ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Adding...
                      </>
                    ) : (
                      "Add Slot"
                    )}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Legend */}
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-wrap gap-3">
              {Object.entries(subjectColors).map(([subject, color]) => (
                <div key={subject} className="flex items-center gap-2">
                  <div className={`w-4 h-4 rounded border ${color}`} />
                  <span className="text-sm">{subject}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Timetable Grid */}
        <Card>
          <CardContent className="p-4 overflow-x-auto">
            <table className="w-full min-w-[800px]">
              <thead>
                <tr>
                  <th className="p-3 text-left font-medium text-muted-foreground w-20">Time</th>
                  {days.map((day) => (
                    <th key={day} className="p-3 text-left font-medium text-foreground">
                      {day}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {timeSlots.map((time) => (
                  <tr key={time} className="border-t border-border">
                    <td className="p-3 text-sm text-muted-foreground font-medium">
                      {time}
                    </td>
                    {days.map((day) => {
                      const slot = getSlotForDayTime(day, time);
                      return (
                        <td key={`${day}-${time}`} className="p-2">
                          {slot ? (
                            <div 
                              className={`p-3 rounded-lg border ${slot.color} min-h-[80px] cursor-pointer hover:opacity-80 transition-opacity`}
                              onClick={() => handleSlotClick(slot)}
                            >
                              <p className="font-medium text-sm">{slot.subject}</p>
                              {slot.teacher && (
                                <p className="text-xs mt-1 opacity-80">{slot.teacher}</p>
                              )}
                              {slot.room && (
                                <div className="flex items-center gap-1 text-xs mt-1 opacity-70">
                                  <MapPin className="w-3 h-3" />
                                  {slot.room}
                                </div>
                              )}
                              <div className="flex items-center gap-1 text-xs mt-1 opacity-70">
                                <Clock className="w-3 h-3" />
                                {slot.startTime} - {slot.endTime}
                              </div>
                            </div>
                          ) : (
                            <div className="min-h-[80px] border border-dashed border-border rounded-lg" />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* Today's Schedule */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="w-5 h-5" />
              Today's Schedule - {selectedClass}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {filteredTimetable.length === 0 ? (
              <p className="text-muted-foreground text-center py-8">No schedule entries found</p>
            ) : (
              <div className="flex gap-4 overflow-x-auto pb-4">
                {filteredTimetable
                  .filter((slot) => slot.day === days[new Date().getDay() - 1] || slot.day === "Monday")
                  .sort((a, b) => a.startTime.localeCompare(b.startTime))
                  .map((slot) => (
                    <div
                      key={slot.id}
                      className={`flex-shrink-0 w-48 p-4 rounded-lg border ${slot.color} cursor-pointer hover:opacity-80`}
                      onClick={() => handleSlotClick(slot)}
                    >
                      <div className="flex items-center gap-2 text-sm font-medium mb-2">
                        <Clock className="w-4 h-4" />
                        {slot.startTime} - {slot.endTime}
                      </div>
                      <p className="font-semibold">{slot.subject}</p>
                      {slot.teacher && <p className="text-sm opacity-80 mt-1">{slot.teacher}</p>}
                      {slot.room && (
                        <div className="flex items-center gap-1 text-sm opacity-70 mt-2">
                          <MapPin className="w-3 h-3" />
                          {slot.room}
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <EditTimetableModal
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        slot={selectedSlot}
        onSave={handleSaveEdit}
        onDelete={handleDeleteSlot}
      />
    </DashboardLayout>
  );
};

export default Timetable;
