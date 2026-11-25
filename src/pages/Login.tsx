import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Mail, Lock, Eye, EyeOff, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { AcademixyIcon, AcademixyLogo } from "@/components/brand/AcademixyBrand";
import api from "@/lib/api";

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();
  const { login } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const success = await login(email, password);
      
      if (success) {
        toast({ title: "Welcome back!", description: "Redirecting to dashboard..." });
        navigate("/dashboard");
      } else {
        toast({
          title: "Invalid credentials",
          description: "Please check your email and password",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Login failed",
        description: error instanceof Error ? error.message : "An error occurred. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const resendVerification = async () => {
    if (!email || !email.includes("@")) {
      toast({ title: "Enter your email address first", variant: "destructive" });
      return;
    }
    setIsResending(true);
    try {
      const response = await api.post('/auth/resend-verification', { email });
      toast({ title: "Verification email requested", description: response.message });
    } catch (error) {
      toast({ title: "Could not resend email", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" });
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="min-h-screen flex">
      {/* Left Side - Form */}
      <div className="flex-1 flex items-center justify-center p-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="w-full max-w-md"
        >
          {/* Logo */}
          <Link to="/" className="flex items-center gap-3 mb-8">
            <div className="w-12 h-12 rounded-xl bg-secondary flex items-center justify-center p-1.5 shadow-lg">
              <AcademixyIcon className="w-full h-full" decorative />
            </div>
            <div>
              <span className="font-display text-2xl font-bold text-foreground">Academixy</span>
            </div>
          </Link>

          <h1 className="font-display text-3xl font-bold text-foreground mb-2">Welcome back</h1>
          <p className="text-muted-foreground font-body mb-8">
            Sign in to your account to continue
          </p>

          <Button asChild className="mb-5 w-full" size="lg">
            <a href="/api/auth/ieosuia/start">Continue with IEOSUIA Auth <ArrowRight className="ml-2 h-4 w-4" /></a>
          </Button>
          <div className="mb-5 flex items-center gap-3 text-xs uppercase tracking-wide text-muted-foreground"><span className="h-px flex-1 bg-border" />Legacy account sign in<span className="h-px flex-1 bg-border" /></div>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-foreground font-body mb-2">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@academixy.com"
                  className="pl-10"
                  required
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-medium text-foreground font-body">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-sm text-primary hover:text-primary-light transition-colors font-body"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pl-10 pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <Button type="submit" className="w-full" size="lg" disabled={isLoading}>
              {isLoading ? (
                "Signing in..."
              ) : (
                <>
                  Sign In
                  <ArrowRight className="w-4 h-4 ml-2" />
                </>
              )}
            </Button>
            <button type="button" onClick={() => void resendVerification()} disabled={isResending} className="w-full text-sm text-primary hover:underline disabled:opacity-50">
              {isResending ? "Sending verification email…" : "Resend verification email"}
            </button>
          </form>

          <div className="mt-8 pt-8 border-t border-border space-y-4">
            <p className="text-center text-sm text-muted-foreground font-body">
              Don't have an account?{" "}
              <a href="/api/auth/ieosuia/start?screen_hint=signup" className="text-primary hover:text-primary-light font-medium transition-colors">
                Sign up here
              </a>
            </p>
            <Link to="/" className="text-center block text-sm text-muted-foreground hover:text-foreground transition-colors font-body">
              ← Back to home
            </Link>
          </div>
        </motion.div>
      </div>

      {/* Right Side - Image/Brand */}
      <div className="hidden lg:flex flex-1 bg-gradient-dark items-center justify-center p-8 relative overflow-hidden">
        <div className="absolute inset-0 bg-hero-pattern opacity-30" />
        <motion.div
          animate={{ scale: [1, 1.1, 1], opacity: [0.2, 0.3, 0.2] }}
          transition={{ duration: 8, repeat: Infinity }}
          className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/30 rounded-full blur-3xl"
        />
        <motion.div
          animate={{ scale: [1.1, 1, 1.1], opacity: [0.15, 0.25, 0.15] }}
          transition={{ duration: 10, repeat: Infinity }}
          className="absolute bottom-1/4 right-1/4 w-[400px] h-[400px] bg-accent/20 rounded-full blur-3xl"
        />

        <div className="relative z-10 text-center max-w-lg">
          <AcademixyLogo className="h-36 w-auto mx-auto rounded-2xl shadow-glow mb-8" />
          <h2 className="font-display text-4xl font-bold text-secondary-foreground mb-4">
            Excellence in <span className="text-gradient-gold">Education</span>
          </h2>
          <p className="text-lg text-secondary-foreground/70 font-body">
            Managing 500+ schools and 150,000+ students across South Africa.
            Join the leading platform for elite educational institutions.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;
