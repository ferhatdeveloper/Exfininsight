import React, { useState, useEffect } from 'react';
import { useI18n } from '@/i18n';
import {
  Bell,
  Check,
  X,
  Trash2,
  Filter,
  MoreVertical,
  AlertCircle,
  Info,
  CheckCircle,
  AlertTriangle,
} from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Badge } from '@/app/components/ui/badge';
import { Separator } from '@/app/components/ui/separator';
import { ScrollArea } from '@/app/components/ui/scroll-area';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/app/components/ui/dropdown-menu';
import { formatDistanceToNow } from 'date-fns';
import { tr, enUS, ar } from 'date-fns/locale';

type NotificationType = 'info' | 'success' | 'warning' | 'error';
type NotificationCategory = 'report' | 'system' | 'message' | 'alert';

interface Notification {
  id: string;
  type: NotificationType;
  category: NotificationCategory;
  title: string;
  message: string;
  timestamp: Date;
  read: boolean;
  actionUrl?: string;
}

interface NotificationCenterProps {
  onClose?: () => void;
}

export function NotificationCenter({ onClose }: NotificationCenterProps) {
  const { t, language } = useI18n();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  // Get locale for date-fns
  const getDateLocale = () => {
    switch (language) {
      case 'tr':
        return tr;
      case 'ar':
      case 'ku-sorani':
        return ar;
      default:
        return enUS;
    }
  };

  useEffect(() => {
    // Load notifications from localStorage or API
    const mockNotifications: Notification[] = [
      {
        id: '1',
        type: 'success',
        category: 'report',
        title: t('notifications.reportCompleted'),
        message: t('notifications.reportCompletedDesc', { name: 'Cari Hesap Analizi' }),
        timestamp: new Date(Date.now() - 1000 * 60 * 5), // 5 minutes ago
        read: false,
      },
      {
        id: '2',
        type: 'info',
        category: 'system',
        title: t('notifications.systemUpdate'),
        message: t('notifications.systemUpdateDesc'),
        timestamp: new Date(Date.now() - 1000 * 60 * 30), // 30 minutes ago
        read: false,
      },
      {
        id: '3',
        type: 'warning',
        category: 'alert',
        title: t('notifications.slowQuery'),
        message: t('notifications.slowQueryDesc', { time: '45s' }),
        timestamp: new Date(Date.now() - 1000 * 60 * 60), // 1 hour ago
        read: true,
      },
      {
        id: '4',
        type: 'error',
        category: 'report',
        title: t('notifications.reportFailed'),
        message: t('notifications.reportFailedDesc', { error: 'Connection timeout' }),
        timestamp: new Date(Date.now() - 1000 * 60 * 120), // 2 hours ago
        read: true,
      },
      {
        id: '5',
        type: 'info',
        category: 'message',
        title: t('notifications.messageReceived'),
        message: t('notifications.messageReceivedDesc'),
        timestamp: new Date(Date.now() - 1000 * 60 * 180), // 3 hours ago
        read: true,
      },
    ];

    setNotifications(mockNotifications);
  }, [t]);

  const getNotificationIcon = (type: NotificationType) => {
    switch (type) {
      case 'success':
        return <CheckCircle className="w-5 h-5 text-green-500" />;
      case 'error':
        return <AlertCircle className="w-5 h-5 text-red-500" />;
      case 'warning':
        return <AlertTriangle className="w-5 h-5 text-orange-500" />;
      default:
        return <Info className="w-5 h-5 text-blue-500" />;
    }
  };

  const getCategoryColor = (category: NotificationCategory) => {
    switch (category) {
      case 'report':
        return 'bg-blue-500/10 text-blue-500';
      case 'system':
        return 'bg-purple-500/10 text-purple-500';
      case 'message':
        return 'bg-green-500/10 text-green-500';
      case 'alert':
        return 'bg-orange-500/10 text-orange-500';
    }
  };

  const markAsRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const markAllAsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const deleteNotification = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  const clearAll = () => {
    setNotifications([]);
  };

  const filteredNotifications =
    filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="w-full max-w-md">
      <div className="flex items-center justify-between pb-3 border-b">
        <div className="flex items-center gap-3">
          <div className="relative">
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <Badge className="absolute -top-2 -right-2 h-5 w-5 flex items-center justify-center p-0 text-xs">
                {unreadCount}
              </Badge>
            )}
          </div>
          <div>
            <h3 className="text-lg font-semibold">{t('notifications.title')}</h3>
            <p className="text-xs text-muted-foreground">
              {unreadCount > 0
                ? t('notifications.unreadCount', { count: unreadCount })
                : t('notifications.noUnread')}
            </p>
          </div>
        </div>
      </div>

      <div className="py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            variant={filter === 'all' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('all')}
          >
            {t('notifications.all')}
          </Button>
          <Button
            variant={filter === 'unread' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('unread')}
          >
            {t('notifications.unread')}
          </Button>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm">
              <MoreVertical className="w-4 h-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {unreadCount > 0 && (
              <DropdownMenuItem onClick={markAllAsRead}>
                <Check className="w-4 h-4 mr-2" />
                {t('notifications.markAllRead')}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={clearAll} className="text-red-600">
              <Trash2 className="w-4 h-4 mr-2" />
              {t('notifications.clearAll')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <ScrollArea className="h-[400px] border-t">
        <div className="pt-3">
          {filteredNotifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Bell className="w-12 h-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium mb-2">
                {t('notifications.noNotifications')}
              </h3>
              <p className="text-sm text-muted-foreground">
                {t('notifications.noNotificationsDesc')}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredNotifications.map((notification) => (
                <div
                  key={notification.id}
                  className={`p-3 rounded-lg border hover:bg-muted/50 transition-colors ${
                    !notification.read ? 'bg-muted/30 border-primary/20' : ''
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0 mt-1">
                      {getNotificationIcon(notification.type)}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-medium text-sm">{notification.title}</h4>
                          {!notification.read && (
                            <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                          )}
                        </div>
                        <Badge
                          variant="secondary"
                          className={`text-xs ${getCategoryColor(notification.category)}`}
                        >
                          {t(`notifications.category.${notification.category}`)}
                        </Badge>
                      </div>

                      <p className="text-sm text-muted-foreground mb-2">
                        {notification.message}
                      </p>

                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">
                          {formatDistanceToNow(notification.timestamp, {
                            addSuffix: true,
                            locale: getDateLocale(),
                          })}
                        </span>

                        <div className="flex items-center gap-2">
                          {!notification.read && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 text-xs"
                              onClick={() => markAsRead(notification.id)}
                            >
                              <Check className="w-3 h-3 mr-1" />
                              {t('notifications.markRead')}
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
                            onClick={() => deleteNotification(notification.id)}
                          >
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}