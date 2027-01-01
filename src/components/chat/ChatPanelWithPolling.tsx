import {SharedAcademicRecord} from './FamilyContacts';
import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Send,
  Search,
  MessageSquare,
  ChevronDown,
  Check,
  CheckCheck,
  RefreshCw,
  Loader2,
  Plus,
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
import api from '@/lib/api';
import { Dialog,DialogContent,DialogHeader,DialogTitle } from '@/components/ui/dialog';
import { Select,SelectContent,SelectItem,SelectTrigger,SelectValue } from '@/components/ui/select';

import type { ChatThread, ChatMessage } from "@/lib/chat-types";

type ChatParticipant={id:number;first_name:string;last_name:string;role:string};
const starterRoles=['admin','master','developer','owner','teacher','staff','parent','student'];

interface ChatPanelProps {
  isOpen: boolean;
  initialThread?: number;
  onClose: () => void;
}

const POLL_INTERVAL = 5000; // 5 seconds

const ChatPanelWithPolling = ({ isOpen, onClose, initialThread }: ChatPanelProps) => {
  const { user } = useAuth();
  const { threads: apiThreads, messages: apiMessages, loading, fetchThreads, fetchMessages, sendMessage, createThread } = useChat();
  
  const [activeThread, setActiveThread] = useState<ChatThread | null>(null);
  const [localMessages, setLocalMessages] = useState<ChatMessage[]>([]);
  const [localThreads, setLocalThreads] = useState<ChatThread[]>([]);
  const [participants,setParticipants]=useState<ChatParticipant[]>([]);
  const [newThreadOpen,setNewThreadOpen]=useState(false);
  const [isCreatingThread,setIsCreatingThread]=useState(false);
  const [participantId,setParticipantId]=useState('');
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
    const controller=new AbortController();
    if (isOpen) {
      fetchThreads();
      if(starterRoles.includes(user?.role??''))api.getChatParticipants<ChatParticipant[]>(controller.signal).then(response=>{if(!controller.signal.aborted)setParticipants(response.data);}).catch(()=>{if(!controller.signal.aborted)setParticipants([]);});
    }
    return()=>controller.abort();
  }, [isOpen, initialThread, fetchThreads, user?.role, user?.school_id]);

  // Update local threads when API returns data
  useEffect(() => {
    setLocalThreads(apiThreads??[]);
    setActiveThread(current=>current&&(apiThreads??[]).some(thread=>thread.id===current.id)?current:null);
  }, [apiThreads]);

  const openedThread=useRef<number | undefined>();
  useEffect(()=>{
    if(!isOpen){openedThread.current=undefined;return;}
    if(initialThread===undefined || openedThread.current===initialThread)return;
    const wanted=localThreads.find(thread=>Number(thread.id)===initialThread);
    if(wanted){openedThread.current=initialThread;setActiveThread(wanted);}
  },[isOpen,initialThread,localThreads]);

  // Update local messages when API returns data
  useEffect(() => {
    setLocalMessages(apiMessages??[]);
  }, [apiMessages]);

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [localMessages.at(-1)?.id]);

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

  const [older,history]=useState<ChatMessage[]>([])
  const [earlier,more]=useState(true)
  const previous=useRef<AbortController>()
  const [pending,load]=useState(false)
  useEffect(()=>{
    history([]);more(true);load(false)
    return ()=>previous.current?.abort()
  },[activeThread?.id,isOpen])
  const threadMessages = [...new Map([...older,...localMessages].filter(m=>m.thread_id===activeThread?.id).map(m=>[m.id,m])).values()]
  async function loadEarlier(){
    if(!activeThread||pending||!threadMessages.length)return
    const controller=new AbortController()
    previous.current=controller
    load(true)
    try{
      const {data}=await api.getChatMessages(activeThread.id,{before:threadMessages[0].id,limit:50},controller.signal)
      if(controller.signal.aborted)return
      if(!Array.isArray(data))throw Error()
      history([...data,...threadMessages])
      more(data.length===50)
    }catch{if(!controller.signal.aborted)toast.error('Could not load earlier messages. Please retry.')}
    finally{if(!controller.signal.aborted)load(false)}
  }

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
      setLocalMessages(prev => prev.filter(m => m.id !== optimisticMessage.id));
      toast.error(err instanceof Error?err.message:'Failed to send message');
    } finally {
      setIsSending(false);
    }
  }, [newMessage, activeThread, user, sendMessage]);

  const handleCreateThread=async()=>{const id=Number(participantId);if(!id||isCreatingThread)return;setIsCreatingThread(true);try{const result=await createThread([id]);if(!result.success){toast.error(result.error??'Unable to start conversation');return;}setNewThreadOpen(false);setParticipantId('');toast.success('Conversation started');}finally{setIsCreatingThread(false);}};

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
            {starterRoles.includes(user?.role??'')&&<Button aria-label="Start conversation" variant="ghost" size="icon" disabled={isCreatingThread} onClick={()=>setNewThreadOpen(true)}><Plus className="h-5 w-5"/></Button>}
            <Button variant="ghost" size="icon" disabled={isCreatingThread} onClick={onClose}>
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
                      <p className="text-xs font-medium truncate">{thread.name.replace(/(?:📢|👔|📚|👨‍👩‍👧|💬)\s?/u, '')}</p>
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
                      <p className="font-medium text-sm">{activeThread.name.replace(/(?:📢|👔|📚|👨‍👩‍👧|💬)\s?/u, '')}</p>
                      <p className="text-xs text-muted-foreground">{activeThread.participants_count || 0} members</p>
                    </div>
                  </div>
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
                    {earlier&&threadMessages.length>=50&&<Button variant="outline" disabled={pending||isSending} onClick={()=>void loadEarlier()}>Load earlier messages</Button>}
                    {threadMessages.map((message, index) => {
                      const isOwn = message.sender_id === user?.id;
                      return (
                        <motion.div
                          key={message.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: Math.min(index,5) * 0.03 }}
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
                              <SharedAcademicRecord content={message.content??''} />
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
                  <Input
                    placeholder="Type a message..."
                    value={newMessage}
                    onChange={e => setNewMessage(e.target.value)}
                    onKeyPress={e => e.key === "Enter" && handleSend()}
                    className="flex-1"
                    disabled={isSending}
                  />
                  <Button size="icon" onClick={handleSend} disabled={!newMessage.trim() || isSending}>
                    {isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      )}
      <Dialog open={newThreadOpen} onOpenChange={open=>{if(!isCreatingThread)setNewThreadOpen(open);}}><DialogContent><DialogHeader><DialogTitle>Start a conversation</DialogTitle></DialogHeader><fieldset disabled={isCreatingThread} className="space-y-4"><Select value={participantId} onValueChange={setParticipantId}><SelectTrigger><SelectValue placeholder="Choose a contact"/></SelectTrigger><SelectContent>{participants.map(person=><SelectItem key={person.id} value={String(person.id)}>{person.first_name} {person.last_name} · {person.role}</SelectItem>)}</SelectContent></Select><Button disabled={!participantId||isCreatingThread} onClick={()=>void handleCreateThread()}>{isCreatingThread?'Starting…':'Start conversation'}</Button></fieldset></DialogContent></Dialog>
    </AnimatePresence>
  );
};

export default ChatPanelWithPolling;
