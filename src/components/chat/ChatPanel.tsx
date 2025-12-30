import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Send,
  Smile,
  Paperclip,
  Search,
  MoreVertical,
  Users,
  MessageSquare,
  Bell,
  Hash,
  ChevronDown,
  Check,
  CheckCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

interface Message {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  content: string;
  timestamp: string;
  read: boolean;
  channelId: string;
}

interface Channel {
  id: string;
  name: string;
  type: "class" | "staff" | "parent-teacher" | "announcement" | "direct";
  icon: string;
  unread: number;
  lastMessage?: string;
  participants?: number;
}

const channels: Channel[] = [
  { id: "announcements", name: "Announcements", type: "announcement", icon: "📢", unread: 2, lastMessage: "Term dates confirmed", participants: 1247 },
  { id: "staff-room", name: "Staff Room", type: "staff", icon: "👔", unread: 0, lastMessage: "Meeting tomorrow", participants: 89 },
  { id: "grade10a", name: "Grade 10A", type: "class", icon: "📚", unread: 5, lastMessage: "Homework reminder", participants: 32 },
  { id: "grade11a", name: "Grade 11A", type: "class", icon: "📚", unread: 0, lastMessage: "Exam schedule", participants: 30 },
  { id: "parent-teacher", name: "Parent-Teacher", type: "parent-teacher", icon: "👨‍👩‍👧", unread: 1, lastMessage: "Parent meeting", participants: 45 },
];

const mockMessages: Message[] = [
  { id: "1", senderId: "admin1", senderName: "Principal Smith", senderRole: "Admin", content: "Good morning everyone! Just a reminder that the staff meeting is at 2 PM today.", timestamp: "09:00", read: true, channelId: "staff-room" },
  { id: "2", senderId: "teacher1", senderName: "Dr. van der Berg", senderRole: "Teacher", content: "I'll be presenting the new curriculum changes.", timestamp: "09:15", read: true, channelId: "staff-room" },
  { id: "3", senderId: "teacher2", senderName: "Mr. Molefe", senderRole: "Teacher", content: "Looking forward to it. Will the HODs need to prepare anything?", timestamp: "09:20", read: true, channelId: "staff-room" },
  { id: "4", senderId: "admin1", senderName: "Principal Smith", senderRole: "Admin", content: "Yes, please bring your department reports for Q1.", timestamp: "09:25", read: false, channelId: "staff-room" },
];

interface ChatPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const ChatPanel = ({ isOpen, onClose }: ChatPanelProps) => {
  const [activeChannel, setActiveChannel] = useState<Channel>(channels[0]);
  const [messages, setMessages] = useState<Message[]>(mockMessages);
  const [newMessage, setNewMessage] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const channelMessages = messages.filter(m => m.channelId === activeChannel.id);

  const handleSend = () => {
    if (!newMessage.trim()) return;

    const message: Message = {
      id: String(messages.length + 1),
      senderId: "current",
      senderName: "You",
      senderRole: "Admin",
      content: newMessage,
      timestamp: new Date().toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" }),
      read: false,
      channelId: activeChannel.id,
    };

    setMessages([...messages, message]);
    setNewMessage("");
  };

  const filteredChannels = channels.filter(c =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, x: 300 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 300 }}
          className="fixed right-0 top-0 h-screen w-full sm:w-96 bg-card border-l border-border shadow-xl z-50 flex flex-col"
        >
          {/* Header */}
          <div className="h-16 border-b border-border px-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <MessageSquare className="w-5 h-5 text-primary" />
              <span className="font-display font-semibold">Messages</span>
            </div>
            <Button variant="ghost" size="icon" onClick={onClose}>
              <ChevronDown className="w-5 h-5 rotate-90" />
            </Button>
          </div>

          <div className="flex-1 flex overflow-hidden">
            {/* Channels Sidebar */}
            <div className="w-24 sm:w-28 border-r border-border bg-muted/30 flex flex-col">
              <div className="p-2">
                <Input
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
              <ScrollArea className="flex-1">
                <div className="p-2 space-y-1">
                  {filteredChannels.map(channel => (
                    <button
                      key={channel.id}
                      onClick={() => setActiveChannel(channel)}
                      className={cn(
                        "w-full p-2 rounded-lg text-left transition-colors relative",
                        activeChannel.id === channel.id
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-muted"
                      )}
                    >
                      <div className="text-lg mb-1">{channel.icon}</div>
                      <p className="text-xs font-medium truncate">{channel.name}</p>
                      {channel.unread > 0 && (
                        <Badge className="absolute top-1 right-1 h-5 w-5 p-0 flex items-center justify-center text-xs bg-destructive">
                          {channel.unread}
                        </Badge>
                      )}
                    </button>
                  ))}
                </div>
              </ScrollArea>
            </div>

            {/* Chat Area */}
            <div className="flex-1 flex flex-col">
              {/* Channel Header */}
              <div className="h-14 border-b border-border px-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xl">{activeChannel.icon}</span>
                  <div>
                    <p className="font-medium text-sm">{activeChannel.name}</p>
                    <p className="text-xs text-muted-foreground">{activeChannel.participants} members</p>
                  </div>
                </div>
                <Button variant="ghost" size="icon">
                  <MoreVertical className="w-4 h-4" />
                </Button>
              </div>

              {/* Messages */}
              <ScrollArea className="flex-1 p-4">
                <div className="space-y-4">
                  {channelMessages.map((message, index) => {
                    const isOwn = message.senderId === "current";
                    return (
                      <motion.div
                        key={message.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.05 }}
                        className={cn("flex gap-3", isOwn && "flex-row-reverse")}
                      >
                        {!isOwn && (
                          <Avatar className="w-8 h-8">
                            <AvatarFallback className="text-xs bg-primary text-primary-foreground">
                              {message.senderName.split(" ").map(n => n[0]).join("")}
                            </AvatarFallback>
                          </Avatar>
                        )}
                        <div className={cn("max-w-[70%]", isOwn && "text-right")}>
                          {!isOwn && (
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-xs font-medium">{message.senderName}</span>
                              <Badge variant="outline" className="text-[10px] py-0">{message.senderRole}</Badge>
                            </div>
                          )}
                          <div
                            className={cn(
                              "rounded-lg px-3 py-2 text-sm",
                              isOwn ? "bg-primary text-primary-foreground" : "bg-muted"
                            )}
                          >
                            {message.content}
                          </div>
                          <div className={cn("flex items-center gap-1 mt-1", isOwn && "justify-end")}>
                            <span className="text-[10px] text-muted-foreground">{message.timestamp}</span>
                            {isOwn && (
                              message.read ? <CheckCheck className="w-3 h-3 text-primary" /> : <Check className="w-3 h-3 text-muted-foreground" />
                            )}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>
              </ScrollArea>

              {/* Input */}
              <div className="p-3 border-t border-border">
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="icon" className="shrink-0">
                    <Paperclip className="w-4 h-4" />
                  </Button>
                  <Input
                    placeholder="Type a message..."
                    value={newMessage}
                    onChange={e => setNewMessage(e.target.value)}
                    onKeyPress={e => e.key === "Enter" && handleSend()}
                    className="flex-1"
                  />
                  <Button variant="ghost" size="icon" className="shrink-0">
                    <Smile className="w-4 h-4" />
                  </Button>
                  <Button size="icon" onClick={handleSend} disabled={!newMessage.trim()}>
                    <Send className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default ChatPanel;
