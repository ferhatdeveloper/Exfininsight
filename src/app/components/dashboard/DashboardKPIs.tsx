import { Card, CardContent, CardHeader, CardTitle } from '@/app/components/ui/card';
import { TrendingUp, TrendingDown, DollarSign, ShoppingCart, Users, Package } from 'lucide-react';
import { useI18n } from '@/i18n';

interface DashboardKPIsProps {
  location: string;
}

export function DashboardKPIs({ location }: DashboardKPIsProps) {
  const { tf } = useI18n();
  void location;

  const kpis = [
    {
      title: tf('sheets.totalSales', 'Toplam Satış'),
      value: '2.456.789',
      change: '+12.5%',
      trend: 'up',
      icon: DollarSign,
      color: 'text-success',
    },
    {
      title: tf('sheets.orderCount', 'Sipariş Sayısı'),
      value: '1,234',
      change: '+8.2%',
      trend: 'up',
      icon: ShoppingCart,
      color: 'text-accent',
    },
    {
      title: tf('sheets.activeCustomers', 'Aktif Müşteri'),
      value: '847',
      change: '-2.4%',
      trend: 'down',
      icon: Users,
      color: 'text-destructive',
    },
    {
      title: tf('sheets.stockValue', 'Stok Değeri'),
      value: '987.654',
      change: '+5.1%',
      trend: 'up',
      icon: Package,
      color: 'text-primary',
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {kpis.map((kpi, index) => {
        const Icon = kpi.icon;
        const TrendIcon = kpi.trend === 'up' ? TrendingUp : TrendingDown;

        return (
          <Card key={index} className="hover:shadow-md transition-shadow">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm text-muted-foreground">{kpi.title}</CardTitle>
                <div className={`p-2 rounded-lg bg-slate-50 ${kpi.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl">{kpi.value}</span>
                </div>
                <div className="flex items-center gap-1 text-sm">
                  <TrendIcon
                    className={`w-4 h-4 ${
                      kpi.trend === 'up' ? 'text-success' : 'text-destructive'
                    }`}
                  />
                  <span
                    className={kpi.trend === 'up' ? 'text-success' : 'text-destructive'}
                  >
                    {kpi.change}
                  </span>
                  <span className="text-muted-foreground">
                    {tf('sheets.vsLastMonth', 'geçen aya göre')}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
