import { useState } from "react";
import {
  Calendar,
  Clock,
  Plus,
  ChevronLeft,
  ChevronRight,
  Edit,
  Trash2,
  Users,
  BookOpen,
  MapPin,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { toast } from "sonner";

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
  "Mathematics": "bg-blue-500/20 border-blue-500 text-blue-700",
  "English": "bg-amber-500/20 border-amber-500 text-amber-700",
  "Physical Sciences": "bg-purple-500/20 border-purple-500 text-purple-700",
  "Life Sciences": "bg-green-500/20 border-green-500 text-green-700",
  "History": "bg-rose-500/20 border-rose-500 text-rose-700",
  "Accounting": "bg-cyan-500/20 border-cyan-500 text-cyan-700",
  "Break": "bg-muted border-muted-foreground/20 text-muted-foreground",
};

const mockTimetable: TimetableSlot[] = [
  { id: "1", day: "Monday", startTime: "08:00", endTime: "09:00", subject: "Mathematics", teacher: "Dr. Thabo Mokoena", room: "Room 101", class: "Grade 10A", color: subjectColors["Mathematics"] },
  { id: "2", day: "Monday", startTime: "09:00", endTime: "10:00", subject: "English", teacher: "Mrs. Jennifer Walsh", room: "Room 102", class: "Grade 10A", color: subjectColors["English"] },
  { id: "3", day: "Monday", startTime: "10:00", endTime: "10:30", subject: "Break", teacher: "", room: "", class: "", color: subjectColors["Break"] },
  { id: "4", day: "Monday", startTime: "10:30", endTime: "11:30", subject: "Physical Sciences", teacher: "Mr. James Miller", room: "Lab 1", class: "Grade 10A", color: subjectColors["Physical Sciences"] },
  { id: "5", day: "Monday", startTime: "11:30", endTime: "12:30", subject: "History", teacher: "Mr. Peter Van Wyk", room: "Room 201", class: "Grade 10A", color: subjectColors["History"] },
  { id: "6", day: "Monday", startTime: "13:30", endTime: "14:30", subject: "Life Sciences", teacher: "Dr. Priya Naidoo", room: "Lab 2", class: "Grade 10A", color: subjectColors["Life Sciences"] },
  
  { id: "7", day: "Tuesday", startTime: "08:00", endTime: "09:00", subject: "English", teacher: "Mrs. Jennifer Walsh", room: "Room 102", class: "Grade 10A", color: subjectColors["English"] },
  { id: "8", day: "Tuesday", startTime: "09:00", endTime: "10:00", subject: "Mathematics", teacher: "Dr. Thabo Mokoena", room: "Room 101", class: "Grade 10A", color: subjectColors["Mathematics"] },
  { id: "9", day: "Tuesday", startTime: "10:30", endTime: "11:30", subject: "Accounting", teacher: "Mrs. Fatima Ahmed", room: "Room 105", class: "Grade 10A", color: subjectColors["Accounting"] },
  { id: "10", day: "Tuesday", startTime: "11:30", endTime: "12:30", subject: "Physical Sciences", teacher: "Mr. James Miller", room: "Lab 1", class: "Grade 10A", color: subjectColors["Physical Sciences"] },
  
  { id: "11", day: "Wednesday", startTime: "08:00", endTime: "09:00", subject: "Life Sciences", teacher: "Dr. Priya Naidoo", room: "Lab 2", class: "Grade 10A", color: subjectColors["Life Sciences"] },
  { id: "12", day: "Wednesday", startTime: "09:00", endTime: "10:00", subject: "History", teacher: "Mr. Peter Van Wyk", room: "Room 201", class: "Grade 10A", color: subjectColors["History"] },
  { id: "13", day: "Wednesday", startTime: "10:30", endTime: "11:30", subject: "Mathematics", teacher: "Dr. Thabo Mokoena", room: "Room 101", class: "Grade 10A", color: subjectColors["Mathematics"] },
  { id: "14", day: "Wednesday", startTime: "11:30", endTime: "12:30", subject: "English", teacher: "Mrs. Jennifer Walsh", room: "Room 102", class: "Grade 10A", color: subjectColors["English"] },
  
  { id: "15", day: "Thursday", startTime: "08:00", endTime: "09:00", subject: "Physical Sciences", teacher: "Mr. James Miller", room: "Lab 1", class: "Grade 10A", color: subjectColors["Physical Sciences"] },
  { id: "16", day: "Thursday", startTime: "09:00", endTime: "10:00", subject: "Accounting", teacher: "Mrs. Fatima Ahmed", room: "Room 105", class: "Grade 10A", color: subjectColors["Accounting"] },
  { id: "17", day: "Thursday", startTime: "10:30", endTime: "11:30", subject: "English", teacher: "Mrs. Jennifer Walsh", room: "Room 102", class: "Grade 10A", color: subjectColors["English"] },
  { id: "18", day: "Thursday", startTime: "11:30", endTime: "12:30", subject: "Life Sciences", teacher: "Dr. Priya Naidoo", room: "Lab 2", class: "Grade 10A", color: subjectColors["Life Sciences"] },
  
  { id: "19", day: "Friday", startTime: "08:00", endTime: "09:00", subject: "Mathematics", teacher: "Dr. Thabo Mokoena", room: "Room 101", class: "Grade 10A", color: subjectColors["Mathematics"] },
  { id: "20", day: "Friday", startTime: "09:00", endTime: "10:00", subject: "History", teacher: "Mr. Peter Van Wyk", room: "Room 201", class: "Grade 10A", color: subjectColors["History"] },
  { id: "21", day: "Friday", startTime: "10:30", endTime: "11:30", subject: "Physical Sciences", teacher: "Mr. James Miller", room: "Lab 1", class: "Grade 10A", color: subjectColors["Physical Sciences"] },
  { id: "22", day: "Friday", startTime: "11:30", endTime: "12:30", subject: "Accounting", teacher: "Mrs. Fatima Ahmed", room: "Room 105", class: "Grade 10A", color: subjectColors["Accounting"] },
];

