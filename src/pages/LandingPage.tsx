import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Sparkles, MessageSquare, Zap, BookOpen, ArrowRight, Check } from "lucide-react";
import { motion } from "framer-motion";

const features = [
  {
    icon: MessageSquare,
    title: "Conversational AI",
    description: "Natural chat interface with streaming responses, markdown support, and multi-session conversations.",
  },
  {
    icon: Zap,
    title: "Task Automation",
    description: "Create automated workflows that run on schedule — monitor websites, summarize news, and more.",
  },
  {
    icon: BookOpen,
    title: "Knowledge Base",
    description: "Upload documents and let AI retrieve answers using semantic search and RAG.",
  },
];

const pricingPlans = [
  {
    name: "Starter",
    price: "$0",
    period: "/month",
    features: ["5 conversations/day", "Basic tools", "1 GB storage", "Community support"],
    cta: "Get Started",
    highlighted: false,
  },
  {
    name: "Pro",
    price: "$29",
    period: "/month",
    features: ["Unlimited conversations", "All tools & integrations", "50 GB storage", "Priority support", "Task automation", "Custom knowledge base"],
    cta: "Start Free Trial",
    highlighted: true,
  },
  {
    name: "Enterprise",
    price: "Custom",
    period: "",
    features: ["Everything in Pro", "SSO & SAML", "Dedicated infrastructure", "Custom integrations", "SLA guarantee"],
    cta: "Contact Sales",
    highlighted: false,
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      {/* Nav */}
      <nav className="flex items-center justify-between px-4 sm:px-6 h-14 sm:h-16 max-w-6xl mx-auto">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg gradient-agent flex items-center justify-center">
            <Sparkles className="h-4 w-4 text-agent-blue-foreground" />
          </div>
          <span className="font-semibold text-lg text-foreground tracking-tight">AI Agent</span>
        </div>
        <div className="flex items-center gap-2 sm:gap-4">
          <Link to="/how-to-use" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
            How to Use
          </Link>
          <Link to="/login" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
            Sign In
          </Link>
          <Button variant="agent" size="sm" asChild>
            <Link to="/app">Get Started</Link>
          </Button>
        </div>
      </nav>

      {/* Hero */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 sm:pt-20 pb-16 sm:pb-24">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="max-w-3xl"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-agent-blue/10 text-agent-blue text-xs font-medium mb-4 sm:mb-6">
            <Sparkles className="h-3 w-3" />
            AI-Powered Agent Platform
          </div>
          <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold text-foreground leading-tight tracking-tight">
            Get more done
            <br />
            <span className="text-gradient-agent">without doing more.</span>
          </h1>
          <p className="text-base sm:text-lg text-muted-foreground mt-4 sm:mt-6 max-w-xl leading-relaxed">
            Your intelligent assistant that plans tasks, uses tools, remembers context,
            and automates workflows — so you can focus on what matters.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 mt-6 sm:mt-8">
            <Button variant="agent" size="xl" asChild>
              <Link to="/app">
                Launch Your AI Agent
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button variant="outline" size="xl" asChild>
              <Link to="/app/chat">Try Demo</Link>
            </Button>
          </div>
        </motion.div>
      </section>

      {/* Features */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16 sm:pb-24">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 sm:gap-6">
          {features.map((feature, i) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 * i }}
              className="bg-card border rounded-xl p-5 sm:p-6"
            >
              <div className="h-10 w-10 rounded-lg bg-agent-blue/10 flex items-center justify-center mb-4">
                <feature.icon className="h-5 w-5 text-agent-blue" />
              </div>
              <h3 className="text-base font-semibold text-foreground mb-2">{feature.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{feature.description}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16 sm:pb-24">
        <div className="text-center mb-8 sm:mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground">Simple, transparent pricing</h2>
          <p className="text-muted-foreground mt-2">Start free, scale as you grow.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 sm:gap-6">
          {pricingPlans.map((plan) => (
            <div
              key={plan.name}
              className={`bg-card border rounded-xl p-5 sm:p-6 ${
                plan.highlighted ? "border-agent-blue ring-1 ring-agent-blue/20" : ""
              }`}
            >
              {plan.highlighted && (
                <span className="inline-block text-xs font-medium gradient-agent text-agent-blue-foreground px-2.5 py-0.5 rounded-full mb-3">
                  Most Popular
                </span>
              )}
              <h3 className="text-lg font-semibold text-foreground">{plan.name}</h3>
              <div className="mt-2 mb-4">
                <span className="text-3xl font-bold text-foreground">{plan.price}</span>
                <span className="text-sm text-muted-foreground">{plan.period}</span>
              </div>
              <ul className="space-y-2 mb-6">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Check className="h-4 w-4 text-agent-green shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>
              <Button
                variant={plan.highlighted ? "agent" : "outline"}
                className="w-full"
              >
                {plan.cta}
              </Button>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t py-6 sm:py-8 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>© 2026 AI Agent. All rights reserved.</span>
          <div className="flex gap-4">
            <a href="#" className="hover:text-foreground transition-colors">Privacy</a>
            <a href="#" className="hover:text-foreground transition-colors">Terms</a>
            <a href="#" className="hover:text-foreground transition-colors">Contact</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
