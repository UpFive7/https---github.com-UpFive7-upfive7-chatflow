-- Migração para CRM UP WhatsApp completo

-- 1. Pipeline Stages (Etapas do Funil de Vendas)
CREATE TABLE IF NOT EXISTS public.pipeline_stages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    color TEXT,
    order_index INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 2. Opportunities (Oportunidades no Funil)
CREATE TABLE IF NOT EXISTS public.opportunities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    contact_id UUID NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
    stage_id UUID REFERENCES public.pipeline_stages(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    estimated_value DECIMAL(12, 2) DEFAULT 0.00,
    interest TEXT,
    notes TEXT,
    source TEXT,
    status TEXT DEFAULT 'open'::text NOT NULL, -- 'open', 'won', 'lost'
    assigned_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 3. Tasks (Tarefas vinculadas a Leads)
CREATE TABLE IF NOT EXISTS public.tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    contact_id UUID REFERENCES public.contacts(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    due_date TIMESTAMPTZ,
    status TEXT DEFAULT 'pending'::text NOT NULL, -- 'pending', 'completed'
    assigned_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 4. Notes (Anotações internas do Lead)
CREATE TABLE IF NOT EXISTS public.notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    contact_id UUID NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 5. Flows (Chatbots Visuais)
CREATE TABLE IF NOT EXISTS public.flows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    status TEXT DEFAULT 'draft'::text NOT NULL, -- 'draft', 'active', 'inactive'
    trigger_keyword TEXT,
    nodes JSONB DEFAULT '[]'::jsonb NOT NULL,
    edges JSONB DEFAULT '[]'::jsonb NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 6. Flow Executions (Sessões ativas do Chatbot por contato)
CREATE TABLE IF NOT EXISTS public.flow_executions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    flow_id UUID NOT NULL REFERENCES public.flows(id) ON DELETE CASCADE,
    contact_id UUID NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
    current_node_id TEXT,
    status TEXT DEFAULT 'running'::text NOT NULL, -- 'running', 'completed', 'waiting'
    variables JSONB DEFAULT '{}'::jsonb NOT NULL,
    last_activity TIMESTAMPTZ DEFAULT now() NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 7. Automation Rules (Regras de automação)
CREATE TABLE IF NOT EXISTS public.automation_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    trigger_event TEXT NOT NULL, -- 'new_lead', 'keyword', 'stage_changed'
    conditions JSONB DEFAULT '{}'::jsonb NOT NULL,
    action_type TEXT NOT NULL, -- 'apply_tag', 'transfer', 'send_message', 'start_flow'
    action_config JSONB DEFAULT '{}'::jsonb NOT NULL,
    active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 8. Campaigns (Campanhas de disparos em massa)
CREATE TABLE IF NOT EXISTS public.campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    channel_id UUID REFERENCES public.channels(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    status TEXT DEFAULT 'draft'::text NOT NULL, -- 'draft', 'scheduled', 'running', 'paused', 'completed'
    content JSONB NOT NULL, -- Contém o tipo da msg (texto, carrossel, etc) e dados
    scheduled_at TIMESTAMPTZ,
    delay_min INTEGER DEFAULT 5 NOT NULL,
    delay_max INTEGER DEFAULT 15 NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 9. Campaign Recipients (Contatos alvos da campanha)
CREATE TABLE IF NOT EXISTS public.campaign_recipients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
    contact_id UUID NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
    status TEXT DEFAULT 'pending'::text NOT NULL, -- 'pending', 'sent', 'failed', 'replied'
    wa_message_id TEXT,
    sent_at TIMESTAMPTZ,
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 10. Webhook Events (Logs de Webhook recebidos para auditoria e resiliência)
CREATE TABLE IF NOT EXISTS public.webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL,
    payload JSONB NOT NULL,
    processed BOOLEAN DEFAULT false NOT NULL,
    error TEXT,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Habilitar RLS (Row Level Security) em todas as tabelas
ALTER TABLE public.pipeline_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flow_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;

-- Políticas de RLS simples baseadas no tenant (company_id)
-- NOTA: O tenant_id é verificado pelo helper public.current_company_id() já existente no schema original.

CREATE POLICY "Allow select for company" ON public.pipeline_stages FOR ALL USING (company_id = public.current_company_id());
CREATE POLICY "Allow select for company" ON public.opportunities FOR ALL USING (company_id = public.current_company_id());
CREATE POLICY "Allow select for company" ON public.tasks FOR ALL USING (company_id = public.current_company_id());
CREATE POLICY "Allow select for company" ON public.notes FOR ALL USING (company_id = public.current_company_id());
CREATE POLICY "Allow select for company" ON public.flows FOR ALL USING (company_id = public.current_company_id());
CREATE POLICY "Allow select for company" ON public.automation_rules FOR ALL USING (company_id = public.current_company_id());
CREATE POLICY "Allow select for company" ON public.campaigns FOR ALL USING (company_id = public.current_company_id());

-- Inserir Etapas de Funil Padrão (Seed) caso nenhuma exista
-- (Esse bloco é de apoio para quando a migração for executada no banco)
