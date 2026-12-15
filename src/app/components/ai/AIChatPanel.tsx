import { useState, useRef, useEffect } from 'react';
import { Button } from '@/app/components/ui/button';
import { Textarea } from '@/app/components/ui/textarea';
import { Card, CardContent } from '@/app/components/ui/card';
import { Badge } from '@/app/components/ui/badge';
import { ScrollArea } from '@/app/components/ui/scroll-area';
import { 
  Send, 
  Bot, 
  User, 
  Sparkles, 
  Code, 
  TrendingUp,
  Copy,
  Check,
  Globe,
  X,
  BarChart3,
  PieChart,
  Activity,
  AlertCircle,
  Database,
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import * as catalog from '@/i18n/catalog';
import { exfinApi } from '@/lib/exfin-api';
import { toast } from 'sonner';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sql?: string;
  insights?: {
    summary: string;
    keyFindings: string[];
    recommendations: string[];
  };
  timestamp: Date;
}

interface AIChatPanelProps {
  isOpen: boolean;
  onClose: () => void;
  report?: any;
  reportData?: {
    columns: string[];
    rows: any[];
    rowCount: number;
    executionTime: number;
  };
  /** Açılışta input’a yazılacak istek (örn. SQL’e alan ekle) */
  initialPrompt?: string;
  /** AI’nin ürettiği SQL’i rapora uygula */
  onApplySql?: (sql: string) => void;
}

