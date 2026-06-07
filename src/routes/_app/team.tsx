import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Shield, Users } from "lucide-react";

export const Route = createFileRoute("/_app/team")({ component: TeamPage });

type Member = {
  id: string;
  full_name: string | null;
  email: string | null;
  created_at: string;
  roles: { role: string }[];
};

function TeamPage() {
  const { data: members = [], isLoading } = useQuery({
    queryKey: ["team"],
    queryFn: async (): Promise<Member[]> => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id,full_name,email,created_at,roles:user_roles(role)")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as Member[];
    },
  });

  return (
    <div className="space-y-4 p-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Equipe</h1>
        <p className="text-sm text-muted-foreground">Membros da sua empresa e seus papéis.</p>
      </div>

      <Card className="shadow-soft">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="h-4 w-4" /> Membros
              </CardTitle>
              <CardDescription>Para convidar novos, peça que se cadastrem com o e-mail de trabalho.</CardDescription>
            </div>
            <Badge variant="secondary">{members.length}</Badge>
          </div>
        </CardHeader>
        <CardContent className="divide-y">
          {isLoading && <p className="py-6 text-sm text-muted-foreground">Carregando...</p>}
          {members.map((m) => {
            const initials = (m.full_name || m.email || "?").slice(0, 2).toUpperCase();
            const isAdmin = m.roles?.some((r) => r.role === "admin");
            return (
              <div key={m.id} className="flex items-center gap-3 py-3">
                <Avatar className="h-9 w-9">
                  <AvatarFallback className="bg-primary/10 text-xs text-primary">{initials}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{m.full_name || m.email}</div>
                  <div className="truncate text-xs text-muted-foreground">{m.email}</div>
                </div>
                {isAdmin ? (
                  <Badge className="bg-primary/10 text-primary hover:bg-primary/20">
                    <Shield className="mr-1 h-3 w-3" /> Admin
                  </Badge>
                ) : (
                  <Badge variant="secondary">Agente</Badge>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
