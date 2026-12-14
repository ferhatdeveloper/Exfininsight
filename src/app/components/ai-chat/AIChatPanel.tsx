import { useState, useRef, useEffect } from 'react';
import { 
  Database, 
  BarChart3, 
  TrendingUp, 
  Send, 
  X, 
  Sparkles, 
  Copy, 
  Play,
  Loader2,
  Bot,
  User
} from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Badge } from '@/app/components/ui/badge';
import { ScrollArea } from '@/app/components/ui/scroll-area';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/app/components/ui/sheet';
import { toast } from 'sonner';
import { useI18n } from '@/i18n';
import { convertNLToSQL as aiConvertNLToSQL } from '@/lib/ai-router';
import { logoGateway } from '@/lib/logo-gateway';
import { resolveFirmPeriodSql } from '@/lib/logo-schema-context';
import { authClient } from '@/lib/auth-client';
import { saveAiReportAndPinToDashboard } from '@/lib/saved-ai-reports';
import { LayoutDashboard } from 'lucide-react';

async function convertNLToSQL(params: { query: string; erpType: string; language: string }) {
  return aiConvertNLToSQL(params.query, { language: params.language });
}

interface AIChatPanelProps {
  isOpen: boolean;
  onClose: () => void;
  erpType?: 'LOGO' | 'NEBIM';
}

type Message = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  sql?: string;
  explanation?: string;
  queryResult?: any;
};

