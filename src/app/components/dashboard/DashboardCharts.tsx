import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/app/components/ui/card';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';

interface DashboardChartsProps {
  location: string;
}

export function DashboardCharts({ location }: DashboardChartsProps) {
  const salesTrendData = [
    { month: 'Oca', sales: 45000, target: 50000 },
    { month: 'Şub', sales: 52000, target: 50000 },
    { month: 'Mar', sales: 48000, target: 50000 },
    { month: 'Nis', sales: 61000, target: 55000 },
    { month: 'May', sales: 58000, target: 55000 },
    { month: 'Haz', sales: 67000, target: 60000 },
  ];

  const categoryData = [
    { category: 'Elektronik', value: 35000 },
    { category: 'Giyim', value: 28000 },
    { category: 'Gıda', value: 42000 },
    { category: 'Kozmetik', value: 18000 },
    { category: 'Ev & Yaşam', value: 22000 },
  ];

  const pieData = [
    { name: 'Online', value: 45 },
    { name: 'Mağaza', value: 35 },
    { name: 'Bayi', value: 20 },
  ];

  const COLORS = ['#06b6d4', '#1e3a8a', '#10b981', '#f59e0b', '#ef4444'];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Sales Trend */}
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Satış Trendi</CardTitle>
          <CardDescription>Aylık satış performansı ve hedef karşılaştırması</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={salesTrendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="month" stroke="#64748b" />
              <YAxis stroke="#64748b" />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#fff',
                  border: '1px solid #e5e7eb',
                  borderRadius: '8px',
                }}
              />
              <Legend />
              <Line
                type="monotone"
                dataKey="sales"
                stroke="#1e3a8a"
                strokeWidth={3}
                name="Gerçekleşen"
                dot={{ fill: '#1e3a8a', r: 5 }}
              />
              <Line
                type="monotone"
                dataKey="target"
                stroke="#06b6d4"
                strokeWidth={2}
                strokeDasharray="5 5"
                name="Hedef"
                dot={{ fill: '#06b6d4', r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Category Performance */}
      <Card>
        <CardHeader>
          <CardTitle>Kategori Performansı</CardTitle>
          <CardDescription>Kategorilere göre satış dağılımı</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={categoryData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="category" stroke="#64748b" angle={-45} textAnchor="end" height={80} />
              <YAxis stroke="#64748b" />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#fff',
                  border: '1px solid #e5e7eb',
                  borderRadius: '8px',
                }}
              />
              <Bar dataKey="value" fill="#1e3a8a" radius={[8, 8, 0, 0]} name="Satış (₺)" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Channel Distribution */}
      <Card>
        <CardHeader>
          <CardTitle>Kanal Dağılımı</CardTitle>
          <CardDescription>Satış kanallarına göre dağılım (%)</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={pieData}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                outerRadius={100}
                fill="#8884d8"
                dataKey="value"
              >
                {pieData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: '#fff',
                  border: '1px solid #e5e7eb',
                  borderRadius: '8px',
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}
