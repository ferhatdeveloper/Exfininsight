import { Card } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Badge } from '@/app/components/ui/badge';
import { FileText, Copy } from 'lucide-react';
import { ScrollArea } from '@/app/components/ui/scroll-area';
import { toast } from 'sonner';

interface QueryTemplate {
  id: string;
  name: string;
  description: string;
  category: 'sales' | 'inventory' | 'finance' | 'customer' | 'general';
  query: string;
  tags: string[];
}

const QUERY_TEMPLATES: QueryTemplate[] = [
  {
    id: '1',
    name: 'Daily Sales Summary',
    description: 'Get total sales amount and count by date',
    category: 'sales',
    query: `SELECT 
  DATE(order_date) as sale_date,
  COUNT(*) as order_count,
  SUM(total_amount) as total_sales,
  AVG(total_amount) as avg_order_value
FROM sales_orders
WHERE order_date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
GROUP BY DATE(order_date)
ORDER BY sale_date DESC;`,
    tags: ['sales', 'daily', 'summary']
  },
  {
    id: '2',
    name: 'Top Products',
    description: 'Find best-selling products by quantity',
    category: 'sales',
    query: `SELECT 
  p.product_name,
  SUM(oi.quantity) as total_quantity,
  SUM(oi.quantity * oi.unit_price) as total_revenue
FROM order_items oi
JOIN products p ON oi.product_id = p.id
WHERE oi.order_date >= DATE_SUB(CURDATE(), INTERVAL 90 DAY)
GROUP BY p.product_name
ORDER BY total_quantity DESC
LIMIT 10;`,
    tags: ['products', 'top', 'sales']
  },
  {
    id: '3',
    name: 'Low Stock Alert',
    description: 'Products below minimum stock level',
    category: 'inventory',
    query: `SELECT 
  product_code,
  product_name,
  current_stock,
  minimum_stock,
  (minimum_stock - current_stock) as shortage
FROM products
WHERE current_stock < minimum_stock
ORDER BY shortage DESC;`,
    tags: ['inventory', 'stock', 'alert']
  },
  {
    id: '4',
    name: 'Customer Lifetime Value',
    description: 'Calculate total value per customer',
    category: 'customer',
    query: `SELECT 
  c.customer_name,
  c.customer_code,
  COUNT(DISTINCT o.order_id) as total_orders,
  SUM(o.total_amount) as lifetime_value,
  AVG(o.total_amount) as avg_order_value,
  MAX(o.order_date) as last_order_date
FROM customers c
LEFT JOIN sales_orders o ON c.id = o.customer_id
GROUP BY c.customer_name, c.customer_code
HAVING lifetime_value > 0
ORDER BY lifetime_value DESC
LIMIT 20;`,
    tags: ['customer', 'ltv', 'analysis']
  },
  {
    id: '5',
    name: 'Monthly Revenue Trend',
    description: 'Revenue comparison by month',
    category: 'finance',
    query: `SELECT 
  DATE_FORMAT(order_date, '%Y-%m') as month,
  SUM(total_amount) as revenue,
  COUNT(*) as order_count,
  SUM(total_amount) / COUNT(*) as avg_order_value
FROM sales_orders
WHERE order_date >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
GROUP BY DATE_FORMAT(order_date, '%Y-%m')
ORDER BY month DESC;`,
    tags: ['finance', 'revenue', 'monthly']
  },
  {
    id: '6',
    name: 'Payment Method Analysis',
    description: 'Sales breakdown by payment method',
    category: 'finance',
    query: `SELECT 
  payment_method,
  COUNT(*) as transaction_count,
  SUM(amount) as total_amount,
  AVG(amount) as avg_transaction,
  SUM(amount) / (SELECT SUM(amount) FROM payments) * 100 as percentage
FROM payments
WHERE payment_date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
GROUP BY payment_method
ORDER BY total_amount DESC;`,
    tags: ['payments', 'analysis', 'methods']
  },
  {
    id: '7',
    name: 'Inventory Turnover',
    description: 'Calculate inventory turnover ratio',
    category: 'inventory',
    query: `SELECT 
  p.product_name,
  p.current_stock,
  COALESCE(SUM(oi.quantity), 0) as units_sold,
  CASE 
    WHEN p.current_stock > 0 
    THEN ROUND(COALESCE(SUM(oi.quantity), 0) / p.current_stock, 2)
    ELSE 0 
  END as turnover_ratio
FROM products p
LEFT JOIN order_items oi ON p.id = oi.product_id 
  AND oi.order_date >= DATE_SUB(CURDATE(), INTERVAL 90 DAY)
GROUP BY p.product_name, p.current_stock
HAVING current_stock > 0
ORDER BY turnover_ratio DESC;`,
    tags: ['inventory', 'turnover', 'analysis']
  },
  {
    id: '8',
    name: 'Customer Segmentation',
    description: 'RFM analysis for customer segmentation',
    category: 'customer',
    query: `SELECT 
  c.customer_name,
  DATEDIFF(CURDATE(), MAX(o.order_date)) as recency_days,
  COUNT(o.order_id) as frequency,
  SUM(o.total_amount) as monetary,
  CASE
    WHEN DATEDIFF(CURDATE(), MAX(o.order_date)) <= 30 THEN 'Active'
    WHEN DATEDIFF(CURDATE(), MAX(o.order_date)) <= 90 THEN 'At Risk'
    ELSE 'Churned'
  END as segment
FROM customers c
LEFT JOIN sales_orders o ON c.id = o.customer_id
GROUP BY c.customer_name
ORDER BY monetary DESC;`,
    tags: ['customer', 'segmentation', 'rfm']
  },
  {
    id: '9',
    name: 'Profit Margin Analysis',
    description: 'Calculate profit margins by product',
    category: 'finance',
    query: `SELECT 
  p.product_name,
  SUM(oi.quantity) as units_sold,
  SUM(oi.quantity * oi.unit_price) as revenue,
  SUM(oi.quantity * p.cost_price) as cost,
  SUM(oi.quantity * (oi.unit_price - p.cost_price)) as profit,
  ROUND(SUM(oi.quantity * (oi.unit_price - p.cost_price)) / 
    NULLIF(SUM(oi.quantity * oi.unit_price), 0) * 100, 2) as margin_percent
FROM order_items oi
JOIN products p ON oi.product_id = p.id
WHERE oi.order_date >= DATE_SUB(CURDATE(), INTERVAL 90 DAY)
GROUP BY p.product_name
HAVING units_sold > 0
ORDER BY profit DESC;`,
    tags: ['profit', 'margin', 'analysis']
  },
  {
    id: '10',
    name: 'Abandoned Carts',
    description: 'Find carts not converted to orders',
    category: 'sales',
    query: `SELECT 
  c.id as cart_id,
  c.customer_id,
  cu.customer_name,
  c.created_at,
  COUNT(ci.id) as item_count,
  SUM(ci.quantity * ci.unit_price) as cart_value,
  DATEDIFF(CURDATE(), c.created_at) as days_abandoned
FROM carts c
JOIN customers cu ON c.customer_id = cu.id
LEFT JOIN cart_items ci ON c.id = ci.cart_id
LEFT JOIN sales_orders o ON c.id = o.cart_id
WHERE o.id IS NULL 
  AND c.created_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
GROUP BY c.id, c.customer_id, cu.customer_name, c.created_at
HAVING cart_value > 0
ORDER BY cart_value DESC;`,
    tags: ['abandoned', 'carts', 'conversion']
  }
];

