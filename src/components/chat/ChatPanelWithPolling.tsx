import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Send,
  Smile,
  Paperclip,
  Search,
  MoreVertical,
  MessageSquare,
  ChevronDown,
  Check,
  CheckCheck,
  RefreshCw,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { useChat } from "@/hooks/useApi";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

interface ChatThread {
  id: number;
  name: string;
  type: "class" | "staff" | "parent-teacher" | "announcement" | "direct";
  unread_count: number;
  last_message?: string;
  participants_count?: number;
}

interface ChatMessage {
  id: number;
  sender_id: number;
  sender_name: string;
  sender_role: string;
  content: string;
  created_at: string;
  read: boolean;
  thread_id: number;
}

// Fallback mock data when backend is unavailable
const mockThreads: ChatThread[] = [
  { id: 1, name: "📢 Announcements", type: "announcement", unread_count: 2, last_message: "Term dates confirmed", participants_count: 1247 },
  { id: 2, name: "👔 Staff Room", type: "staff", unread_count: 0, last_message: "Meeting tomorrow", participants_count: 89 },
  { id: 3, name: "📚 Grade 10A", type: "class", unread_count: 5, last_message: "Homework reminder", participants_count: 32 },
  { id: 4, name: "📚 Grade 11A", type: "class", unread_count: 0, last_message: "Exam schedule", participants_count: 30 },
  { id: 5, name: "👨‍👩‍👧 Parent-Teacher", type: "parent-teacher", unread_count: 1, last_message: "Parent meeting", participants_count: 45 },
];

const mockMessages: ChatMessage[] = [
  { id: 1, sender_id: 1, sender_name: "Principal Smith", sender_role: "Admin", content: "Good morning everyone! Just a reminder that the staff meeting is at 2 PM today.", created_at: "09:00", read: true, thread_id: 2 },
  { id: 2, sender_id: 2, sender_name: "Dr. van der Berg", sender_role: "Teacher", content: "I'll be presenting the new curriculum changes.", created_at: "09:15", read: true, thread_id: 2 },
  { id: 3, sender_id: 3, sender_name: "Mr. Molefe", sender_role: "Teacher", content: "Looking forward to it. Will the HODs need to prepare anything?", created_at: "09:20", read: true, thread_id: 2 },
  { id: 4, sender_id: 1, sender_name: "Principal Smith", sender_role: "Admin", content: "Yes, please bring your department reports for Q1.", created_at: "09:25", read: false, thread_id: 2 },
];

interface ChatPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const POLL_INTERVAL = 5000; // 5 seconds

