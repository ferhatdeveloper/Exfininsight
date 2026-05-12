import { useState, useEffect } from 'react';
import { BarChart3, ChevronLeft } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { UserMenu } from './UserMenu';
import { supabase } from '@/lib/supabase';

interface TopbarProps {
  title?: string;
  showBack?: boolean;
  onBack?: () => void;
}

export function Topbar({ title = 'EXFIN Insight', showBack = false, onBack }: TopbarProps) {
  const [userEmail, setUserEmail] = useState<string>();
  const [userName, setUserName] = useState<string>();

  useEffect(() => {
    // Get current user
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setUserEmail(session.user.email);
        setUserName(session.user.user_metadata?.name || session.user.user_metadata?.full_name);
      }
    });
  }, []);

  return (
    <div className="bg-white border-b border-slate-200 sticky top-0 z-50">
      <div className="px-4 md:px-6 py-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {showBack && onBack && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onBack}
                className="h-9 w-9 p-0 md:h-auto md:w-auto md:px-3"
              >
                <ChevronLeft className="h-5 w-5" />
                <span className="hidden md:inline ml-1">Geri</span>
              </Button>
            )}
            
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 md:w-10 md:h-10 bg-blue-600 rounded-lg flex items-center justify-center">
                <BarChart3 className="h-5 w-5 md:h-6 md:w-6 text-white" />
              </div>
              <div className="hidden sm:block">
                <h1 className="text-lg md:text-xl font-bold text-slate-900">{title}</h1>
                <p className="text-xs text-slate-500 hidden md:block">
                  Intelligence beyond numbers
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 md:gap-4">
            <UserMenu userEmail={userEmail} userName={userName} />
          </div>
        </div>
      </div>
    </div>
  );
}