interface QueryTemplatesProps {
  onTemplateSelect: (query: string) => void;
}

export function QueryTemplates({ onTemplateSelect }: QueryTemplatesProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const categories = [
    { value: 'all', label: 'All Templates', count: QUERY_TEMPLATES.length },
    { value: 'sales', label: 'Sales', count: QUERY_TEMPLATES.filter(t => t.category === 'sales').length },
    { value: 'inventory', label: 'Inventory', count: QUERY_TEMPLATES.filter(t => t.category === 'inventory').length },
    { value: 'finance', label: 'Finance', count: QUERY_TEMPLATES.filter(t => t.category === 'finance').length },
    { value: 'customer', label: 'Customer', count: QUERY_TEMPLATES.filter(t => t.category === 'customer').length },
  ];

  const filteredTemplates = selectedCategory === 'all'
    ? QUERY_TEMPLATES
    : QUERY_TEMPLATES.filter(t => t.category === selectedCategory);

  const copyToClipboard = (query: string) => {
    navigator.clipboard.writeText(query);
    toast.success('Query copied to clipboard');
  };

  return (
    <Card className="p-4">
      <div className="mb-4">
        <h3 className="font-semibold mb-2">Query Templates</h3>
        <p className="text-sm text-muted-foreground">
          Pre-built queries for common analysis tasks
        </p>
      </div>

      <div className="flex gap-2 mb-4 flex-wrap">
        {categories.map(cat => (
          <Button
            key={cat.value}
            size="sm"
            variant={selectedCategory === cat.value ? 'default' : 'outline'}
            onClick={() => setSelectedCategory(cat.value)}
          >
            {cat.label} ({cat.count})
          </Button>
        ))}
      </div>

      <ScrollArea className="h-[600px]">
        <div className="space-y-3">
          {filteredTemplates.map((template) => (
            <Card key={template.id} className="p-4 hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <FileText className="w-4 h-4 text-primary" />
                    <h4 className="font-medium">{template.name}</h4>
                    <Badge variant="secondary" className="text-xs">
                      {template.category}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground mb-3">{template.description}</p>
                </div>
              </div>

              <div className="bg-muted p-3 rounded-lg mb-3">
                <pre className="text-xs overflow-x-auto">
                  <code>{template.query}</code>
                </pre>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex gap-1 flex-wrap">
                  {template.tags.map(tag => (
                    <Badge key={tag} variant="outline" className="text-xs">
                      {tag}
                    </Badge>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => copyToClipboard(template.query)}
                  >
                    <Copy className="w-3 h-3 mr-1" />
                    Copy
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => onTemplateSelect(template.query)}
                  >
                    Use Template
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </ScrollArea>
    </Card>
  );
}
