import { useState, useEffect } from 'react';
import { Card } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Textarea } from '@/app/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/app/components/ui/dialog';
import { Badge } from '@/app/components/ui/badge';
import { BookmarkPlus, Play, Edit, Trash2, Search } from 'lucide-react';
import { ScrollArea } from '@/app/components/ui/scroll-area';
import { toast } from 'sonner';

interface SavedQuery {
  id: string;
  name: string;
  description?: string;
  query: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

interface SavedQueriesProps {
  onQuerySelect: (query: string) => void;
  currentQuery?: string;
}

export function SavedQueries({ onQuerySelect, currentQuery }: SavedQueriesProps) {
  const [savedQueries, setSavedQueries] = useState<SavedQuery[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingQuery, setEditingQuery] = useState<SavedQuery | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    query: '',
    tags: ''
  });

  useEffect(() => {
    loadSavedQueries();
  }, []);

  const loadSavedQueries = () => {
    const saved = localStorage.getItem('exfin_saved_queries');
    if (saved) {
      const parsed = JSON.parse(saved);
      setSavedQueries(parsed.map((q: any) => ({
        ...q,
        createdAt: new Date(q.createdAt),
        updatedAt: new Date(q.updatedAt)
      })));
    }
  };

  const saveQuery = () => {
    if (!formData.name || !formData.query) {
      toast.error('Name and query are required');
      return;
    }

    const query: SavedQuery = {
      id: editingQuery?.id || Date.now().toString(),
      name: formData.name,
      description: formData.description,
      query: formData.query,
      tags: formData.tags.split(',').map(t => t.trim()).filter(Boolean),
      createdAt: editingQuery?.createdAt || new Date(),
      updatedAt: new Date()
    };

    const updated = editingQuery
      ? savedQueries.map(q => q.id === editingQuery.id ? query : q)
      : [...savedQueries, query];

    setSavedQueries(updated);
    localStorage.setItem('exfin_saved_queries', JSON.stringify(updated));
    
    toast.success(editingQuery ? 'Query updated' : 'Query saved');
    setIsDialogOpen(false);
    resetForm();
  };

  const deleteQuery = (id: string) => {
    const updated = savedQueries.filter(q => q.id !== id);
    setSavedQueries(updated);
    localStorage.setItem('exfin_saved_queries', JSON.stringify(updated));
    toast.success('Query deleted');
  };

  const resetForm = () => {
    setFormData({ name: '', description: '', query: '', tags: '' });
    setEditingQuery(null);
  };

  const openSaveDialog = () => {
    setFormData({
      name: '',
      description: '',
      query: currentQuery || '',
      tags: ''
    });
    setEditingQuery(null);
    setIsDialogOpen(true);
  };

  const openEditDialog = (query: SavedQuery) => {
    setFormData({
      name: query.name,
      description: query.description || '',
      query: query.query,
      tags: query.tags.join(', ')
    });
    setEditingQuery(query);
    setIsDialogOpen(true);
  };

  const filteredQueries = savedQueries.filter(q =>
    q.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    q.description?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    q.tags.some(tag => tag.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold">Saved Queries</h3>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button size="sm" onClick={openSaveDialog}>
              <BookmarkPlus className="w-4 h-4 mr-2" />
              Save Current
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingQuery ? 'Edit Query' : 'Save Query'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label htmlFor="name">Name *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="My awesome query"
                />
              </div>
              <div>
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="What does this query do?"
                  rows={2}
                />
              </div>
              <div>
                <Label htmlFor="query">SQL Query *</Label>
                <Textarea
                  id="query"
                  value={formData.query}
                  onChange={(e) => setFormData(prev => ({ ...prev, query: e.target.value }))}
                  placeholder="SELECT * FROM..."
                  rows={6}
                  className="font-mono text-sm"
                />
              </div>
              <div>
                <Label htmlFor="tags">Tags (comma separated)</Label>
                <Input
                  id="tags"
                  value={formData.tags}
                  onChange={(e) => setFormData(prev => ({ ...prev, tags: e.target.value }))}
                  placeholder="sales, monthly, report"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={saveQuery}>
                  {editingQuery ? 'Update' : 'Save'}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="mb-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search saved queries..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      <ScrollArea className="h-[500px]">
        <div className="space-y-2">
          {filteredQueries.length === 0 ? (
            <div className="text-center text-muted-foreground py-8">
              <BookmarkPlus className="w-12 h-12 mx-auto mb-2 opacity-20" />
              <p>No saved queries yet</p>
              <p className="text-sm">Save your frequently used queries here</p>
            </div>
          ) : (
            filteredQueries.map((query) => (
              <div
                key={query.id}
                className="p-3 border rounded-lg hover:bg-accent/50 transition-colors group"
              >
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <h4 className="font-medium mb-1">{query.name}</h4>
                    {query.description && (
                      <p className="text-sm text-muted-foreground mb-2">{query.description}</p>
                    )}
                    <code className="text-xs bg-muted px-2 py-1 rounded block mb-2 overflow-hidden text-ellipsis whitespace-nowrap">
                      {query.query}
                    </code>
                    <div className="flex items-center gap-2 flex-wrap">
                      {query.tags.map(tag => (
                        <Badge key={tag} variant="secondary" className="text-xs">
                          {tag}
                        </Badge>
                      ))}
                      <span className="text-xs text-muted-foreground ml-auto">
                        {query.updatedAt.toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity ml-2">
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => onQuerySelect(query.query)}
                      title="Load query"
                    >
                      <Play className="w-4 h-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => openEditDialog(query)}
                      title="Edit query"
                    >
                      <Edit className="w-4 h-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => deleteQuery(query.id)}
                      title="Delete query"
                    >
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </Card>
  );
}
