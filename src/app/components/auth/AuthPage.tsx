/**
 * Legacy AuthPage — redirects to JWT login via authClient.
 * Supabase auth removed.
 */
import { LoginPage } from './LoginPage';

export function AuthPage({ onLoginSuccess }: { onLoginSuccess: (token: string, user: any) => void }) {
  return <LoginPage onLoginSuccess={onLoginSuccess} />;
}

export default AuthPage;
