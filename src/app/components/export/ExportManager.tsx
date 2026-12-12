import { useState } from 'react';
import { Card } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/app/components/ui/dialog';
import { Label } from '@/app/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { Input } from '@/app/components/ui/input';
import { Textarea } from '@/app/components/ui/textarea';
import { Switch } from '@/app/components/ui/switch';
import { Badge } from '@/app/components/ui/badge';
import { 
  FileDown, 
  FileText, 
  FileSpreadsheet, 
  FileImage, 
  Share2,
  Mail,
  Calendar,
  Copy,
  CheckCircle
} from 'lucide-react';
import { toast } from 'sonner';

export type ExportFormat = 'pdf' | 'excel' | 'csv' | 'json' | 'png' | 'pptx';

interface ExportOptions {
  format: ExportFormat;
  includeFilters: boolean;
  includeCharts: boolean;
  includeData: boolean;
  orientation?: 'portrait' | 'landscape';
  pageSize?: 'A4' | 'Letter' | 'Legal';
}

interface ScheduledExport {
  id: string;
  name: string;
  format: ExportFormat;
  frequency: 'daily' | 'weekly' | 'monthly';
  time: string;
  recipients: string[];
  enabled: boolean;
}

interface ExportManagerProps {
  dashboardId: string;
  dashboardName: string;
}

