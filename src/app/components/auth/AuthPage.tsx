import { useState } from 'react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { supabase } from '@/lib/supabase';
import { toast } from 'sonner';
import { projectId, publicAnonKey } from '/utils/supabase/info';
import { 
  BarChart3, 
  Zap, 
  Shield, 
  Globe,
  Users,
  CheckCircle2,
  ArrowRight,
  Database
} from 'lucide-react';

interface AuthPageProps {
  onSuccess: () => void;
}

export function AuthPage({ onSuccess }: AuthPageProps) {
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register state
  const [registerEmail, setRegisterEmail] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [registerName, setRegisterName] = useState('');
  const [registerCompany, setRegisterCompany] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail,
        password: loginPassword,
      });

      if (error) throw error;

      toast.success('Welcome to EXFIN Insight!');
      onSuccess();
    } catch (error: any) {
      toast.error(error.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = () => {
    setLoginEmail('demo@exfin.com');
    setLoginPassword('demo123');
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();

    if (registerPassword !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    if (registerPassword.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-16fff41c/signup`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${publicAnonKey}`,
          },
          body: JSON.stringify({
            email: registerEmail,
            password: registerPassword,
            name: registerName,
            company: registerCompany,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Registration failed');
      }

      toast.success('Registration successful! Please login.');
      setActiveTab('login');
      setLoginEmail(registerEmail);
    } catch (error: any) {
      toast.error(error.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Header */}
      <div className="border-b bg-white">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center">
                <BarChart3 className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900">EXFIN Insight</h1>
                <p className="text-xs text-slate-500">Enterprise BI Platform</p>
              </div>
            </div>
            <div className="hidden md:flex items-center gap-6 text-sm text-slate-600">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                <span>Production Ready</span>
              </div>
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-blue-600" />
                <span>Enterprise Security</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="container mx-auto px-4 py-6 md:py-12">
        <div className="grid lg:grid-cols-2 gap-8 lg:gap-12 items-start max-w-6xl mx-auto">
          {/* Left Side - Features */}
          <div className="space-y-6 md:space-y-8 hidden lg:block">
            {/* Hero Section */}
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-blue-50 text-blue-700 rounded-full text-sm font-medium">
                <Zap className="h-4 w-4" />
                AI-Powered Analytics
              </div>
              
              <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold text-slate-900 leading-tight">
                Enterprise
                <br />
                <span className="text-blue-600">ERP BI Platform</span>
              </h2>
              
              <p className="text-base md:text-lg text-slate-600 leading-relaxed">
                Production-ready solution with 160+ LOGO reports and 30+ NEBIM reports. 
                Multi-tenant architecture with AI-powered natural language to SQL conversion.
              </p>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-3 gap-4 md:gap-6 py-6">
              <div className="text-center">
                <div className="text-2xl md:text-3xl font-bold text-slate-900">190+</div>
                <div className="text-xs md:text-sm text-slate-600 mt-1">Ready Reports</div>
              </div>
              <div className="text-center">
                <div className="text-2xl md:text-3xl font-bold text-slate-900">4</div>
                <div className="text-xs md:text-sm text-slate-600 mt-1">Languages</div>
              </div>
              <div className="text-center">
                <div className="text-2xl md:text-3xl font-bold text-slate-900">99.9%</div>
                <div className="text-xs md:text-sm text-slate-600 mt-1">Uptime</div>
              </div>
            </div>

            {/* Features List */}
            <div className="space-y-3">
              {[
                { icon: Database, title: 'Multi-Tenant Architecture', desc: 'Isolated data for each organization' },
                { icon: Zap, title: 'AI Natural Language', desc: 'ChatGPT-powered NL to SQL conversion' },
                { icon: Shield, title: 'Enterprise Security', desc: 'MSSQL, PostgreSQL, API support' },
                { icon: Globe, title: 'Multi-Language', desc: 'Turkish, English, Arabic, Sorani' },
              ].map((feature, i) => (
                <div key={i} className="flex items-start gap-3 md:gap-4 p-3 md:p-4 bg-white border border-slate-200 rounded-lg">
                  <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center flex-shrink-0">
                    <feature.icon className="h-5 w-5 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900 text-sm md:text-base">{feature.title}</h3>
                    <p className="text-xs md:text-sm text-slate-600 mt-1">{feature.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Trust Badge */}
            <div className="p-4 md:p-6 bg-slate-900 text-white rounded-xl">
              <div className="flex items-center gap-3 mb-3">
                <Users className="h-5 w-5" />
                <span className="font-semibold text-sm md:text-base">Trusted by Enterprises</span>
              </div>
              <p className="text-xs md:text-sm text-slate-300">
                Intelligence beyond numbers. Transform your ERP data into actionable insights with AI-powered analytics.
              </p>
            </div>
          </div>

          {/* Right Side - Auth Form */}
          <div className="lg:sticky lg:top-12">
            <Card className="border-2 shadow-xl">
              <CardHeader className="text-center space-y-2 pb-6">
                <CardTitle className="text-2xl">Welcome Back</CardTitle>
                <CardDescription className="text-base">
                  Sign in to access your analytics dashboard
                </CardDescription>
              </CardHeader>

              <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)} className="w-full">
                <TabsList className="grid w-full grid-cols-2 mx-6 mb-6">
                  <TabsTrigger value="login">Sign In</TabsTrigger>
                  <TabsTrigger value="register">Sign Up</TabsTrigger>
                </TabsList>

                <TabsContent value="login" className="mt-0">
                  <form onSubmit={handleLogin}>
                    <CardContent className="space-y-4">
                      {/* Demo Account Button */}
                      <button
                        type="button"
                        onClick={handleDemoLogin}
                        className="w-full p-3 bg-blue-50 hover:bg-blue-100 active:bg-blue-200 border border-blue-200 rounded-lg transition-colors touch-manipulation"
                      >
                        <div className="flex items-center gap-2 justify-center flex-wrap">
                          <CheckCircle2 className="h-4 w-4 text-blue-600 flex-shrink-0" />
                          <div className="text-sm">
                            <span className="font-semibold text-blue-900">Demo: </span>
                            <span className="text-blue-700 font-mono text-xs">demo@exfin.com / demo123</span>
                          </div>
                        </div>
                      </button>

                      <div className="space-y-2">
                        <Label htmlFor="login-email">Email Address</Label>
                        <Input
                          id="login-email"
                          type="email"
                          placeholder="you@company.com"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          required
                          disabled={loading}
                          className="h-11"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="login-password">Password</Label>
                        <Input
                          id="login-password"
                          type="password"
                          placeholder="Enter your password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          required
                          disabled={loading}
                          className="h-11"
                        />
                      </div>
                    </CardContent>

                    <CardFooter className="flex flex-col gap-3">
                      <Button 
                        type="submit" 
                        className="w-full h-11 bg-blue-600 hover:bg-blue-700" 
                        disabled={loading}
                      >
                        {loading ? 'Signing in...' : (
                          <>
                            Sign In
                            <ArrowRight className="ml-2 h-4 w-4" />
                          </>
                        )}
                      </Button>
                      <p className="text-xs text-center text-slate-500">
                        Access 190+ pre-built reports instantly
                      </p>
                    </CardFooter>
                  </form>
                </TabsContent>

                <TabsContent value="register" className="mt-0">
                  <form onSubmit={handleRegister}>
                    <CardContent className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="register-name">Full Name</Label>
                          <Input
                            id="register-name"
                            type="text"
                            placeholder="John Doe"
                            value={registerName}
                            onChange={(e) => setRegisterName(e.target.value)}
                            required
                            disabled={loading}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="register-company">Company</Label>
                          <Input
                            id="register-company"
                            type="text"
                            placeholder="Acme Inc."
                            value={registerCompany}
                            onChange={(e) => setRegisterCompany(e.target.value)}
                            required
                            disabled={loading}
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="register-email">Work Email</Label>
                        <Input
                          id="register-email"
                          type="email"
                          placeholder="you@company.com"
                          value={registerEmail}
                          onChange={(e) => setRegisterEmail(e.target.value)}
                          required
                          disabled={loading}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="register-password">Password</Label>
                          <Input
                            id="register-password"
                            type="password"
                            placeholder="Min. 6 characters"
                            value={registerPassword}
                            onChange={(e) => setRegisterPassword(e.target.value)}
                            required
                            disabled={loading}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="confirm-password">Confirm</Label>
                          <Input
                            id="confirm-password"
                            type="password"
                            placeholder="Re-enter password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            required
                            disabled={loading}
                          />
                        </div>
                      </div>
                    </CardContent>

                    <CardFooter>
                      <Button 
                        type="submit" 
                        className="w-full h-11 bg-blue-600 hover:bg-blue-700" 
                        disabled={loading}
                      >
                        {loading ? 'Creating account...' : 'Create Free Account'}
                      </Button>
                    </CardFooter>
                  </form>
                </TabsContent>
              </Tabs>
            </Card>

            {/* Footer */}
            <div className="mt-6 text-center text-sm text-slate-500">
              <p>Intelligence beyond numbers • AI-powered business insights</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}