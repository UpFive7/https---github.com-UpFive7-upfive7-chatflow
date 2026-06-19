import { createFileRoute, Link, Outlet, redirect, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  MessageSquare,
  Users,
  Settings,
  LogOut,
  Inbox,
  LayoutDashboard,
  Tag,
  ListTree,
  Kanban,
  Zap,
  Shield,
  Sparkles,
  Bot,
  Send,
  BarChart3,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app")({
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login" });
  },
  component: AppLayout,
});

const navMain = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/tickets", label: "Atendimentos", icon: Inbox },
  { to: "/board", label: "Kanban", icon: Kanban },
  { to: "/contacts", label: "Contatos", icon: Users },
  { to: "/reports", label: "Relatórios", icon: BarChart3 },
] as const;

const navAutomation = [
  { to: "/chatbot", label: "Chatbot Visual", icon: Bot },
  { to: "/campaigns", label: "Campanhas", icon: Send },
  { to: "/automations", label: "Automações", icon: Zap },
] as const;

const navOrg = [
  { to: "/queues", label: "Filas", icon: ListTree },
  { to: "/tags", label: "Tags", icon: Tag },
  { to: "/quick-replies", label: "Respostas rápidas", icon: Zap },
  { to: "/team", label: "Equipe", icon: Shield },
] as const;

const navConfig = [
  { to: "/channels", label: "Canais", icon: MessageSquare },
  { to: "/settings", label: "Configurações", icon: Settings },
] as const;

function AppLayout() {
  useRealtimeMessages();
  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-background">
        <AppSidebar />
        <div className="flex flex-1 flex-col overflow-hidden">
          <AppHeader />
          <main className="flex-1 overflow-auto">
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

function useRealtimeMessages() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    const ch = supabase
      .channel("rt-app-global")
      .on("postgres_changes", { event: "*", schema: "public", table: "tickets" }, () => {
        qc.invalidateQueries({ queryKey: ["tickets"] });
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (payload) => {
        const m = payload.new as { ticket_id?: string; direction?: string; body?: string | null };
        if (m.ticket_id) qc.invalidateQueries({ queryKey: ["messages", m.ticket_id] });
        qc.invalidateQueries({ queryKey: ["tickets"] });
        // Notificar quando não está na tela de tickets ou conversa diferente
        const currentId = (location.search as { id?: string } | string | undefined);
        const currentIdStr = typeof currentId === "string" ? currentId : currentId?.id ?? "";
        const inTicket = location.pathname === "/tickets" && !!m.ticket_id && currentIdStr === m.ticket_id;
        if (!inTicket && m.direction === "inbound") {
          toast.message("Nova mensagem", {
            description: (m.body ?? "").slice(0, 80) || "Mídia recebida",
            action: m.ticket_id ? { label: "Abrir", onClick: () => navigate({ to: "/tickets", search: { id: m.ticket_id! } }) } : undefined,
          });
        }
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [qc, navigate, location.pathname, location.search]);
}

function AppSidebar() {
  const location = useLocation();
  const isActive = (to: string) => location.pathname === to || location.pathname.startsWith(to + "/");

  const renderGroup = (label: string, items: ReadonlyArray<{ to: string; label: string; icon: typeof Inbox }>) => (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.to);
            return (
              <SidebarMenuItem key={item.to}>
                <SidebarMenuButton asChild isActive={active} tooltip={item.label}>
                  <Link to={item.to} className={cn("gap-2", active && "font-medium")}>
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );

  return (
    <Sidebar collapsible="icon" className="border-r">
      <SidebarHeader>
        <div className="flex items-center gap-2 px-2 py-1.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-primary text-primary-foreground shadow-elegant">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="flex flex-col leading-none group-data-[collapsible=icon]:hidden">
            <span className="text-sm font-semibold tracking-tight">CRM UP</span>
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">WhatsApp Suite</span>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        {renderGroup("Atendimento", navMain)}
        {renderGroup("Automação", navAutomation)}
        {renderGroup("Organização", navOrg)}
        {renderGroup("Configurar", navConfig)}
      </SidebarContent>
      <SidebarFooter>
        <UserMenu />
      </SidebarFooter>
    </Sidebar>
  );
}

function UserMenu() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const initials = (user?.email ?? "?").slice(0, 2).toUpperCase();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-auto w-full justify-start gap-2 px-2 py-1.5">
          <Avatar className="h-7 w-7">
            <AvatarFallback className="bg-primary/10 text-xs text-primary">{initials}</AvatarFallback>
          </Avatar>
          <span className="truncate text-xs group-data-[collapsible=icon]:hidden">{user?.email}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>{user?.email}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/settings"><Settings className="mr-2 h-4 w-4" /> Configurações</Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={async () => {
            await signOut();
            navigate({ to: "/login" });
          }}
        >
          <LogOut className="mr-2 h-4 w-4" /> Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AppHeader() {
  const location = useLocation();
  const all = [...navMain, ...navAutomation, ...navOrg, ...navConfig];
  const current = all.find((n) => location.pathname.startsWith(n.to));
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background/80 px-3 backdrop-blur-md">
      <SidebarTrigger />
      <div className="flex flex-1 items-center gap-2">
        <h1 className="text-sm font-medium text-foreground/80">{current?.label ?? "CRM"}</h1>
      </div>
      <ThemeToggle />
    </header>
  );
}
