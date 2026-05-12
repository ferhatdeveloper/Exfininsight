import { useState } from 'react';
import { Button } from '@/app/components/ui/button';
import { Database } from 'lucide-react';

export function DataSourceListSimple() {
  const [count, setCount] = useState(0);

  return (
    <div className="container mx-auto p-6 space-y-4">
      <div className="flex flex-col items-center justify-center p-12 text-center">
        <Database className="w-16 h-16 mb-4 text-slate-400" />
        <h3 className="text-lg font-semibold mb-2">Veri Kaynakları</h3>
        <p className="text-slate-600 mb-6 max-w-md">
          Veri kaynakları listesi burada görünecek. Count: {count}
        </p>
        <Button onClick={() => setCount(count + 1)}>
          Test Button
        </Button>
      </div>
    </div>
  );
}
