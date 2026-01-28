import { useState, useEffect } from "react";
import {
  Book,
  Plus,
  Search,
  BookOpen,
  Users,
  AlertTriangle,
  MoreVertical,
  Edit,
  Trash2,
  RotateCcw,
  CheckCircle2,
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

interface LibraryBook {
  entity_code: string;
  title: string;
  author: string;
  isbn: string;
  category: string;
  copies: number;
  available: number;
  location: string;
  status: "available" | "low-stock" | "out-of-stock";
}

interface BookIssue {
  entity_code: string;
  book_id: string;
  book_title: string;
  borrower_id: string;
  borrower_name: string;
  borrower_type: "student" | "teacher";
  issue_date: string;
  due_date: string;
  return_date: string | null;
  status: "issued" | "returned" | "overdue";
  fine: number;
}

interface LibraryStats {
  total_books: number;
  available: number;
  issued: number;
  overdue: number;
}

const categories = ["All", "Textbooks", "Literature", "Science", "History", "Languages", "Arts"];

const Library = () => {
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [issues, setIssues] = useState<BookIssue[]>([]);
  const [stats, setStats] = useState<LibraryStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isIssueOpen, setIsIssueOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [bookToDelete, setBookToDelete] = useState<LibraryBook | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [newBook, setNewBook] = useState({
    title: "",
    author: "",
    isbn: "",
    category: "",
    copies: 1,
    location: "",
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [booksRes, issuesRes, statsRes] = await Promise.all([
        api.getBooks({ school_id: 1 }),
        api.getBookIssues({ school_id: 1 }),
        api.getLibraryStats(1)
      ]);

      if (booksRes.success) {
        setBooks((booksRes.data as LibraryBook[]) || []);
      }
      if (issuesRes.success) {
        setIssues((issuesRes.data as BookIssue[]) || []);
      }
      if (statsRes.success) {
        setStats(statsRes.data as LibraryStats);
      }
    } catch (error) {
      console.error("Failed to fetch library data:", error);
      toast.error("Failed to load library data");
    } finally {
      setLoading(false);
    }
  };

  const filteredBooks = books.filter((book) => {
    const matchesSearch =
      book.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      book.author.toLowerCase().includes(searchTerm.toLowerCase()) ||
      book.isbn.includes(searchTerm);
    const matchesCategory = categoryFilter === "All" || book.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const handleAddBook = async () => {
    setIsSaving(true);
    try {
      const response = await api.addBook({
        ...newBook,
        school_id: 1,
        available: newBook.copies,
        status: "available"
      });

      if (response.success) {
        toast.success("Book added to library");
        setIsAddOpen(false);
        setNewBook({ title: "", author: "", isbn: "", category: "", copies: 1, location: "" });
        fetchData();
      } else {
        toast.error(response.message || "Failed to add book");
      }
    } catch (error) {
      console.error("Failed to add book:", error);
      toast.error("Failed to add book");
    } finally {
      setIsSaving(false);
    }
  };

  const handleReturn = async (issueId: string) => {
    try {
      const response = await api.returnBook(parseInt(issueId));
      if (response.success) {
        toast.success("Book returned successfully");
        fetchData();
      } else {
        toast.error(response.message || "Failed to return book");
      }
    } catch (error) {
      console.error("Failed to return book:", error);
      toast.error("Failed to return book");
    }
  };

  const handleDeleteClick = (book: LibraryBook) => {
    setBookToDelete(book);
    setDeleteModalOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!bookToDelete) return;
    setIsDeleting(true);
    try {
      const response = await api.deleteBook(bookToDelete.id);
      if (response.success) {
        setBooks(books.filter(b => b.id !== bookToDelete.id));
        toast.success(`"${bookToDelete.title}" has been deleted.`);
      } else {
        toast.error(response.message || "Failed to delete book");
      }
    } catch (error) {
      console.error("Failed to delete book:", error);
      toast.error("Failed to delete book");
    } finally {
      setIsDeleting(false);
      setDeleteModalOpen(false);
      setBookToDelete(null);
    }
  };

  const totalBooks = stats?.total_books || books.reduce((acc, b) => acc + b.copies, 0);
  const availableBooks = stats?.available || books.reduce((acc, b) => acc + b.available, 0);
  const overdueBooks = stats?.overdue || issues.filter((i) => i.status === "overdue").length;
  const issuedBooks = stats?.issued || issues.filter((i) => i.status === "issued").length;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Library Management</h1>
            <p className="text-muted-foreground mt-1">Manage books, issues, and returns</p>
          </div>
          <div className="flex gap-3">
            <Dialog open={isIssueOpen} onOpenChange={setIsIssueOpen}>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <BookOpen className="w-4 h-4 mr-2" />
                  Issue Book
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Issue Book</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 mt-4">
                  <div>
                    <Label>Select Book</Label>
                    <Select>
                      <SelectTrigger>
                        <SelectValue placeholder="Choose a book" />
                      </SelectTrigger>
                      <SelectContent>
                        {books.filter((b) => b.available > 0).map((book) => (
                          <SelectItem key={book.entity_code} value={book.entity_code}>
                            {book.title} ({book.available} available)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Borrower Type</Label>
                    <Select>
                      <SelectTrigger>
                        <SelectValue placeholder="Select type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="student">Student</SelectItem>
                        <SelectItem value="teacher">Teacher</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Borrower ID</Label>
                    <Input placeholder="Enter student/teacher ID" />
                  </div>
                  <div>
                    <Label>Due Date</Label>
                    <Input type="date" />
                  </div>
                  <Button className="w-full" onClick={() => { setIsIssueOpen(false); toast.success("Book issued"); }}>
                    Issue Book
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
              <DialogTrigger asChild>
                <Button variant="gold">
                  <Plus className="w-4 h-4 mr-2" />
                  Add Book
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add New Book</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 mt-4">
                  <div>
                    <Label>Title</Label>
                    <Input value={newBook.title} onChange={(e) => setNewBook({ ...newBook, title: e.target.value })} />
                  </div>
                  <div>
                    <Label>Author</Label>
                    <Input value={newBook.author} onChange={(e) => setNewBook({ ...newBook, author: e.target.value })} />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>ISBN</Label>
                      <Input value={newBook.isbn} onChange={(e) => setNewBook({ ...newBook, isbn: e.target.value })} />
                    </div>
                    <div>
                      <Label>Category</Label>
                      <Select value={newBook.category} onValueChange={(v) => setNewBook({ ...newBook, category: v })}>
                        <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                        <SelectContent>
                          {categories.filter((c) => c !== "All").map((c) => (
                            <SelectItem key={c} value={c}>{c}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Copies</Label>
                      <Input type="number" value={newBook.copies} onChange={(e) => setNewBook({ ...newBook, copies: Number(e.target.value) })} />
                    </div>
                    <div>
                      <Label>Location</Label>
                      <Input value={newBook.location} onChange={(e) => setNewBook({ ...newBook, location: e.target.value })} placeholder="e.g., Shelf A-01" />
                    </div>
                  </div>
                  <Button onClick={handleAddBook} disabled={isSaving} className="w-full">
                    {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                    Add Book
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card className="border-border bg-card">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Book className="w-5 h-5 text-primary" />
                </div>
                <div>
                  {loading ? <Skeleton className="h-8 w-16" /> : <p className="text-2xl font-bold">{totalBooks}</p>}
                  <p className="text-sm text-muted-foreground">Total Books</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-success/10 flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5 text-success" />
                </div>
                <div>
                  {loading ? <Skeleton className="h-8 w-16" /> : <p className="text-2xl font-bold">{availableBooks}</p>}
                  <p className="text-sm text-muted-foreground">Available</p>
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
                  {loading ? <Skeleton className="h-8 w-16" /> : <p className="text-2xl font-bold">{issuedBooks}</p>}
                  <p className="text-sm text-muted-foreground">Issued</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-destructive/10 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5 text-destructive" />
                </div>
                <div>
                  {loading ? <Skeleton className="h-8 w-16" /> : <p className="text-2xl font-bold">{overdueBooks}</p>}
                  <p className="text-sm text-muted-foreground">Overdue</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="catalog" className="space-y-4">
          <TabsList>
            <TabsTrigger value="catalog">Book Catalog</TabsTrigger>
            <TabsTrigger value="issues">Issues & Returns</TabsTrigger>
          </TabsList>

          <TabsContent value="catalog" className="space-y-4">
            <Card>
              <CardContent className="p-4">
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input placeholder="Search by title, author, or ISBN..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10" />
                  </div>
                  <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                    <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => (<SelectItem key={c} value={c}>{c}</SelectItem>))}
                    </SelectContent>
                  </Select>
                  <ExportDropdown 
                    module="library" 
                    data={filteredBooks.map(b => ({
                      id: b.id,
                      title: b.title,
                      author: b.author,
                      isbn: b.isbn,
                      category: b.category,
                      copies: b.copies,
                      available: b.available,
                      location: b.location,
                      status: b.status,
                    }))}
                    filename="library_books_export"
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-0">
                {loading ? (
                  <div className="p-6 space-y-4">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <div key={i} className="flex items-center gap-4">
                        <Skeleton className="h-12 w-48" />
                        <Skeleton className="h-12 w-32" />
                        <Skeleton className="h-12 w-24" />
                        <Skeleton className="h-12 w-24" />
                        <Skeleton className="h-12 w-20" />
                      </div>
                    ))}
                  </div>
                ) : filteredBooks.length === 0 ? (
                  <div className="p-6 text-center text-muted-foreground">
                    <Book className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>No books found</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Book</TableHead>
                        <TableHead>ISBN</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead>Location</TableHead>
                        <TableHead>Copies</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredBooks.map((book) => (
                        <TableRow key={book.entity_code}>
                          <TableCell>
                            <div>
                              <p className="font-medium">{book.title}</p>
                              <p className="text-sm text-muted-foreground">{book.author}</p>
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-sm">{book.isbn}</TableCell>
                          <TableCell><Badge variant="outline">{book.category}</Badge></TableCell>
                          <TableCell>{book.location}</TableCell>
                          <TableCell>{book.available}/{book.copies}</TableCell>
                          <TableCell>
                            <Badge variant={book.status === "available" ? "default" : book.status === "low-stock" ? "secondary" : "destructive"}>
                              {book.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="sm"><MoreVertical className="w-4 h-4" /></Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem><Edit className="w-4 h-4 mr-2" /> Edit</DropdownMenuItem>
                                <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteClick(book)}>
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

          <TabsContent value="issues" className="space-y-4">
            <Card>
              <CardContent className="p-0">
                {loading ? (
                  <div className="p-6 space-y-4">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="flex items-center gap-4">
                        <Skeleton className="h-12 w-48" />
                        <Skeleton className="h-12 w-32" />
                        <Skeleton className="h-12 w-24" />
                        <Skeleton className="h-12 w-20" />
                      </div>
                    ))}
                  </div>
                ) : issues.length === 0 ? (
                  <div className="p-6 text-center text-muted-foreground">
                    <BookOpen className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>No book issues found</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Book</TableHead>
                        <TableHead>Borrower</TableHead>
                        <TableHead>Issue Date</TableHead>
                        <TableHead>Due Date</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Fine</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {issues.map((issue) => (
                        <TableRow key={issue.entity_code}>
                          <TableCell className="font-medium">{issue.book_title}</TableCell>
                          <TableCell>
                            <div>
                              <p>{issue.borrower_name}</p>
                              <p className="text-xs text-muted-foreground capitalize">{issue.borrower_type}</p>
                            </div>
                          </TableCell>
                          <TableCell>{new Date(issue.issue_date).toLocaleDateString()}</TableCell>
                          <TableCell>{new Date(issue.due_date).toLocaleDateString()}</TableCell>
                          <TableCell>
                            <Badge variant={issue.status === "returned" ? "default" : issue.status === "overdue" ? "destructive" : "secondary"}>
                              {issue.status}
                            </Badge>
                          </TableCell>
                          <TableCell>{issue.fine > 0 ? `R ${issue.fine}` : "-"}</TableCell>
                          <TableCell className="text-right">
                            {issue.status !== "returned" && (
                              <Button size="sm" variant="outline" onClick={() => handleReturn(issue.id)}>
                                <RotateCcw className="w-4 h-4 mr-1" /> Return
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <DeleteConfirmationModal
        open={deleteModalOpen}
        onOpenChange={setDeleteModalOpen}
        onConfirm={handleDeleteConfirm}
        title="Delete Book"
        description={`Are you sure you want to delete "${bookToDelete?.title}"? This action cannot be undone.`}
        isLoading={isDeleting}
      />
    </DashboardLayout>
  );
};

export default Library;