export function AIChatPanel({ isOpen, onClose, erpType = 'LOGO' }: AIChatPanelProps) {
  const { t } = useI18n();
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content: 'Merhaba! Ben EXFIN Insight AI asistanınızım. Doğal dille sorduğunuz soruları SQL\'e çevirebilir ve raporlarınızı oluşturabilirim. Size nasıl yardımcı olabilirim?',
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const quickActions = [
    {
      label: 'Son Satışlar',
      icon: Database,
      prompt: 'Son 30 günün satışlarını göster',
    },
    {
      label: 'Müşteri Bakiyeleri',
      icon: BarChart3,
      prompt: 'Bakiyesi olan müşterileri listele',
    },
    {
      label: 'Stok Listesi',
      icon: TrendingUp,
      prompt: 'Tüm stokları göster',
    },
  ];

  const handleSend = async (messageText?: string) => {
    const text = messageText || input;
    if (!text.trim()) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: text,
      timestamp: new Date(),
    };

    setMessages([...messages, userMessage]);
    setInput('');
    setIsTyping(true);

    try {
      // Convert NL to SQL
      const nlResult = await convertNLToSQL({
        query: text,
        erpType: erpType,
        language: 'tr'
      });

      if (!nlResult.success || !nlResult.sql) {
        throw new Error(nlResult.error || 'SQL generation failed');
      }

      const firmNo = authClient.getUser()?.firm_no || '001';
      const sql = resolveFirmPeriodSql(nlResult.sql, firmNo, '01');
      const queryResult = await logoGateway.executeSql(sql);

      const aiMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: nlResult.explanation || 'SQL sorgusu oluşturuldu (LOGO hafıza + AI).',
        sql,
        explanation: nlResult.explanation,
        queryResult: queryResult.success ? queryResult.data : null,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, aiMessage]);

      if (queryResult.success) {
        toast.success('Sorgu çalıştırıldı', {
          description: `${(queryResult as any).row_count ?? (queryResult.data as any)?.length ?? 0} kayıt · kaynak: ${(queryResult as any).source || 'logo'}`,
        });
      } else if (queryResult.error) {
        toast.message('SQL üretildi; çalıştırma atlandı/başarısız', {
          description: queryResult.error,
        });
      }
    } catch (error: any) {
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `❌ Hata: ${error.message}\n\nLütfen sorunuzu daha açık bir şekilde ifade edin veya örneklere bakın.`,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMessage]);
      
      toast.error('Hata', {
        description: error.message
      });
    } finally {
      setIsTyping(false);
    }
  };

  const handleQuickAction = (prompt: string) => {
    handleSend(prompt);
  };

  return (
    <Sheet open={isOpen} onOpenChange={onClose}>
      <SheetContent side="right" className="w-full sm:w-[500px] p-0 flex flex-col">
        <SheetHeader className="p-6 border-b bg-gradient-to-r from-primary/5 to-accent/5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-accent flex items-center justify-center">
              <Bot className="w-6 h-6 text-accent-foreground" />
            </div>
            <div>
              <SheetTitle>AI Dashboard Asistanı</SheetTitle>
              <SheetDescription>
                Çoklu dil desteği: TR, EN, AR, Sorani
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Quick Actions */}
          {messages.length === 1 && (
            <div className="p-4 border-b bg-slate-50">
              <p className="text-sm mb-3">Hızlı İşlemler:</p>
              <div className="flex flex-wrap gap-2">
                {quickActions.map((action, index) => {
                  const Icon = action.icon;
                  return (
                    <Button
                      key={index}
                      variant="outline"
                      size="sm"
                      onClick={() => handleQuickAction(action.prompt)}
                      className="text-xs"
                    >
                      <Icon className="w-3 h-3 mr-1" />
                      {action.label}
                    </Button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Messages */}
          <ScrollArea className="flex-1 p-4" ref={scrollRef}>
            <div className="space-y-4">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex gap-3 ${
                    message.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                      message.role === 'user'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-accent text-accent-foreground'
                    }`}
                  >
                    {message.role === 'user' ? (
                      <User className="w-4 h-4" />
                    ) : (
                      <Bot className="w-4 h-4" />
                    )}
                  </div>

                  <div
                    className={`flex-1 max-w-[80%] ${
                      message.role === 'user' ? 'text-right' : 'text-left'
                    }`}
                  >
                    <div
                      className={`inline-block rounded-lg px-4 py-2 ${
                        message.role === 'user'
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-slate-100 text-foreground'
                      }`}
                    >
                      <p className="text-sm whitespace-pre-line">{message.content}</p>
                      
                      {/* SQL Query Display */}
                      {message.sql && (
                        <div className="mt-3 bg-slate-900 text-white rounded p-3 text-left">
                          <div className="flex items-center justify-between mb-2 gap-2">
                            <span className="text-xs font-mono text-green-400">SQL Query</span>
                            <div className="flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-6 px-2 text-white hover:bg-slate-800"
                                title="Kaydet + Canlı Panel"
                                onClick={() => {
                                  const name =
                                    message.content?.slice(0, 60) ||
                                    `AI rapor ${new Date().toLocaleString('tr-TR')}`;
                                  const saved = saveAiReportAndPinToDashboard({
                                    name,
                                    description: message.explanation || message.content,
                                    category: 'AI Raporlar',
                                    sql: message.sql,
                                    vizKind: 'table',
                                  });
                                  toast.success('Rapor kaydedildi + Dashboard', {
                                    description: saved.id,
                                  });
                                }}
                              >
                                <LayoutDashboard className="h-3 w-3" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-6 px-2 text-white hover:bg-slate-800"
                                onClick={() => {
                                  navigator.clipboard.writeText(message.sql!);
                                  toast.success('SQL kopyalandı');
                                }}
                              >
                                <Copy className="h-3 w-3" />
                              </Button>
                            </div>
                          </div>
                          <pre className="text-xs font-mono overflow-x-auto">{message.sql}</pre>
                        </div>
                      )}
                      
                      {/* Query Results */}
                      {message.queryResult && (
                        <div className="mt-3 bg-white border rounded p-3 text-left">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-semibold text-slate-700">
                              Sonuçlar ({message.queryResult.rowCount} kayıt)
                            </span>
                            <Badge variant="outline" className="text-xs">
                              {message.queryResult.executionTime}ms
                            </Badge>
                          </div>
                          
                          {message.queryResult.rowCount > 0 ? (
                            <div className="overflow-x-auto max-h-64 overflow-y-auto">
                              <table className="text-xs w-full">
                                <thead className="bg-slate-50 sticky top-0">
                                  <tr>
                                    {message.queryResult.columns.map((col: string, idx: number) => (
                                      <th key={idx} className="px-2 py-1 text-left font-semibold border-b">
                                        {col}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {message.queryResult.rows.slice(0, 5).map((row: any, rowIdx: number) => (
                                    <tr key={rowIdx} className="border-b hover:bg-slate-50">
                                      {message.queryResult.columns.map((col: string, colIdx: number) => (
                                        <td key={colIdx} className="px-2 py-1">
                                          {String(row[col] || '-')}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                              {message.queryResult.rowCount > 5 && (
                                <p className="text-xs text-muted-foreground mt-2 text-center">
                                  ... ve {message.queryResult.rowCount - 5} kayıt daha
                                </p>
                              )}
                            </div>
                          ) : (
                            <p className="text-xs text-muted-foreground">Sonuç bulunamadı</p>
                          )}
                        </div>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {message.timestamp.toLocaleTimeString('tr-TR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                </div>
              ))}

              {isTyping && (
                <div className="flex gap-3">
                  <div className="w-8 h-8 rounded-full bg-accent text-accent-foreground flex items-center justify-center">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div className="bg-slate-100 rounded-lg px-4 py-2">
                    <div className="flex gap-1">
                      <div className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce" />
                      <div
                        className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce"
                        style={{ animationDelay: '0.2s' }}
                      />
                      <div
                        className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce"
                        style={{ animationDelay: '0.4s' }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>

          {/* Input */}
          <div className="p-4 border-t bg-white">
            <div className="flex gap-2">
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleSend()}
                placeholder="Sorunuzu yazın..."
                className="flex-1"
              />
              <Button
                onClick={() => handleSend()}
                disabled={!input.trim() || isTyping}
                className="bg-primary hover:bg-primary/90"
              >
                <Send className="w-4 h-4" />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              AI asistan şu anda dashboard verilerinizi analiz edebilir.
            </p>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}