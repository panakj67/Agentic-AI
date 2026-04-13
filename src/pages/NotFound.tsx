import { useLocation, Link } from "react-router-dom";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Sparkles } from "lucide-react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_hsl(var(--agent-blue)/0.08),_transparent_55%)]" />
      <div className="spotlight-glow" aria-hidden="true" />

      <div className="relative z-10 mx-auto flex max-h-screen min-h-screen max-w-4xl flex-col items-center justify-center px-6 py-16 text-center">
        <div className="inline-flex items-center gap-2 rounded-full bg-agent-blue/10 px-3 py-1 text-xs font-semibold text-agent-blue">
          <Sparkles className="h-3 w-3" />
          AI Agent
        </div>

        <div className="mt-8 flex items-center justify-center gap-4 text-[88px] font-semibold text-foreground sm:text-[120px]">
          <span className="leading-none">4</span>
          <SadFace />
          <span className="leading-none">4</span>
        </div>

        <h1 className="mt-6 text-2xl font-semibold text-foreground sm:text-3xl">
          We could not find the page you are looking for
        </h1>
        <p className="mt-3 max-w-xl text-sm text-muted-foreground sm:text-base">
          The link might be broken or the page may have been moved. Let’s get you back to a safe place.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button variant="agent" size="lg" asChild>
            <Link to="/">Back to Home</Link>
          </Button>
          <Button variant="outline" size="lg" asChild>
            <Link to="/app">Go to Dashboard</Link>
          </Button>
        </div>
      </div>
    </div>
  );
};

export default NotFound;

const SadFace = () => (
  <div className="flex items-center justify-center">
    <svg
      viewBox="0 0 120 120"
      className="h-16 w-16 text-agent-blue sm:h-20 sm:w-20"
      role="img"
      aria-label="Sad face"
    >
      <circle cx="60" cy="60" r="48" fill="none" stroke="currentColor" strokeWidth="8" />
      <circle cx="45" cy="52" r="6" fill="currentColor" />
      <circle cx="75" cy="52" r="6" fill="currentColor" />
      <path d="M42 80c8-10 28-10 36 0" stroke="currentColor" strokeWidth="8" strokeLinecap="round" fill="none" />
      <path d="M60 62c0 6-4 10-10 10" stroke="currentColor" strokeWidth="8" strokeLinecap="round" fill="none" />
    </svg>
  </div>
);
