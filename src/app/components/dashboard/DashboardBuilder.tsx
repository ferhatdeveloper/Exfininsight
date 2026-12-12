import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/components/ui/dialog';
import { Badge } from '@/app/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/components/ui/select';
import {
  Plus,
  Save,
  Edit3,
  Trash2,
  Eye,
  EyeOff,
  Grid3x3,
  Layout,
  Settings,
  BarChart3,
  LineChart,
  PieChart,
  Table as TableIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { DndContext, DragEndEvent, closestCenter } from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

interface Chart {
  id: string;
  name: string;
  type: 'bar' | 'line' | 'pie' | 'table';
  dataset_id: string;
  dataset_name: string;
}

interface DashboardTab {
  id: string;
  name: string;
  rows: DashboardRow[];
}

interface DashboardRow {
  id: string;
  height: number;
  charts: RowChart[];
}

interface RowChart {
  chart_id: string;
  width: number; // 1-12 grid system
}

export function DashboardBuilder() {
  const [dashboardName, setDashboardName] = useState('New Dashboard');
  const [tabs, setTabs] = useState<DashboardTab[]>([
    {
      id: 'tab_1',
      name: 'Tab 1',
      rows: [],
    },
  ]);
  const [activeTab, setActiveTab] = useState('tab_1');
  const [editMode, setEditMode] = useState(true);

  const [showAddChartDialog, setShowAddChartDialog] = useState(false);
  const [showAddTabDialog, setShowAddTabDialog] = useState(false);
  const [showAddRowDialog, setShowAddRowDialog] = useState(false);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);

  const [availableCharts, setAvailableCharts] = useState<Chart[]>([]);
  const [newTabName, setNewTabName] = useState('');
  const [newRowHeight, setNewRowHeight] = useState(400);

  useEffect(() => {
    loadAvailableCharts();
  }, []);

  const loadAvailableCharts = async () => {
    try {
      console.log('[DASHBOARD BUILDER] Loading available charts from localStorage...');
      
      // Load from localStorage (saved charts from Chart Builder)
      const savedCharts = localStorage.getItem('exfin-charts');
      if (savedCharts) {
        const parsed = JSON.parse(savedCharts);
        setAvailableCharts(parsed);
        console.log('[DASHBOARD BUILDER] Loaded charts:', parsed.length);
      } else {
        // Initialize with empty array
        setAvailableCharts([]);
        console.log('[DASHBOARD BUILDER] No saved charts found');
      }

      // TODO: When API is ready, call:
      // const response = await exfinApi.get('/api/v1/charts');
      // if (response.success && response.data) {
      //   setAvailableCharts(response.data);
      // }
    } catch (error) {
      console.error('Failed to load charts:', error);
      toast.error('Chartlar yüklenemedi');
    }
  };

  const getCurrentTab = () => {
    return tabs.find((t) => t.id === activeTab) || tabs[0];
  };

  const handleAddTab = () => {
    if (!newTabName.trim()) {
      toast.error('Tab adı gerekli');
      return;
    }

    const newTab: DashboardTab = {
      id: `tab_${Date.now()}`,
      name: newTabName,
      rows: [],
    };

    setTabs([...tabs, newTab]);
    setActiveTab(newTab.id);
    setNewTabName('');
    setShowAddTabDialog(false);
    toast.success('Tab eklendi');
  };

  const handleDeleteTab = (tabId: string) => {
    if (tabs.length === 1) {
      toast.error('En az 1 tab olmalı');
      return;
    }

    if (!confirm('Bu tab\'ı silmek istediğinize emin misiniz?')) {
      return;
    }

    const newTabs = tabs.filter((t) => t.id !== tabId);
    setTabs(newTabs);

    if (activeTab === tabId) {
      setActiveTab(newTabs[0].id);
    }

    toast.success('Tab silindi');
  };

  const handleAddRow = () => {
    const currentTab = getCurrentTab();

    const newRow: DashboardRow = {
      id: `row_${Date.now()}`,
      height: newRowHeight,
      charts: [],
    };

    const updatedTabs = tabs.map((tab) =>
      tab.id === currentTab.id
        ? { ...tab, rows: [...tab.rows, newRow] }
        : tab
    );

    setTabs(updatedTabs);
    setShowAddRowDialog(false);
    setNewRowHeight(400);
    toast.success('Row eklendi');
  };

  const handleDeleteRow = (rowId: string) => {
    const currentTab = getCurrentTab();

    const updatedTabs = tabs.map((tab) =>
      tab.id === currentTab.id
        ? { ...tab, rows: tab.rows.filter((r) => r.id !== rowId) }
        : tab
    );

    setTabs(updatedTabs);
    toast.success('Row silindi');
  };

  const handleAddChartToRow = (chartId: string, width: number) => {
    if (!selectedRowId) return;

    const currentTab = getCurrentTab();
    const targetRow = currentTab.rows.find((r) => r.id === selectedRowId);

    if (!targetRow) return;

    // Check if row has space
    const usedWidth = targetRow.charts.reduce((sum, c) => sum + c.width, 0);
    if (usedWidth + width > 12) {
      toast.error('Row\'da yeterli alan yok (max 12 grid)');
      return;
    }

    const newRowChart: RowChart = {
      chart_id: chartId,
      width: width,
    };

    const updatedTabs = tabs.map((tab) =>
      tab.id === currentTab.id
        ? {
            ...tab,
            rows: tab.rows.map((row) =>
              row.id === selectedRowId
                ? { ...row, charts: [...row.charts, newRowChart] }
                : row
            ),
          }
        : tab
    );

    setTabs(updatedTabs);
    setShowAddChartDialog(false);
    setSelectedRowId(null);
    toast.success('Chart eklendi');
  };

  const handleRemoveChartFromRow = (rowId: string, chartId: string) => {
    const currentTab = getCurrentTab();

    const updatedTabs = tabs.map((tab) =>
      tab.id === currentTab.id
        ? {
            ...tab,
            rows: tab.rows.map((row) =>
              row.id === rowId
                ? { ...row, charts: row.charts.filter((c) => c.chart_id !== chartId) }
                : row
            ),
          }
        : tab
    );

    setTabs(updatedTabs);
    toast.success('Chart kaldırıldı');
  };

  const handleSaveDashboard = async () => {
    try {
      const dashboardConfig = {
        id: `dashboard_${Date.now()}`,
        name: dashboardName,
        tabs: tabs,
        created_at: new Date().toISOString(),
      };

      console.log('Saving dashboard:', dashboardConfig);

      // TODO: API call
      await new Promise((resolve) => setTimeout(resolve, 500));

      toast.success('Dashboard kaydedildi');
    } catch (error) {
      console.error('Save dashboard error:', error);
      toast.error('Dashboard kaydedilemedi');
    }
  };

  const getChartIcon = (type: string) => {
    switch (type) {
      case 'bar':
        return <BarChart3 className="w-4 h-4" />;
      case 'line':
        return <LineChart className="w-4 h-4" />;
      case 'pie':
        return <PieChart className="w-4 h-4" />;
      case 'table':
        return <TableIcon className="w-4 h-4" />;
      default:
        return <BarChart3 className="w-4 h-4" />;
    }
  };

  const getChartById = (chartId: string) => {
    return availableCharts.find((c) => c.id === chartId);
  };

  const renderRow = (row: DashboardRow) => {
    const usedWidth = row.charts.reduce((sum, c) => sum + c.width, 0);
    const remainingWidth = 12 - usedWidth;

    return (
      <div
        key={row.id}
        className="border rounded-lg p-4 mb-4"
        style={{ minHeight: `${row.height}px` }}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Layout className="w-4 h-4 text-slate-600" />
            <span className="text-sm text-slate-600">
              Row Height: {row.height}px • Grid: {usedWidth}/12
            </span>
            {remainingWidth > 0 && (
              <Badge variant="outline" className="text-xs">
                {remainingWidth} grid available
              </Badge>
            )}
          </div>
          {editMode && (
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelectedRowId(row.id);
                  setShowAddChartDialog(true);
                }}
              >
                <Plus className="w-4 h-4 mr-1" />
                Add Chart
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleDeleteRow(row.id)}
                className="text-red-600"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-12 gap-4">
          {row.charts.map((rowChart) => {
            const chart = getChartById(rowChart.chart_id);
            if (!chart) return null;

            return (
              <div
                key={rowChart.chart_id}
                className={`col-span-${rowChart.width} border rounded-lg bg-white`}
                style={{ height: `${row.height - 80}px` }}
              >
                <div className="flex items-center justify-between p-3 border-b bg-slate-50">
                  <div className="flex items-center gap-2">
                    {getChartIcon(chart.type)}
                    <span className="font-medium">{chart.name}</span>
                  </div>
                  {editMode && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveChartFromRow(row.id, chart.id)}
                    >
                      <Trash2 className="w-4 h-4 text-red-600" />
                    </Button>
                  )}
                </div>
                <div className="p-4 flex items-center justify-center h-[calc(100%-50px)] text-slate-400">
                  {getChartIcon(chart.type)}
                  <span className="ml-2">Chart Preview</span>
                </div>
              </div>
            );
          })}

          {row.charts.length === 0 && (
            <div className="col-span-12 flex items-center justify-center h-full text-slate-400">
              <div className="text-center">
                <Grid3x3 className="w-12 h-12 mx-auto mb-2" />
                <p>No charts in this row</p>
                {editMode && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2"
                    onClick={() => {
                      setSelectedRowId(row.id);
                      setShowAddChartDialog(true);
                    }}
                  >
                    <Plus className="w-4 h-4 mr-1" />
                    Add Chart
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const currentTab = getCurrentTab();

  return (
    <div className="h-screen flex flex-col">
      {/* Header */}
      <div className="bg-white border-b px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Input
              value={dashboardName}
              onChange={(e) => setDashboardName(e.target.value)}
              className="font-semibold text-lg border-none shadow-none focus-visible:ring-0 w-64"
              placeholder="Dashboard Name"
            />
            <Badge variant={editMode ? 'default' : 'secondary'}>
              {editMode ? 'Edit Mode' : 'View Mode'}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setEditMode(!editMode)}
            >
              {editMode ? <EyeOff className="w-4 h-4 mr-2" /> : <Eye className="w-4 h-4 mr-2" />}
              {editMode ? 'Preview' : 'Edit'}
            </Button>
            <Button onClick={handleSaveDashboard}>
              <Save className="w-4 h-4 mr-2" />
              Save
            </Button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-slate-50 border-b px-6">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <div className="flex items-center justify-between">
            <TabsList>
              {tabs.map((tab) => (
                <TabsTrigger key={tab.id} value={tab.id} className="relative group">
                  {tab.name}
                  {editMode && tabs.length > 1 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteTab(tab.id);
                      }}
                      className="ml-2 opacity-0 group-hover:opacity-100 text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </TabsTrigger>
              ))}
            </TabsList>
            {editMode && (
              <Button variant="outline" size="sm" onClick={() => setShowAddTabDialog(true)}>
                <Plus className="w-4 h-4 mr-1" />
                Add Tab
              </Button>
            )}
          </div>
        </Tabs>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6 bg-slate-50">
        {currentTab.rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full">
            <Layout className="w-16 h-16 mb-4 text-slate-300" />
            <h3 className="text-lg font-semibold mb-2">No Rows Yet</h3>
            <p className="text-slate-600 mb-4">Start by adding a row to your dashboard</p>
            {editMode && (
              <Button onClick={() => setShowAddRowDialog(true)}>
                <Plus className="w-4 h-4 mr-2" />
                Add Row
              </Button>
            )}
          </div>
        ) : (
          <div>
            {currentTab.rows.map((row) => renderRow(row))}

            {editMode && (
              <Button
                variant="outline"
                className="w-full border-dashed"
                onClick={() => setShowAddRowDialog(true)}
              >
                <Plus className="w-4 h-4 mr-2" />
                Add Row
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Add Tab Dialog */}
      <Dialog open={showAddTabDialog} onOpenChange={setShowAddTabDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Tab</DialogTitle>
            <DialogDescription>Create a new tab for your dashboard</DialogDescription>
          </DialogHeader>
          <div>
            <Label>Tab Name</Label>
            <Input
              value={newTabName}
              onChange={(e) => setNewTabName(e.target.value)}
              placeholder="e.g., Sales Overview"
              className="mt-1"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddTabDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleAddTab}>Add Tab</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Row Dialog */}
      <Dialog open={showAddRowDialog} onOpenChange={setShowAddRowDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Row</DialogTitle>
            <DialogDescription>Define the height of the new row</DialogDescription>
          </DialogHeader>
          <div>
            <Label>Row Height (px)</Label>
            <Input
              type="number"
              value={newRowHeight}
              onChange={(e) => setNewRowHeight(parseInt(e.target.value) || 400)}
              min={200}
              max={1000}
              step={50}
              className="mt-1"
            />
            <p className="text-sm text-slate-600 mt-1">Recommended: 300-500px</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddRowDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleAddRow}>Add Row</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Chart Dialog */}
      <Dialog open={showAddChartDialog} onOpenChange={setShowAddChartDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add Chart to Row</DialogTitle>
            <DialogDescription>Select a chart and define its width (1-12 grid)</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 max-h-[60vh] overflow-y-auto">
            {availableCharts.map((chart) => (
              <Card key={chart.id} className="cursor-pointer hover:shadow-md transition-shadow">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      {getChartIcon(chart.type)}
                      <div>
                        <p className="font-medium">{chart.name}</p>
                        <p className="text-sm text-slate-600">{chart.dataset_name}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Select
                        onValueChange={(width) => handleAddChartToRow(chart.id, parseInt(width))}
                      >
                        <SelectTrigger className="w-32">
                          <SelectValue placeholder="Width" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="3">3 cols (1/4)</SelectItem>
                          <SelectItem value="4">4 cols (1/3)</SelectItem>
                          <SelectItem value="6">6 cols (1/2)</SelectItem>
                          <SelectItem value="8">8 cols (2/3)</SelectItem>
                          <SelectItem value="12">12 cols (Full)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}