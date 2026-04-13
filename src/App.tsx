import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ThemeProvider } from "@/components/ThemeProvider";
import { NotificationListener } from "@/components/NotificationListener";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import ChatPage from "./pages/ChatPage";
import TasksPage from "./pages/TasksPage";
import KnowledgePage from "./pages/KnowledgePage";
import FilesPage from "./pages/FilesPage";
import NotificationsPage from "./pages/NotificationsPage";
import SettingsPage from "./pages/SettingsPage";
import AdminPage from "./pages/AdminPage";
import AutomationsPage from "./pages/AutomationsPage";
import CalendarPage from "./pages/CalendarPage";
import MarketPage from "./pages/MarketPage";
import HowToUsePage from "./pages/HowToUsePage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <AuthProvider>
            <NotificationListener />
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/how-to-use" element={<HowToUsePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/app" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
              <Route path="/app/chat" element={<ProtectedRoute><ChatPage /></ProtectedRoute>} />
              <Route path="/app/tasks" element={<ProtectedRoute><TasksPage /></ProtectedRoute>} />
              <Route path="/app/knowledge" element={<ProtectedRoute><KnowledgePage /></ProtectedRoute>} />
              <Route path="/app/files" element={<ProtectedRoute><FilesPage /></ProtectedRoute>} />
              <Route path="/app/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
              <Route path="/app/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
              <Route path="/app/automations" element={<ProtectedRoute><AutomationsPage /></ProtectedRoute>} />
              <Route path="/app/calendar" element={<ProtectedRoute><CalendarPage /></ProtectedRoute>} />
              <Route path="/app/market" element={<ProtectedRoute><MarketPage /></ProtectedRoute>} />
              <Route path="/app/admin" element={<ProtectedRoute><AdminPage /></ProtectedRoute>} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
