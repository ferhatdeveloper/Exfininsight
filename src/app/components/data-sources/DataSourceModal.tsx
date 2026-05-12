import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/app/components/ui/dialog';
import { Button } from '@/app/components/ui/button';
import { Plus, Shield } from 'lucide-react';
import { DataSourceList } from './DataSourceList';
import { DataSourceForm } from './DataSourceForm';

interface DataSourceModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export type DataSource = {
  id: string;
  name: string;
  type: 'mssql' | 'postgresql' | 'api';
  erpType: 'LOGO' | 'NEBIM' | 'CUSTOM';
  location: string;
  isActive: boolean;
  companyNo?: string;
  periodNo?: string;
  host?: string;
  port?: string;
  database?: string;
};

export function DataSourceModal({ isOpen, onClose }: DataSourceModalProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingSource, setEditingSource] = useState<DataSource | null>(null);
  const [dataSources, setDataSources] = useState<DataSource[]>([
    {
      id: '1',
      name: 'LOGO Ankara',
      type: 'mssql',
      erpType: 'LOGO',
      location: 'Ankara Merkez',
      isActive: true,
      companyNo: '001',
      periodNo: '01',
      host: '10.0.1.50',
      port: '1433',
      database: 'LOGO_DB',
    },
    {
      id: '2',
      name: 'NEBIM İstanbul',
      type: 'postgresql',
      erpType: 'NEBIM',
      location: 'İstanbul Şube',
      isActive: true,
      companyNo: '002',
      periodNo: '01',
      host: '10.0.2.100',
      port: '5432',
      database: 'NEBIM_V5',
    },
    {
      id: '3',
      name: 'API Gateway',
      type: 'api',
      erpType: 'CUSTOM',
      location: 'Cloud',
      isActive: false,
    },
  ]);

  const handleAddNew = () => {
    setEditingSource(null);
    setShowForm(true);
  };

  const handleEdit = (source: DataSource) => {
    setEditingSource(source);
    setShowForm(true);
  };

  const handleDelete = (id: string) => {
    setDataSources(dataSources.filter((ds) => ds.id !== id));
  };

  const handleSave = (source: DataSource) => {
    if (editingSource) {
      setDataSources(dataSources.map((ds) => (ds.id === source.id ? source : ds)));
    } else {
      setDataSources([...dataSources, { ...source, id: Date.now().toString() }]);
    }
    setShowForm(false);
    setEditingSource(null);
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingSource(null);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span>ERP / Veri Kaynağı Yönetimi</span>
          </DialogTitle>
          <DialogDescription>
            ERP sistemlerinizi ve veri kaynaklarınızı yönetin. Bu bağlantılar Superset'te kullanılabilir.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {!showForm ? (
            <>
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Shield className="w-4 h-4" />
                  <span>Sadece kendi tenant'ınıza ait kaynakları görürsünüz</span>
                </div>
                <Button onClick={handleAddNew} className="bg-primary hover:bg-primary/90">
                  <Plus className="w-4 h-4 mr-2" />
                  Yeni Kaynak Ekle
                </Button>
              </div>

              <DataSourceList
                dataSources={dataSources}
                onEdit={handleEdit}
                onDelete={handleDelete}
              />
            </>
          ) : (
            <DataSourceForm
              source={editingSource}
              onSave={handleSave}
              onCancel={handleCancel}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
