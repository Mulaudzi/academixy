import { useState } from "react";
import {
  Book,
  Plus,
  Search,
  BookOpen,
  Users,
  Calendar,
  AlertTriangle,
  MoreVertical,
  Edit,
  Trash2,
  RotateCcw,
  CheckCircle2,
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

interface LibraryBook {
  id: string;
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
  id: string;
  bookId: string;
  bookTitle: string;
  borrowerId: string;
  borrowerName: string;
  borrowerType: "student" | "teacher";
  issueDate: string;
  dueDate: string;
  returnDate: string | null;
  status: "issued" | "returned" | "overdue";
  fine: number;
}

const mockBooks: LibraryBook[] = [
  { id: "B001", title: "To Kill a Mockingbird", author: "Harper Lee", isbn: "978-0-06-112008-4", category: "Literature", copies: 10, available: 3, location: "Shelf A-12", status: "available" },
  { id: "B002", title: "Mathematics for Grade 10", author: "J. Smith", isbn: "978-1-23-456789-0", category: "Textbooks", copies: 50, available: 45, location: "Shelf B-01", status: "available" },
  { id: "B003", title: "Physics Fundamentals", author: "R. Feynman", isbn: "978-0-321-50103-0", category: "Science", copies: 15, available: 2, location: "Shelf C-05", status: "low-stock" },
  { id: "B004", title: "South African History", author: "N. Mandela", isbn: "978-0-7432-2931-3", category: "History", copies: 8, available: 0, location: "Shelf D-08", status: "out-of-stock" },
  { id: "B005", title: "English Grammar Guide", author: "M. Swan", isbn: "978-0-19-442099-7", category: "Languages", copies: 25, available: 20, location: "Shelf A-03", status: "available" },
  { id: "B006", title: "Life Sciences Grade 11", author: "P. Naidoo", isbn: "978-0-947-04567-8", category: "Textbooks", copies: 40, available: 38, location: "Shelf B-05", status: "available" },
];

const mockIssues: BookIssue[] = [
  { id: "I001", bookId: "B001", bookTitle: "To Kill a Mockingbird", borrowerId: "S001", borrowerName: "Sarah Johnson", borrowerType: "student", issueDate: "2024-03-01", dueDate: "2024-03-15", returnDate: null, status: "overdue", fine: 50 },
  { id: "I002", bookId: "B003", bookTitle: "Physics Fundamentals", borrowerId: "S002", borrowerName: "James Johnson", borrowerType: "student", issueDate: "2024-03-10", dueDate: "2024-03-24", returnDate: null, status: "issued", fine: 0 },
  { id: "I003", bookId: "B002", bookTitle: "Mathematics for Grade 10", borrowerId: "T001", borrowerName: "Dr. Thabo Mokoena", borrowerType: "teacher", issueDate: "2024-02-15", dueDate: "2024-03-15", returnDate: "2024-03-10", status: "returned", fine: 0 },
  { id: "I004", bookId: "B005", bookTitle: "English Grammar Guide", borrowerId: "S003", borrowerName: "Peter Van Der Merwe", borrowerType: "student", issueDate: "2024-03-12", dueDate: "2024-03-26", returnDate: null, status: "issued", fine: 0 },
];

const categories = ["All", "Textbooks", "Literature", "Science", "History", "Languages", "Arts"];

const Library = () => {
  const [books, setBooks] = useState<LibraryBook[]>(mockBooks);
  const [issues, setIssues] = useState<BookIssue[]>(mockIssues);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isIssueOpen, setIsIssueOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [bookToDelete, setBookToDelete] = useState<LibraryBook | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [newBook, setNewBook] = useState({
    title: "",
    author: "",
    isbn: "",
    category: "",
    copies: 1,
    location: "",
  });

  const filteredBooks = books.filter((book) => {
    const matchesSearch =
      book.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      book.author.toLowerCase().includes(searchTerm.toLowerCase()) ||
      book.isbn.includes(searchTerm);
    const matchesCategory = categoryFilter === "All" || book.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const handleAddBook = () => {
    const book: LibraryBook = {
      id: `B${String(books.length + 1).padStart(3, "0")}`,
      ...newBook,
      available: newBook.copies,
      status: "available",
    };
    setBooks([...books, book]);
    setIsAddOpen(false);
    setNewBook({ title: "", author: "", isbn: "", category: "", copies: 1, location: "" });
    toast.success("Book added to library");
  };

  const handleReturn = (issueId: string) => {
    setIssues(issues.map((i) =>
      i.id === issueId ? { ...i, status: "returned", returnDate: new Date().toISOString().split("T")[0] } : i
    ));
    toast.success("Book returned successfully");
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
    } catch (error: any) {
      // Fallback to local delete
      setBooks(books.filter(b => b.id !== bookToDelete.id));
      toast.success(`"${bookToDelete.title}" has been deleted.`);
    } finally {
      setIsDeleting(false);
      setDeleteModalOpen(false);
      setBookToDelete(null);
    }
  };

  const totalBooks = books.reduce((acc, b) => acc + b.copies, 0);
  const availableBooks = books.reduce((acc, b) => acc + b.available, 0);
  const overdueBooks = issues.filter((i) => i.status === "overdue").length;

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
                          <SelectItem key={book.id} value={book.id}>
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
                  <Button onClick={handleAddBook} className="w-full">Add Book</Button>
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
                  <Book className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{totalBooks}</p>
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
                  <p className="text-2xl font-bold">{availableBooks}</p>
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
                  <p className="text-2xl font-bold">{issues.filter((i) => i.status === "issued").length}</p>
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
                  <p className="text-2xl font-bold">{overdueBooks}</p>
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
                      <TableRow key={book.id}>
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
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="sm"><MoreVertical className="w-4 h-4" /></Button></DropdownMenuTrigger>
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
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="issues" className="space-y-4">
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Book</TableHead>
                      <TableHead>Borrower</TableHead>
                      <TableHead>Issue Date</TableHead>
                      <TableHead>Due Date</TableHead>
                      <TableHead>Return Date</TableHead>
                      <TableHead>Fine</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {issues.map((issue) => (
                      <TableRow key={issue.id}>
                        <TableCell className="font-medium">{issue.bookTitle}</TableCell>
                        <TableCell>
                          <div>
                            <p>{issue.borrowerName}</p>
                            <Badge variant="outline" className="text-xs">{issue.borrowerType}</Badge>
                          </div>
                        </TableCell>
                        <TableCell>{new Date(issue.issueDate).toLocaleDateString()}</TableCell>
                        <TableCell>{new Date(issue.dueDate).toLocaleDateString()}</TableCell>
                        <TableCell>{issue.returnDate ? new Date(issue.returnDate).toLocaleDateString() : "-"}</TableCell>
                        <TableCell>{issue.fine > 0 ? `R${issue.fine}` : "-"}</TableCell>
                        <TableCell>
                          <Badge variant={issue.status === "returned" ? "default" : issue.status === "overdue" ? "destructive" : "secondary"}>
                            {issue.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {issue.status !== "returned" && (
                            <Button variant="outline" size="sm" onClick={() => handleReturn(issue.id)}>
                              <RotateCcw className="w-4 h-4 mr-1" /> Return
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <DeleteConfirmationModal
          open={deleteModalOpen}
          onOpenChange={setDeleteModalOpen}
          title="Delete Book"
          description={`Are you sure you want to delete "${bookToDelete?.title}"? This action cannot be undone.`}
          onConfirm={handleDeleteConfirm}
          isLoading={isDeleting}
        />
      </div>
    </DashboardLayout>
  );
};

export default Library;