const Timetable = () => {
  const [timetable, setTimetable] = useState<TimetableSlot[]>(mockTimetable);
  const [selectedClass, setSelectedClass] = useState("Grade 10A");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newSlot, setNewSlot] = useState({
    day: "Monday",
    startTime: "08:00",
    endTime: "09:00",
    subject: "",
    teacher: "",
    room: "",
  });

  const filteredTimetable = timetable.filter((slot) => slot.class === selectedClass || slot.subject === "Break");

  const getSlotForDayTime = (day: string, time: string) => {
    return filteredTimetable.find(
      (slot) => slot.day === day && slot.startTime === time
    );
  };

  const handleAddSlot = () => {
    const slot: TimetableSlot = {
      id: `${timetable.length + 1}`,
      ...newSlot,
      class: selectedClass,
      color: subjectColors[newSlot.subject] || "bg-gray-500/20 border-gray-500 text-gray-700",
    };
    setTimetable([...timetable, slot]);
    setIsAddOpen(false);
    toast.success("Timetable slot added");
  };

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
                      <Label>Day</Label>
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
                      <Label>Subject</Label>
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
                    <Label>Teacher</Label>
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
                  <Button onClick={handleAddSlot} className="w-full">
                    Add Slot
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
                            <div className={`p-3 rounded-lg border ${slot.color} min-h-[80px]`}>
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
            <div className="flex gap-4 overflow-x-auto pb-4">
              {filteredTimetable
                .filter((slot) => slot.day === days[new Date().getDay() - 1] || slot.day === "Monday")
                .sort((a, b) => a.startTime.localeCompare(b.startTime))
                .map((slot) => (
                  <div
                    key={slot.id}
                    className={`flex-shrink-0 w-48 p-4 rounded-lg border ${slot.color}`}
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
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default Timetable;
