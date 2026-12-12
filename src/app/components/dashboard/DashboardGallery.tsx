import { useState } from 'react';
import { Dashboard } from '@/types/dashboard';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Badge } from '@/app/components/ui/badge';
import { 
  Search, 
  Star, 
  Clock, 
  BarChart3, 
  MoreVertical,
  Plus,
  Folder,
  Trash2,
  Edit,
  Copy,
  Share2,
  Sparkles
} from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/app/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { loadDemoData, isDemoDataLoaded } from '@/data/demo-data-loader';
import { toast } from 'sonner';

interface DashboardGalleryProps {
  dashboards: Dashboard[];
  onSelectDashboard: (dashboard: Dashboard) => void;
  onCreateNew: () => void;
  onDeleteDashboard: (dashboardId: string) => void;
  onToggleFavorite: (dashboardId: string) => void;
  onDuplicateDashboard: (dashboardId: string) => void;
  onRefresh?: () => void;
}

export function DashboardGallery({
  dashboards,
  onSelectDashboard,
  onCreateNew,
  onDeleteDashboard,
  onToggleFavorite,
  onDuplicateDashboard,
  onRefresh
}: DashboardGalleryProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'name' | 'favorite'>('recent');

  const filteredDashboards = dashboards
    .filter(d => {
      const matchesSearch = d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                           d.description.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = filterCategory === 'all' || d.category === filterCategory;
      return matchesSearch && matchesCategory;
    })
    .sort((a, b) => {
      if (sortBy === 'favorite') {
        return (b.isFavorite ? 1 : 0) - (a.isFavorite ? 1 : 0);
      }
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      }
      return b.updatedAt.getTime() - a.updatedAt.getTime();
    });

  const categoryColors: Record<string, string> = {
    sales: 'bg-blue-100 text-blue-700',
    inventory: 'bg-purple-100 text-purple-700',
    finance: 'bg-green-100 text-green-700',
    customer: 'bg-orange-100 text-orange-700',
    custom: 'bg-slate-100 text-slate-700',
  };

  const categoryLabels: Record<string, string> = {
    sales: 'Satış',
    inventory: 'Stok',
    finance: 'Finans',
    customer: 'Müşteri',
    custom: 'Özel',
  };

  const handleLoadDemoData = () => {
    const count = loadDemoData();
    if (count > 0) {
      toast.success(`${count} demo dashboard yüklendi! 🎉`, {
        description: 'LOGO ERP, NEBIM V3, Finans ve Stok analiz panelleri eklendi.'
      });
      // Trigger refresh to show new dashboards
      onRefresh?.();
      // Force reload from localStorage
      window.location.reload();
    } else {
      toast.info('Demo veriler zaten yüklenmiş', {
        description: 'Tüm demo dashboardlar mevcut.'
      });
    }
  };

  const hasDemoData = isDemoDataLoaded();

  return (
    <div className="flex flex-col h-full bg-slate-50">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Dashboard'larım</h1>
            <p className="text-sm text-slate-500 mt-1">
              {dashboards.length} dashboard • {dashboards.filter(d => d.isFavorite).length} favori
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!hasDemoData && (
              <Button 
                onClick={handleLoadDemoData} 
                variant="outline"
                className="gap-2 bg-gradient-to-r from-purple-50 to-blue-50 border-purple-200 hover:border-purple-300"
              >
                <Sparkles className="w-4 h-4 text-purple-600" />
                <span className="bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent font-semibold">
                  Demo Verileri Yükle
                </span>
              </Button>
            )}
            <Button onClick={onCreateNew} className="gap-2">
              <Plus className="w-4 h-4" />
              Yeni Dashboard
            </Button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex items-center gap-3">
          <div className="flex-1 max-w-md relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              placeholder="Dashboard ara..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          <Select value={filterCategory} onValueChange={setFilterCategory}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tüm Kategoriler</SelectItem>
              <SelectItem value="sales">Satış</SelectItem>
              <SelectItem value="inventory">Stok</SelectItem>
              <SelectItem value="finance">Finans</SelectItem>
              <SelectItem value="customer">Müşteri</SelectItem>
              <SelectItem value="custom">Özel</SelectItem>
            </SelectContent>
          </Select>

          <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="recent">Son Güncelleme</SelectItem>
              <SelectItem value="name">İsim</SelectItem>
              <SelectItem value="favorite">Favoriler</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Dashboard Grid */}
      <div className="flex-1 overflow-auto p-6">
        {filteredDashboards.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full">
            <Folder className="w-16 h-16 text-slate-300 mb-4" />
            <h3 className="text-lg font-semibold text-slate-900 mb-2">Dashboard bulunamadı</h3>
            <p className="text-slate-500 mb-4">Yeni bir dashboard oluşturun veya arama kriterlerinizi değiştirin</p>
            <Button onClick={onCreateNew} variant="outline" className="gap-2">
              <Plus className="w-4 h-4" />
              Yeni Dashboard Oluştur
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredDashboards.map((dashboard) => (
              <div
                key={dashboard.id}
                className="bg-white rounded-lg border border-slate-200 hover:border-slate-300 hover:shadow-lg transition-all cursor-pointer group"
              >
                {/* Thumbnail */}
                <div 
                  onClick={() => onSelectDashboard(dashboard)}
                  className="relative h-40 bg-gradient-to-br from-slate-100 to-slate-200 rounded-t-lg overflow-hidden"
                >
                  {dashboard.thumbnail ? (
                    <img src={dashboard.thumbnail} alt={dashboard.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="flex items-center justify-center h-full">
                      <BarChart3 className="w-12 h-12 text-slate-400" />
                    </div>
                  )}
                  
                  {/* Favorite Badge */}
                  {dashboard.isFavorite && (
                    <div className="absolute top-2 right-2">
                      <Star className="w-5 h-5 fill-yellow-400 text-yellow-400" />
                    </div>
                  )}
                </div>

                {/* Content */}
                <div className="p-4">
                  <div className="flex items-start justify-between mb-2">
                    <h3 
                      onClick={() => onSelectDashboard(dashboard)}
                      className="font-semibold text-slate-900 line-clamp-1 flex-1 hover:text-blue-600"
                    >
                      {dashboard.name}
                    </h3>
                    
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0 opacity-0 group-hover:opacity-100">
                          <MoreVertical className="w-4 h-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => onSelectDashboard(dashboard)}>
                          <Edit className="w-4 h-4 mr-2" />
                          Düzenle
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onToggleFavorite(dashboard.id)}>
                          <Star className={`w-4 h-4 mr-2 ${dashboard.isFavorite ? 'fill-yellow-400' : ''}`} />
                          {dashboard.isFavorite ? 'Favoriden Çıkar' : 'Favorilere Ekle'}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onDuplicateDashboard(dashboard.id)}>
                          <Copy className="w-4 h-4 mr-2" />
                          Kopyala
                        </DropdownMenuItem>
                        <DropdownMenuItem>
                          <Share2 className="w-4 h-4 mr-2" />
                          Paylaş
                        </DropdownMenuItem>
                        <DropdownMenuItem 
                          onClick={() => onDeleteDashboard(dashboard.id)}
                          className="text-destructive"
                        >
                          <Trash2 className="w-4 h-4 mr-2" />
                          Sil
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  <p className="text-xs text-slate-500 mb-3 line-clamp-2">
                    {dashboard.description}
                  </p>

                  <div className="flex items-center justify-between">
                    <Badge className={`text-xs ${categoryColors[dashboard.category]}`}>
                      {categoryLabels[dashboard.category]}
                    </Badge>
                    
                    <div className="flex items-center gap-1 text-xs text-slate-400">
                      <Clock className="w-3 h-3" />
                      {formatDate(dashboard.updatedAt)}
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>{dashboard.charts.length} widget</span>
                      <span>{dashboard.dataSource}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function formatDate(date: Date): string {
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  
  if (days === 0) return 'Bugün';
  if (days === 1) return 'Dün';
  if (days < 7) return `${days} gün önce`;
  if (days < 30) return `${Math.floor(days / 7)} hafta önce`;
  
  return date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}