export function ExportManager({ dashboardId, dashboardName }: ExportManagerProps) {
  const [isExporting, setIsExporting] = useState(false);
  const [isShareDialogOpen, setIsShareDialogOpen] = useState(false);
  const [isScheduleDialogOpen, setIsScheduleDialogOpen] = useState(false);
  const [shareLink, setShareLink] = useState('');
  const [linkCopied, setLinkCopied] = useState(false);

  const [exportOptions, setExportOptions] = useState<ExportOptions>({
    format: 'pdf',
    includeFilters: true,
    includeCharts: true,
    includeData: true,
    orientation: 'landscape',
    pageSize: 'A4',
  });

  const [scheduleData, setScheduleData] = useState({
    name: '',
    frequency: 'daily' as const,
    time: '09:00',
    recipients: '',
  });

  const exportFormats: Array<{ value: ExportFormat; label: string; icon: React.ReactNode }> = [
    { value: 'pdf', label: 'PDF Document', icon: <FileText className="w-4 h-4" /> },
    { value: 'excel', label: 'Excel Workbook', icon: <FileSpreadsheet className="w-4 h-4" /> },
    { value: 'csv', label: 'CSV File', icon: <FileText className="w-4 h-4" /> },
    { value: 'json', label: 'JSON Data', icon: <FileText className="w-4 h-4" /> },
    { value: 'png', label: 'PNG Image', icon: <FileImage className="w-4 h-4" /> },
    { value: 'pptx', label: 'PowerPoint', icon: <FileText className="w-4 h-4" /> },
  ];

  const handleExport = async () => {
    setIsExporting(true);
    try {
      // Simulate export
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // In production, call export API
      const response = await fetch('/api/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dashboardId,
          ...exportOptions,
        }),
      });

      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${dashboardName}.${exportOptions.format}`;
        a.click();
        
        toast.success('Export completed successfully');
      }
    } catch (error) {
      toast.error('Export failed');
    } finally {
      setIsExporting(false);
    }
  };

  const generateShareLink = () => {
    const link = `${window.location.origin}/shared/${dashboardId}/${Date.now()}`;
    setShareLink(link);
  };

  const copyShareLink = () => {
    navigator.clipboard.writeText(shareLink);
    setLinkCopied(true);
    toast.success('Link copied to clipboard');
    setTimeout(() => setLinkCopied(false), 2000);
  };

  const scheduleExport = async () => {
    try {
      const recipients = scheduleData.recipients.split(',').map(r => r.trim());
      
      // Call API to schedule export
      const response = await fetch('/api/export/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dashboardId,
          name: scheduleData.name,
          format: exportOptions.format,
          frequency: scheduleData.frequency,
          time: scheduleData.time,
          recipients,
        }),
      });

      if (response.ok) {
        toast.success('Export scheduled successfully');
        setIsScheduleDialogOpen(false);
      }
    } catch (error) {
      toast.error('Failed to schedule export');
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="space-y-4">
          <div>
            <h3 className="font-semibold mb-2">Export Dashboard</h3>
            <p className="text-sm text-muted-foreground">
              Download your dashboard in various formats
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <Label>Format</Label>
              <Select
                value={exportOptions.format}
                onValueChange={(value: ExportFormat) =>
                  setExportOptions(prev => ({ ...prev, format: value }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {exportFormats.map(format => (
                    <SelectItem key={format.value} value={format.value}>
                      <div className="flex items-center gap-2">
                        {format.icon}
                        {format.label}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {exportOptions.format === 'pdf' && (
              <>
                <div>
                  <Label>Orientation</Label>
                  <Select
                    value={exportOptions.orientation}
                    onValueChange={(value: 'portrait' | 'landscape') =>
                      setExportOptions(prev => ({ ...prev, orientation: value }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="portrait">Portrait</SelectItem>
                      <SelectItem value="landscape">Landscape</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>Page Size</Label>
                  <Select
                    value={exportOptions.pageSize}
                    onValueChange={(value: 'A4' | 'Letter' | 'Legal') =>
                      setExportOptions(prev => ({ ...prev, pageSize: value }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="A4">A4</SelectItem>
                      <SelectItem value="Letter">Letter</SelectItem>
                      <SelectItem value="Legal">Legal</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Include Filters</Label>
                <Switch
                  checked={exportOptions.includeFilters}
                  onCheckedChange={(checked) =>
                    setExportOptions(prev => ({ ...prev, includeFilters: checked }))
                  }
                />
              </div>

              <div className="flex items-center justify-between">
                <Label>Include Charts</Label>
                <Switch
                  checked={exportOptions.includeCharts}
                  onCheckedChange={(checked) =>
                    setExportOptions(prev => ({ ...prev, includeCharts: checked }))
                  }
                />
              </div>

              <div className="flex items-center justify-between">
                <Label>Include Data</Label>
                <Switch
                  checked={exportOptions.includeData}
                  onCheckedChange={(checked) =>
                    setExportOptions(prev => ({ ...prev, includeData: checked }))
                  }
                />
              </div>
            </div>
          </div>

          <div className="flex gap-2">
            <Button 
              onClick={handleExport} 
              disabled={isExporting}
              className="flex-1"
            >
              <FileDown className="w-4 h-4 mr-2" />
              {isExporting ? 'Exporting...' : 'Export Now'}
            </Button>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-4">
        <Dialog open={isShareDialogOpen} onOpenChange={setIsShareDialogOpen}>
          <DialogTrigger asChild>
            <Card className="p-4 cursor-pointer hover:shadow-md transition-shadow" onClick={generateShareLink}>
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <Share2 className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h4 className="font-medium">Share Link</h4>
                  <p className="text-sm text-muted-foreground">Create shareable link</p>
                </div>
              </div>
            </Card>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Share Dashboard</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label>Share Link</Label>
                <div className="flex gap-2 mt-2">
                  <Input value={shareLink} readOnly />
                  <Button onClick={copyShareLink} variant="outline">
                    {linkCopied ? <CheckCircle className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </Button>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <Label>Password Protection</Label>
                <Switch />
              </div>

              <div className="flex items-center justify-between">
                <Label>Expiration</Label>
                <Select defaultValue="never">
                  <SelectTrigger className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1hour">1 hour</SelectItem>
                    <SelectItem value="24hours">24 hours</SelectItem>
                    <SelectItem value="7days">7 days</SelectItem>
                    <SelectItem value="never">Never</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={isScheduleDialogOpen} onOpenChange={setIsScheduleDialogOpen}>
          <DialogTrigger asChild>
            <Card className="p-4 cursor-pointer hover:shadow-md transition-shadow">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <Calendar className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h4 className="font-medium">Schedule Export</h4>
                  <p className="text-sm text-muted-foreground">Automated reports</p>
                </div>
              </div>
            </Card>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Schedule Export</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label>Schedule Name</Label>
                <Input
                  value={scheduleData.name}
                  onChange={(e) => setScheduleData(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="Weekly Sales Report"
                />
              </div>

              <div>
                <Label>Frequency</Label>
                <Select
                  value={scheduleData.frequency}
                  onValueChange={(value: any) =>
                    setScheduleData(prev => ({ ...prev, frequency: value }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Time</Label>
                <Input
                  type="time"
                  value={scheduleData.time}
                  onChange={(e) => setScheduleData(prev => ({ ...prev, time: e.target.value }))}
                />
              </div>

              <div>
                <Label>Recipients (comma separated)</Label>
                <Textarea
                  value={scheduleData.recipients}
                  onChange={(e) => setScheduleData(prev => ({ ...prev, recipients: e.target.value }))}
                  placeholder="email1@example.com, email2@example.com"
                  rows={3}
                />
              </div>

              <Button onClick={scheduleExport} className="w-full">
                <Mail className="w-4 h-4 mr-2" />
                Schedule Export
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