export function AIChatPanel({
  isOpen,
  onClose,
  report,
  reportData,
  initialPrompt,
  onApplySql,
}: AIChatPanelProps) {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content: 'Merhaba! EXFIN Insight AI asistanınızım. Size nasıl yardımcı olabilirim? Raporlar hakkında soru sorabilir, SQL sorgusu oluşturmamı isteyebilir veya verileri analiz etmemi sağlayabilirsiniz.',
      timestamp: new Date()
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [language, setLanguage] = useState('tr');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savingPoolId, setSavingPoolId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Initialize with report context if provided
  useEffect(() => {
    if (!isOpen) return;
    if (initialPrompt) {
      setInput(initialPrompt);
      setMessages([
        {
          id: '1',
          role: 'assistant',
          content:
            language === 'tr'
              ? 'SQL’e alan eklemek için isteğinizi gönderin. Önerilen SELECT’i uygulayabilirsiniz.'
              : 'Send your request to add fields to the SQL. You can apply the suggested SELECT.',
          timestamp: new Date(),
        },
      ]);
      return;
    }
    if (report && reportData) {
      const analysis = generateReportAnalysis(report, reportData, language);
      setMessages([
        {
          id: '1',
          role: 'assistant',
          content: analysis.content,
          insights: analysis.insights,
          timestamp: new Date(),
        },
      ]);
    } else {
      setMessages([
        {
          id: '1',
          role: 'assistant',
          content: getWelcomeMessage(language),
          timestamp: new Date(),
        },
      ]);
    }
  }, [report, reportData, isOpen, language, initialPrompt]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim()) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    // Simulate AI response
    setTimeout(() => {
      const aiResponse = generateAIResponse(input, language);
      setMessages(prev => [...prev, aiResponse]);
      setIsLoading(false);
    }, 1500);
  };

  const generateAIResponse = (query: string, lang: string): Message => {
    const lowerQuery = query.toLowerCase();

    if (
      lowerQuery.includes('alan ekle') ||
      lowerQuery.includes('ek alan') ||
      lowerQuery.includes('kolon') ||
      lowerQuery.includes('add field') ||
      lowerQuery.includes('select')
    ) {
      const sqlMatch = query.match(/```sql([\s\S]*?)```/i) || query.match(/(SELECT[\s\S]+)/i);
      const baseSql = sqlMatch ? sqlMatch[1].trim() : '';
      const fromIdx = baseSql.search(/\bFROM\b/i);
      let suggested = baseSql;
      if (fromIdx > 0) {
        suggested =
          baseSql.slice(0, fromIdx) +
          ', CAST(NULL AS NVARCHAR(50)) AS [EkAlan] ' +
          baseSql.slice(fromIdx);
      } else if (baseSql) {
        suggested = baseSql;
      } else {
        suggested = `SELECT TOP 100
  C.CODE AS Kod,
  C.DEFINITION_ AS Ad,
  CAST(NULL AS NVARCHAR(50)) AS [EkAlan]
FROM LG_001_CLCARD C
WHERE C.ACTIVE = 0`;
      }
      return {
        id: Date.now().toString(),
        role: 'assistant',
        content:
          lang === 'tr'
            ? 'SELECT listesine örnek ek alan ekledim. İfadeyi ihtiyacınıza göre düzenleyip «SQL uygula» ile editöre alın.'
            : 'Added a sample field to the SELECT list. Adjust the expression and apply to the editor.',
        sql: suggested,
        timestamp: new Date(),
      };
    }

    // Satış sorguları
    if (lowerQuery.includes('satış') || lowerQuery.includes('sales') || lowerQuery.includes('مبيعات')) {
      return {
        id: Date.now().toString(),
        role: 'assistant',
        content: getTranslation(lang, 'sales_response'),
        sql: `SELECT 
  C.CODE as MusteriKodu,
  C.DEFINITION_ as MusteriAdi,
  SUM(I.NETTOTAL) as ToplamSatis,
  COUNT(I.LOGICALREF) as FaturaAdedi,
  AVG(I.NETTOTAL) as OrtalamaSatis
FROM LG_001_2025_INVOICE I
INNER JOIN LG_001_2025_CLCARD C ON I.CLIENTREF = C.LOGICALREF
WHERE I.TRCODE IN (7, 8, 9)
  AND I.DATE_ >= '2025-01-01'
  AND I.DATE_ < '2025-02-01'
GROUP BY C.CODE, C.DEFINITION_
ORDER BY ToplamSatis DESC`,
        timestamp: new Date()
      };
    }

    // Stok sorguları
    if (lowerQuery.includes('stok') || lowerQuery.includes('inventory') || lowerQuery.includes('مخزون')) {
      return {
        id: Date.now().toString(),
        role: 'assistant',
        content: getTranslation(lang, 'inventory_response'),
        sql: `SELECT 
  I.CODE as StokKodu,
  I.NAME as StokAdi,
  S.ONHAND as ElMiktari,
  S.RESERVED as Rezerve,
  S.ONHAND - S.RESERVED as KullanilabilirMiktar,
  I.MINLEVEL as MinimumSeviye
FROM LV_001_2025_STINVTOT S
INNER JOIN LG_001_ITEMS I ON S.STOCKREF = I.LOGICALREF
WHERE S.ONHAND < I.MINLEVEL AND I.MINLEVEL > 0
ORDER BY (I.MINLEVEL - S.ONHAND) DESC`,
        timestamp: new Date()
      };
    }

    // Cari sorguları
    if (lowerQuery.includes('cari') || lowerQuery.includes('customer') || lowerQuery.includes('عميل')) {
      return {
        id: Date.now().toString(),
        role: 'assistant',
        content: getTranslation(lang, 'customer_response'),
        sql: `SELECT 
  C.CODE as CariKodu,
  C.DEFINITION_ as CariAdi,
  SUM(CASE WHEN CL.SIGN = 0 THEN CL.DEBIT ELSE 0 END) as ToplamBorc,
  SUM(CASE WHEN CL.SIGN = 1 THEN CL.CREDIT ELSE 0 END) as ToplamAlacak,
  SUM(CL.DEBIT - CL.CREDIT) as Bakiye
FROM LG_001_2025_CLCARD C
LEFT JOIN LG_001_2025_CLFLINE CL ON C.LOGICALREF = CL.CLIENTREF
GROUP BY C.CODE, C.DEFINITION_
HAVING SUM(CL.DEBIT - CL.CREDIT) <> 0
ORDER BY Bakiye DESC`,
        timestamp: new Date()
      };
    }

    // Default response
    return {
      id: Date.now().toString(),
      role: 'assistant',
      content: getTranslation(lang, 'default_response'),
      timestamp: new Date()
    };
  };

  const getTranslation = (lang: string, key: string): string => {
    const translations: Record<string, Record<string, string>> = {
      tr: {
        sales_response: 'Ocak ayı satış analizi için SQL sorgusunu oluşturdum. Bu sorgu müşteri bazında toplam satışları, fatura sayısını ve ortalama satış tutarını gösterecektir. Sorguyu çalıştırmak ister misiniz?',
        inventory_response: 'Kritik stok seviyesi raporunu hazırladım. Bu sorgu minimum seviyenin altındaki ürünleri listeler ve eksik miktarları gösterir. Acil sipariş verilmesi gereken ürünleri görebilirsiniz.',
        customer_response: 'Cari hesap bakiye raporunu oluşturdum. Bu sorgu tüm cari hesapların borç, alacak ve bakiye durumlarını gösterir. Bakiyesi sıfır olmayan cariler listelenir.',
        default_response: 'Sorunuzu anlıyorum. Size nasıl yardımcı olabilirim? Satış, stok veya cari hesap raporları hakkında sorular sorabilirsiniz.'
      },
      en: {
        sales_response: 'I created the SQL query for January sales analysis. This query will show total sales, invoice count, and average sales per customer. Would you like to run it?',
        inventory_response: 'Critical inventory level report is ready. This query lists products below minimum level and shows shortage quantities. You can see which products need urgent ordering.',
        customer_response: 'Customer account balance report created. This query shows debit, credit, and balance for all customers. Only non-zero balances are listed.',
        default_response: 'I understand your question. How can I help you? You can ask about sales, inventory, or customer account reports.'
      },
      ar: {
        sales_response: 'لقد قمت بإنشاء استعلام SQL لتحليل مبيعات يناير. سيعرض هذا الاستعلام إجمالي المبيعات وعدد الفواتير ومتوسط المبيعات لكل عميل. هل تريد تشغيله؟',
        inventory_response: 'تقرير مستوى المخزون الحرج جاهز. يسرد هذا الاستعلام المنتجات التي تقل عن الحد الأدنى ويظهر كميات النقص. يمكنك رؤية المنتجات التي تحتاج إلى طلب عاجل.',
        customer_response: 'تم إنشاء تقرير رصيد حساب العميل. يعرض هذا الاستعلام المدين والدائن والرصيد لجميع العملاء. يتم سرد الأرصدة غير الصفرية فقط.',
        default_response: 'أفهم سؤالك. كيف يمكنني مساعدتك؟ يمكنك السؤال عن تقارير المبيعات أو المخزون أو حسابات العملاء.'
      },
      'ku-sorani': {
        sales_response: 'من داواکاری SQL بۆ شیکاریی فرۆشتنی کانوونی دووەم دروستکرد. ئەم داواکاریە کۆی فرۆشتن، ژمارەی وەسڵ و تێکڕای فرۆشتن بۆ هەر کڕیارێک پیشان دەدات.',
        inventory_response: 'ڕاپۆرتی ئاستی کۆگای گرنگ ئامادەیە. ئەم داواکاریە بەرهەمەکان لە ژێر کەمترین ئاست لیست دەکات و بڕی کەم پیشان دەدات.',
        customer_response: 'ڕاپۆرتی باڵانسی هەژماری کڕیار دروستکرا. ئەم داواکاریە قەرز، قەرزار و باڵانس بۆ هەموو کڕیاران پیشان دەدات.',
        default_response: 'پرسیارەکەت تێدەگەم. چۆن دەتوانم یارمەتیت بدەم؟ دەتوانیت پرسیار لەسەر ڕاپۆرتەکانی فرۆشتن، کۆگا یان هەژماری کڕیار بکەیت.'
      }
    };

    return translations[lang]?.[key] || translations.tr[key];
  };

  const handleSaveToPool = async (sql: string, id: string) => {
    if (!sql.trim()) return;
    setSavingPoolId(id);
    try {
      const name =
        (report?.name ? `${report.name} · NL` : null) ||
        (language === 'tr' ? 'NL sorgu' : 'NL query');
      const res = await exfinApi.saveQueryToPool({
        sql_template: sql,
        name: String(name),
        category: 'nl_saved',
        description_tr: language === 'tr' ? 'AI ile üretilip havuza eklendi' : 'Saved from AI to pool',
      });
      if (!res.success) throw new Error(res.error || 'Havuza eklenemedi');
      toast.success(language === 'tr' ? 'Havuza eklendi' : 'Saved to pool', {
        description: res.data?.query
          ? String((res.data.query as { code?: string }).code || '')
          : undefined,
      });
    } catch (e: any) {
      toast.error(language === 'tr' ? 'Havuza eklenemedi' : 'Pool save failed', {
        description: e?.message || String(e),
      });
    } finally {
      setSavingPoolId(null);
    }
  };

  const handleCopySQL = (sql: string, id: string) => {
    navigator.clipboard.writeText(sql);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const generateReportAnalysis = (report: any, data: any, lang: string): { content: string; insights: any } => {
    const totalRows = data.rowCount;
    const executionTime = data.executionTime;
    const reportLabel = catalog.reportName(lang, String(report?.id || ''), String(report?.name || ''));
    const categoryLabel = catalog.reportCategoryName(
      lang,
      String(report?.category || ''),
      String(report?.category || ''),
    );
    
    // Analyze data patterns
    const numericColumns = data.columns.filter((col: string) => {
      const firstValue = data.rows[0]?.[col];
      return typeof firstValue === 'number';
    });

    const keyFindings: string[] = [];
    const recommendations: string[] = [];

    // Generate insights based on report type
    if (report.category?.toLowerCase().includes('satış') || report.category?.toLowerCase().includes('sales')) {
      keyFindings.push(
        lang === 'tr' ? `Toplam ${totalRows} satış kaydı bulundu` :
        lang === 'en' ? `Found ${totalRows} sales records` :
        `تم العثور على ${totalRows} سجل مبيعات`
      );
      
      if (numericColumns.length > 0) {
        // Calculate sum of first numeric column (likely amount)
        const firstNumCol = numericColumns[0];
        const sum = data.rows.reduce((acc: number, row: any) => acc + (row[firstNumCol] || 0), 0);
        keyFindings.push(
          lang === 'tr' ? `Toplam tutar: ${new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(sum)}` :
          lang === 'en' ? `Total amount: ${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(sum)}` :
          `المبلغ الإجمالي: ${sum.toFixed(2)}`
        );
      }

      recommendations.push(
        lang === 'tr' ? 'En yüksek satış yapan müşterilere odaklanın' :
        lang === 'en' ? 'Focus on top-performing customers' :
        'ركز على العملاء الأفضل أداءً'
      );
      recommendations.push(
        lang === 'tr' ? 'Düşük performanslı dönemleri analiz edin' :
        lang === 'en' ? 'Analyze low-performance periods' :
        'حلل الفترات منخفضة الأداء'
      );
    } else if (report.category?.toLowerCase().includes('stok') || report.category?.toLowerCase().includes('inventory')) {
      keyFindings.push(
        lang === 'tr' ? `${totalRows} ürün stokta mevcut` :
        lang === 'en' ? `${totalRows} products in inventory` :
        `${totalRows} منتج في المخزون`
      );
      
      recommendations.push(
        lang === 'tr' ? 'Düşük stok seviyelerindeki ürünleri takip edin' :
        lang === 'en' ? 'Monitor products with low stock levels' :
        'راقب المنتجات ذات المخزون المنخفض'
      );
      recommendations.push(
        lang === 'tr' ? 'Hızlı hareket eden ürünler için stok artırın' :
        lang === 'en' ? 'Increase stock for fast-moving items' :
        'زد المخزون للمنتجات سريعة الحركة'
      );
    } else if (report.category?.toLowerCase().includes('cari') || report.category?.toLowerCase().includes('customer')) {
      keyFindings.push(
        lang === 'tr' ? `${totalRows} cari hesap kaydı` :
        lang === 'en' ? `${totalRows} customer account records` :
        `${totalRows} سجل حساب عميل`
      );
      
      recommendations.push(
        lang === 'tr' ? 'Yüksek bakiyeli müşterilerle iletişime geçin' :
        lang === 'en' ? 'Contact customers with high balances' :
        'تواصل مع العملاء ذوي الأرصدة العالية'
      );
    }

    // Add execution performance insight
    keyFindings.push(
      lang === 'tr' ? `Sorgu ${executionTime}ms içinde tamamlandı` :
      lang === 'en' ? `Query completed in ${executionTime}ms` :
      `اكتمل الاستعلام في ${executionTime}ms`
    );

    const summaryContent = 
      lang === 'tr' ? 
        `📊 **${reportLabel}** raporu analiz edildi.\n\n` +
        `Bu rapor **${categoryLabel}** kategorisinde yer alıyor ve toplam **${totalRows} kayıt** içeriyor. ` +
        `Sorgu performansı mükemmel - sadece ${executionTime}ms içinde tamamlandı.\n\n` +
        `Rapor hakkında sorularınızı sorabilir, daha detaylı analizler isteyebilir veya farklı perspektiflerden incelememi talep edebilirsiniz.` :
      lang === 'en' ?
        `📊 **${reportLabel}** report analyzed.\n\n` +
        `This report is in the **${categoryLabel}** category and contains **${totalRows} records**. ` +
        `Query performance is excellent - completed in just ${executionTime}ms.\n\n` +
        `Feel free to ask questions about the report, request deeper analysis, or explore different perspectives.` :
        `📊 تم تحليل تقرير **${reportLabel}**.\n\n` +
        `هذا التقرير في فئة **${categoryLabel}** ويحتوي على **${totalRows} سجل**. ` +
        `أداء الاستعلام ممتاز - اكتمل في ${executionTime}ms فقط.\n\n` +
        `لا تتردد في طرح الأسئلة حول التقرير أو طلب تحليل أعمق أو استكشاف وجهات نظر مختلفة.`;

    return {
      content: summaryContent,
      insights: {
        summary: summaryContent,
        keyFindings,
        recommendations
      }
    };
  };

  const getWelcomeMessage = (lang: string): string => {
    if (lang === 'tr') {
      return 'Merhaba! EXFIN Insight AI asistanınızım. Size nasıl yardımcı olabilirim? Raporlar hakkında soru sorabilir, SQL sorgusu oluşturmamı isteyebilir veya verileri analiz etmemi sağlayabilirsiniz.';
    } else if (lang === 'en') {
      return 'Hello! I\'m your EXFIN Insight AI assistant. How can I help you? You can ask about reports, request SQL queries, or have me analyze your data.';
    } else {
      return 'مرحبا! أنا مساعد EXFIN Insight AI الخاص بك. كيف يمكنني مساعدتك؟ يمكنك السؤال عن التقارير أو طلب استعلامات SQL أو تحليل بياناتك.';
    }
  };

  const quickQuestions = report ? [
    {
      tr: 'Bu rapordaki en önemli bulgular neler?',
      en: 'What are the key findings in this report?',
      ar: 'ما هي النتائج الرئيسية في هذا التقرير؟',
      'ku-sorani': 'گرنگترین دۆزینەوەکان لەم ڕاپۆرتەدا چین؟'
    },
    {
      tr: 'Verilerdeki trendleri açıkla',
      en: 'Explain trends in the data',
      ar: 'اشرح الاتجاهات في البيانات',
      'ku-sorani': 'ڕەوتەکان لە داتاکەدا ڕوون بکەرەوە'
    },
    {
      tr: 'Bu sonuçlara göre önerilerin neler?',
      en: 'What recommendations based on these results?',
      ar: 'ما التوصيات بناءً على هذه النتائج؟',
      'ku-sorani': 'چ ڕاسپاردەیەک بە پێی ئەم ئەنجامانە؟'
    }
  ] : [
    {
      tr: 'Bu ayki en çok satan 10 ürün',
      en: 'Top 10 products this month',
      ar: 'أفضل 10 منتجات هذا الشهر',
      'ku-sorani': '10 بەرهەمی سەرەکی ئەم مانگە'
    },
    {
      tr: 'Vadesi geçmiş alacaklar',
      en: 'Overdue receivables',
      ar: 'الذمم المدينة المتأخرة',
      'ku-sorani': 'قەرزە دواکەوتووەکان'
    },
    {
      tr: 'Kritik stok seviyeleri',
      en: 'Critical stock levels',
      ar: 'مستويات المخزون الحرجة',
      'ku-sorani': 'ئاستە گرنگەکانی کۆگا'
    }
  ];

  if (!isOpen) return null;

  return (
    <>
      {/* Overlay — portal/z-index üstünde kalması için yüksek katman */}
      <div
        className="fixed inset-0 bg-black/20 transition-opacity"
        style={{ zIndex: 26000 }}
        onClick={onClose}
      />

      {/* Sidebar - sağdan */}
      <div
        className="fixed right-0 top-0 h-full w-full max-w-[520px] bg-white shadow-2xl"
        style={{ zIndex: 26001 }}
      >
        <div className="flex flex-col h-full">
          {/* Header */}
          <div className="border-b border-slate-200 px-6 py-4 bg-gradient-to-r from-primary/5 to-accent/5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-accent to-primary flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold">
                    {report ? (language === 'tr' ? 'Rapor Analizi' : language === 'en' ? 'Report Analysis' : 'تحليل التقرير') : 'EXFIN AI Assistant'}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {report
                      ? catalog.reportName(language, String(report.id || ''), String(report.name || ''))
                      : (language === 'tr' ? 'Doğal dil ile rapor sorgulama' : language === 'en' ? 'Natural language report querying' : 'الاستعلام عن التقارير باللغة الطبيعية')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Select value={language} onValueChange={setLanguage}>
                  <SelectTrigger className="w-32 h-9">
                    <Globe className="w-4 h-4 mr-2" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tr">🇹🇷 Türkçe</SelectItem>
                    <SelectItem value="en">🇬🇧 English</SelectItem>
                    <SelectItem value="ar">🇸🇦 العربية</SelectItem>
                    <SelectItem value="ku-sorani">🌍 Sorani</SelectItem>
                  </SelectContent>
                </Select>
                <Button variant="ghost" size="icon" onClick={onClose}>
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Report Context Badge */}
            {report && reportData && (
              <div className="mt-3 flex items-center gap-2 flex-wrap">
                <Badge variant="outline" className="gap-1">
                  <BarChart3 className="w-3 h-3" />
                  {reportData.rowCount} {language === 'tr' ? 'kayıt' : language === 'en' ? 'records' : 'سجل'}
                </Badge>
                <Badge variant="outline" className="gap-1">
                  <Activity className="w-3 h-3" />
                  {reportData.executionTime}ms
                </Badge>
                <Badge variant="outline" className="gap-1">
                  <PieChart className="w-3 h-3" />
                  {reportData.columns.length} {language === 'tr' ? 'sütun' : language === 'en' ? 'columns' : 'عمود'}
                </Badge>
              </div>
            )}
          </div>

          {/* Messages */}
          <ScrollArea className="flex-1 p-6">
            <div className="space-y-4">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {message.role === 'assistant' && (
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-accent to-primary flex items-center justify-center flex-shrink-0">
                      <Bot className="w-4 h-4 text-white" />
                    </div>
                  )}
                  
                  <div className={`max-w-[85%] ${message.role === 'user' ? 'order-1' : ''}`}>
                    <Card className={message.role === 'user' ? 'bg-primary text-primary-foreground' : ''}>
                      <CardContent className="p-4">
                        <p className="text-sm whitespace-pre-wrap leading-relaxed">{message.content}</p>
                        
                        {/* Insights Section */}
                        {message.insights && (
                          <div className="mt-4 space-y-3 pt-3 border-t border-slate-200">
                            {message.insights.keyFindings.length > 0 && (
                              <div>
                                <div className="flex items-center gap-2 mb-2">
                                  <TrendingUp className="w-4 h-4 text-blue-600" />
                                  <span className="text-xs font-semibold text-blue-600">
                                    {language === 'tr' ? 'Önemli Bulgular' : language === 'en' ? 'Key Findings' : 'النتائج الرئيسية'}
                                  </span>
                                </div>
                                <ul className="space-y-1 ml-6">
                                  {message.insights.keyFindings.map((finding, idx) => (
                                    <li key={idx} className="text-xs text-slate-700 list-disc">{finding}</li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {message.insights.recommendations.length > 0 && (
                              <div>
                                <div className="flex items-center gap-2 mb-2">
                                  <AlertCircle className="w-4 h-4 text-amber-600" />
                                  <span className="text-xs font-semibold text-amber-600">
                                    {language === 'tr' ? 'Öneriler' : language === 'en' ? 'Recommendations' : 'التوصيات'}
                                  </span>
                                </div>
                                <ul className="space-y-1 ml-6">
                                  {message.insights.recommendations.map((rec, idx) => (
                                    <li key={idx} className="text-xs text-slate-700 list-disc">{rec}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        )}

                        {message.sql && (
                          <div className="mt-3 pt-3 border-t border-slate-200">
                            <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
                              <div className="flex items-center gap-2 text-xs font-medium text-accent">
                                <Code className="w-3.5 h-3.5" />
                                SQL Query
                              </div>
                              <div className="flex items-center gap-1">
                                {onApplySql ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => onApplySql(message.sql!)}
                                    className="h-7 text-xs"
                                  >
                                    {language === 'tr' ? 'SQL uygula' : 'Apply SQL'}
                                  </Button>
                                ) : null}
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={savingPoolId === message.id}
                                  onClick={() => handleSaveToPool(message.sql!, message.id)}
                                  className="h-7 text-xs gap-1"
                                  title={
                                    language === 'tr'
                                      ? 'Ortak query pool’a kaydet (YAML)'
                                      : 'Save to shared query pool'
                                  }
                                >
                                  <Database className="w-3 h-3" />
                                  {savingPoolId === message.id
                                    ? '…'
                                    : language === 'tr'
                                      ? 'Havuza ekle'
                                      : 'Add to pool'}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleCopySQL(message.sql!, message.id)}
                                  className="h-7"
                                >
                                  {copiedId === message.id ? (
                                    <>
                                      <Check className="w-3 h-3 mr-1" />
                                      {language === 'tr' ? 'Kopyalandı' : language === 'en' ? 'Copied' : 'نسخ'}
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3 h-3 mr-1" />
                                      {language === 'tr' ? 'Kopyala' : language === 'en' ? 'Copy' : 'نسخ'}
                                    </>
                                  )}
                                </Button>
                              </div>
                            </div>
                            <pre className="text-xs bg-slate-900 text-slate-100 p-3 rounded overflow-x-auto font-mono">
                              {message.sql}
                            </pre>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                    <div className="text-xs text-muted-foreground mt-1 px-1">
                      {message.timestamp.toLocaleTimeString(language === 'tr' ? 'tr-TR' : 'en-US', { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>

                  {message.role === 'user' && (
                    <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center flex-shrink-0">
                      <User className="w-4 h-4 text-slate-600" />
                    </div>
                  )}
                </div>
              ))}

              {isLoading && (
                <div className="flex gap-3">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-accent to-primary flex items-center justify-center">
                    <Bot className="w-4 h-4 text-white" />
                  </div>
                  <Card>
                    <CardContent className="p-4">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-accent animate-bounce" style={{ animationDelay: '0ms' }} />
                        <div className="w-2 h-2 rounded-full bg-accent animate-bounce" style={{ animationDelay: '150ms' }} />
                        <div className="w-2 h-2 rounded-full bg-accent animate-bounce" style={{ animationDelay: '300ms' }} />
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          </ScrollArea>

          {/* Quick Questions */}
          {messages.length <= 1 && (
            <div className="px-6 pb-4 border-t pt-4">
              <div className="text-xs font-medium text-muted-foreground mb-2">
                {language === 'tr' ? 'Hızlı sorular:' : language === 'en' ? 'Quick questions:' : 'أسئلة سريعة:'}
              </div>
              <div className="flex flex-wrap gap-2">
                {quickQuestions.map((q, idx) => (
                  <Button
                    key={idx}
                    variant="outline"
                    size="sm"
                    onClick={() => setInput(q[language as keyof typeof q])}
                    className="text-xs"
                  >
                    {q[language as keyof typeof q]}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {/* Input */}
          <div className="border-t border-slate-200 p-4 bg-slate-50">
            <div className="flex gap-2">
              <Textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={
                  language === 'tr' ? 'Mesajınızı yazın...' :
                  language === 'en' ? 'Type your message...' :
                  language === 'ar' ? 'اكتب رسالتك...' :
                  'پەیامەکەت بنووسە...'
                }
                className="resize-none bg-white"
                rows={2}
              />
              <Button 
                onClick={handleSend} 
                disabled={!input.trim() || isLoading}
                className="bg-gradient-to-br from-accent to-primary text-white hover:opacity-90 transition-opacity"
              >
                <Send className="w-4 h-4" />
              </Button>
            </div>
            <div className="text-xs text-muted-foreground mt-2">
              {language === 'tr' && 'Enter ile gönder, Shift+Enter ile yeni satır'}
              {language === 'en' && 'Press Enter to send, Shift+Enter for new line'}
              {language === 'ar' && 'اضغط Enter للإرسال، Shift+Enter لسطر جديد'}
              {language === 'ku-sorani' && 'Enter بگرە بۆ ناردن، Shift+Enter بۆ دێڕی نوێ'}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}