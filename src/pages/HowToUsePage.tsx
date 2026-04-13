import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  MessageSquare, Zap, BookOpen, ArrowLeft, Mail, Calendar,
  Search, Bell, TrendingUp, Newspaper, Plane, Bot, FileText,
  CheckCircle2, ArrowRight, Sparkles, Shield, Clock
} from "lucide-react";
import { motion } from "framer-motion";

const steps = [
  {
    step: 1,
    icon: Bot,
    title: "Start a Conversation",
    description: "Head to the AI Chat and ask anything — your assistant understands natural language and can perform actions on your behalf.",
    details: [
      "Multi-session conversations with full history",
      "Markdown-rendered responses with code blocks",
      "Real-time streaming for instant feedback",
    ],
    color: "from-blue-500 to-indigo-600",
    badge: "Core",
  },
  {
    step: 2,
    icon: CheckCircle2,
    title: "Manage Tasks",
    description: "Create, update, and track tasks using chat or the dedicated Tasks page. Set priorities, statuses, and stay organized.",
    details: [
      "Say \"Add a task: Review proposal\" in chat",
      "Filter by status: pending, in progress, completed",
      "Prioritize with low, medium, or high levels",
    ],
    color: "from-emerald-500 to-green-600",
    badge: "Productivity",
  },
  {
    step: 3,
    icon: Mail,
    title: "Connect Gmail & Calendar",
    description: "Link your Google account to read, send, and reply to emails — plus manage your calendar events, all through AI.",
    details: [
      "Read inbox: \"Show my latest emails\"",
      "Send email: \"Email john@example.com about the meeting\"",
      "Calendar: \"What's on my schedule this week?\"",
    ],
    color: "from-red-500 to-rose-600",
    badge: "Integration",
  },
  {
    step: 4,
    icon: Zap,
    title: "Automate Workflows",
    description: "Set up recurring automations that run on a schedule — monitor websites, summarize news, send daily reports, and more.",
    details: [
      "\"Every Monday, summarize my unread emails\"",
      "Custom cron schedules for precise timing",
      "Results delivered as in-app notifications",
    ],
    color: "from-amber-500 to-orange-600",
    badge: "Automation",
  },
  {
    step: 5,
    icon: BookOpen,
    title: "Build a Knowledge Base",
    description: "Upload documents (PDF, TXT, etc.) and let the AI search through them to answer questions using your own data.",
    details: [
      "Upload PDFs, text files, and documents",
      "Ask questions about your uploaded content",
      "AI-powered semantic search across all files",
    ],
    color: "from-purple-500 to-violet-600",
    badge: "Knowledge",
  },
  {
    step: 6,
    icon: TrendingUp,
    title: "Track Stocks & News",
    description: "Search real-time stock prices across global exchanges and browse curated news from top RSS sources — no API key needed.",
    details: [
      "\"What's the price of TCS?\" — instant stock data in ₹",
      "News aggregated from BBC, TechCrunch, CNBC & more",
      "Category filters: Tech, Business, Science, Sports",
    ],
    color: "from-cyan-500 to-teal-600",
    badge: "Market",
  },
  {
    step: 7,
    icon: Search,
    title: "Search the Web",
    description: "Ask for current events, facts, or research — the AI uses real-time web search powered by Tavily to find answers.",
    details: [
      "\"What's happening with AI regulation?\"",
      "Returns sourced results with links",
      "Combines web data with AI reasoning",
    ],
    color: "from-sky-500 to-blue-600",
    badge: "Search",
  },
  {
    step: 8,
    icon: Bell,
    title: "Set Reminders & Notifications",
    description: "Schedule time-based reminders that appear as in-app notifications. Never miss a deadline or follow-up again.",
    details: [
      "\"Remind me in 30 minutes to call the client\"",
      "\"Remind me tomorrow at 9am about the report\"",
      "All reminders delivered as notifications",
    ],
    color: "from-pink-500 to-fuchsia-600",
    badge: "Reminders",
  },
];

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, delay: i * 0.08 },
  }),
};