const ChatPanelWithPolling = ({ isOpen, onClose }: ChatPanelProps) => {
  const { user } = useAuth();
  const { threads: apiThreads, messages: apiMessages, loading, fetchThreads, fetchMessages, sendMessage } = useChat();
  
  const [activeThread, setActiveThread] = useState<ChatThread | null>(null);
  const [localMessages, setLocalMessages] = useState<ChatMessage[]>(mockMessages);
  const [localThreads, setLocalThreads] = useState<ChatThread[]>(mockThreads);
  const [newMessage, setNewMessage] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [isPolling, setIsPolling] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Initialize with first thread
  useEffect(() => {
    if (!activeThread && localThreads.length > 0) {
      setActiveThread(localThreads[0]);
    }
  }, [localThreads, activeThread]);

  // Fetch threads on mount and when panel opens
  useEffect(() => {
    if (isOpen) {
      fetchThreads();
    }
  }, [isOpen, fetchThreads]);

  // Update local threads when API returns data
  useEffect(() => {
    if (apiThreads && apiThreads.length > 0) {
      setLocalThreads(apiThreads);
    }
  }, [apiThreads]);

  // Update local messages when API returns data
  useEffect(() => {
    if (apiMessages && apiMessages.length > 0) {
      setLocalMessages(apiMessages);
    }
  }, [apiMessages]);

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [localMessages]);

  // Polling for real-time updates
  useEffect(() => {
    if (isOpen && activeThread) {
      // Initial fetch
      fetchMessages(activeThread.id);

      // Set up polling
      pollIntervalRef.current = setInterval(() => {
        setIsPolling(true);
        fetchMessages(activeThread.id).finally(() => setIsPolling(false));
      }, POLL_INTERVAL);

      return () => {
        if (pollIntervalRef.current) {
          clearInterval(pollIntervalRef.current);
        }
      };
    }
  }, [isOpen, activeThread, fetchMessages]);

  const threadMessages = localMessages.filter(m => m.thread_id === activeThread?.id);

  const handleSend = useCallback(async () => {
    if (!newMessage.trim() || !activeThread) return;

    setIsSending(true);
    const messageContent = newMessage;
    setNewMessage("");

    // Optimistic update
    const optimisticMessage: ChatMessage = {
      id: Date.now(),
      sender_id: user?.id ? Number(user.id) : 0,
      sender_name: `${user?.first_name || ''} ${user?.last_name || ''}`.trim() || "You",
      sender_role: user?.role || "User",
      content: messageContent,
      created_at: new Date().toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" }),
      read: false,
      thread_id: activeThread.id,
    };

    setLocalMessages(prev => [...prev, optimisticMessage]);

    try {
      const result = await sendMessage(activeThread.id, messageContent);
      if (!result.success) {
        // Revert optimistic update on failure
        setLocalMessages(prev => prev.filter(m => m.id !== optimisticMessage.id));
        toast.error("Failed to send message");
      }
    } catch (err) {
      // Keep the message in local state even if API fails (offline-friendly)
      console.log("Message sent locally, backend sync pending");
    } finally {
      setIsSending(false);
    }
  }, [newMessage, activeThread, user, sendMessage]);

  const handleThreadChange = (thread: ChatThread) => {
    setActiveThread(thread);
    // Fetch messages for new thread
    fetchMessages(thread.id);
  };

  const filteredThreads = localThreads.filter(t =>
    t.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getThreadIcon = (name: string) => {
    if (name.includes("📢") || name.includes("Announcement")) return "📢";
    if (name.includes("👔") || name.includes("Staff")) return "👔";
    if (name.includes("📚") || name.includes("Grade")) return "📚";
    if (name.includes("👨‍👩‍👧") || name.includes("Parent")) return "👨‍👩‍👧";
    return "💬";
  };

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
              {isPolling && <RefreshCw className="w-3 h-3 animate-spin text-muted-foreground" />}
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
                  {filteredThreads.map(thread => (
                    <button
                      key={thread.id}
                      onClick={() => handleThreadChange(thread)}
                      className={cn(
                        "w-full p-2 rounded-lg text-left transition-colors relative",
                        activeThread?.id === thread.id
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-muted"
                      )}
                    >
                      <div className="text-lg mb-1">{getThreadIcon(thread.name)}</div>
                      <p className="text-xs font-medium truncate">{thread.name.replace(/[📢👔📚👨‍👩‍👧💬]\s?/, '')}</p>
                      {thread.unread_count > 0 && (
                        <Badge className="absolute top-1 right-1 h-5 w-5 p-0 flex items-center justify-center text-xs bg-destructive">
                          {thread.unread_count}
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
              {activeThread && (
                <div className="h-14 border-b border-border px-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{getThreadIcon(activeThread.name)}</span>
                    <div>
                      <p className="font-medium text-sm">{activeThread.name.replace(/[📢👔📚👨‍👩‍👧💬]\s?/, '')}</p>
                      <p className="text-xs text-muted-foreground">{activeThread.participants_count || 0} members</p>
                    </div>
                  </div>
                  <Button variant="ghost" size="icon">
                    <MoreVertical className="w-4 h-4" />
                  </Button>
                </div>
              )}

              {/* Messages */}
              <ScrollArea className="flex-1 p-4">
                {loading && threadMessages.length === 0 ? (
                  <div className="flex items-center justify-center h-full">
                    <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                  </div>
                ) : (
                  <div className="space-y-4">
                    {threadMessages.map((message, index) => {
                      const isOwn = message.sender_id === user?.id;
                      return (
                        <motion.div
                          key={message.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: index * 0.03 }}
                          className={cn("flex gap-3", isOwn && "flex-row-reverse")}
                        >
                          {!isOwn && (
                            <Avatar className="w-8 h-8">
                              <AvatarFallback className="text-xs bg-primary text-primary-foreground">
                                {message.sender_name.split(" ").map(n => n[0]).join("")}
                              </AvatarFallback>
                            </Avatar>
                          )}
                          <div className={cn("max-w-[70%]", isOwn && "text-right")}>
                            {!isOwn && (
                              <div className="flex items-center gap-2 mb-1">
                                <span className="text-xs font-medium">{message.sender_name}</span>
                                <Badge variant="outline" className="text-[10px] py-0">{message.sender_role}</Badge>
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
                              <span className="text-[10px] text-muted-foreground">{message.created_at}</span>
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
                )}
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
                    disabled={isSending}
                  />
                  <Button variant="ghost" size="icon" className="shrink-0">
                    <Smile className="w-4 h-4" />
                  </Button>
                  <Button size="icon" onClick={handleSend} disabled={!newMessage.trim() || isSending}>
                    {isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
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

export default ChatPanelWithPolling;