export default function HowToUsePage() {
  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      {/* Nav */}
      <nav className="flex items-center justify-between px-4 sm:px-6 h-14 sm:h-16 max-w-6xl mx-auto">
        <Link to="/" className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-4 w-4" />
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg gradient-agent flex items-center justify-center">
              <Sparkles className="h-4 w-4 text-agent-blue-foreground" />
            </div>
            <span className="font-semibold text-lg text-foreground tracking-tight">AI Agent</span>
          </div>
        </Link>
        <div className="flex items-center gap-2 sm:gap-4">
          <Link to="/login" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
            Sign In
          </Link>
          <Button variant="agent" size="sm" asChild>
            <Link to="/app">Get Started</Link>
          </Button>
        </div>
      </nav>

      {/* Hero */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 pt-10 sm:pt-16 pb-10 sm:pb-14 text-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-agent-blue/10 text-agent-blue text-xs font-medium mb-4">
            <FileText className="h-3 w-3" />
            Step-by-Step Guide
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold text-foreground leading-tight tracking-tight">
            How to use{" "}
            <span className="text-gradient-agent">AI Agent</span>
          </h1>
          <p className="text-base sm:text-lg text-muted-foreground mt-4 max-w-2xl mx-auto leading-relaxed">
            From chatting with AI to automating your workflows — here's everything you can do, explained step by step.
          </p>
        </motion.div>
      </section>

      {/* Steps */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 pb-16 sm:pb-24">
        <div className="space-y-6">
          {steps.map((step, i) => (
            <motion.div
              key={step.step}
              custom={i}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, margin: "-40px" }}
              variants={fadeUp}
              className="group relative"
            >
              <div className="flex gap-4 sm:gap-6">
                {/* Step number line */}
                <div className="flex flex-col items-center shrink-0">
                  <div className={`h-12 w-12 sm:h-14 sm:w-14 rounded-2xl bg-gradient-to-br ${step.color} flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform duration-300`}>
                    <step.icon className="h-6 w-6 sm:h-7 sm:w-7 text-primary-foreground" />
                  </div>
                  {i < steps.length - 1 && (
                    <div className="w-0.5 flex-1 mt-3 bg-border group-hover:bg-primary/30 transition-colors" />
                  )}
                </div>

                {/* Content */}
                <div className="flex-1 pb-8 sm:pb-10">
                  <div className="flex items-center gap-2 mb-1.5">
                    <Badge variant="outline" className="text-[10px] font-medium uppercase tracking-wider">
                      Step {step.step}
                    </Badge>
                    <Badge className="text-[10px] bg-agent-blue/10 text-agent-blue border-0 hover:bg-agent-blue/20">
                      {step.badge}
                    </Badge>
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold text-foreground mb-2 leading-tight">
                    {step.title}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed mb-3 max-w-2xl">
                    {step.description}
                  </p>
                  <div className="bg-card border rounded-xl p-4 space-y-2">
                    {step.details.map((detail, j) => (
                      <div key={j} className="flex items-start gap-2.5 text-sm">
                        <CheckCircle2 className="h-4 w-4 text-agent-green shrink-0 mt-0.5" />
                        <span className="text-foreground/80">{detail}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 pb-16 sm:pb-24">
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          className="gradient-agent rounded-2xl p-8 sm:p-12 text-center"
        >
          <Shield className="h-10 w-10 mx-auto text-agent-blue-foreground mb-4" />
          <h2 className="text-2xl sm:text-3xl font-bold text-agent-blue-foreground mb-3">
            Ready to get started?
          </h2>
          <p className="text-agent-blue-foreground/80 mb-6 max-w-lg mx-auto">
            Sign up for free and unlock the full power of your AI-powered workspace.
          </p>
          <Button size="xl" variant="outline" className="bg-background/10 border-agent-blue-foreground/30 text-agent-blue-foreground hover:bg-background/20" asChild>
            <Link to="/app">
              Launch AI Agent
              <ArrowRight className="h-4 w-4 ml-1" />
            </Link>
          </Button>
        </motion.div>
      </section>

      {/* Footer */}
      <footer className="border-t py-6 sm:py-8 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>© 2026 AI Agent. All rights reserved.</span>
          <div className="flex gap-4">
            <Link to="/" className="hover:text-foreground transition-colors">Home</Link>
            <a href="#" className="hover:text-foreground transition-colors">Privacy</a>
            <a href="#" className="hover:text-foreground transition-colors">Terms</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
