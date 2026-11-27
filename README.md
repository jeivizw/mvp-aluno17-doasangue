# 🩸 DoaSangue Radar (MVP - Aluno 17)

Aplicativo híbrido mobile-first voltado para conectar hemocentros locais e doadores em situações de estoque crítico por tipo sanguíneo.

## 1. Problema Real (Situação-Problema)
Hemocentros locais sofrem com baixa divulgação de estoques críticos por tipo sanguíneo na região, dificultando a mobilização rápida de doadores compatíveis.

## 2. Escopo do MVP
- **Autenticação:** Login e cadastro de usuários via Supabase Auth.
- **Feed de Pedidos Urgentes (CRUD):** Listagem de campanhas ativas filtráveis por tipo sanguíneo e nível de urgência, com criação, edição e exclusão dos próprios alertas.
- **Ação Nativa (GPS + Notificações):** Captura automática da localização (`latitude` e `longitude`) do hemocentro/alerta via GPS e disparo de notificação local para alertar sobre pedidos críticos.

## 3. Stack Tecnológica
- **Frontend:** React + Vite + Tailwind CSS
- **Mobile Híbrido:** Capacitor
- **Backend / Banco de Dados:** Supabase (PostgreSQL + Auth + RLS)
- **Plugins Nativos:**
  - `@capacitor/geolocation`
  - `@capacitor/local-notifications`


## Protótipo das Telas

![Tela 01 - Login](images/image.png)
![Tela 02 - Pedidos Urgentes](images/tela2.png)
![Tela 03 - Criar Alerta](images/tela3.png)


## 4. Modelagem do Banco de Dados (Supabase)
```sql
create table campanhas_sangue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null,
  hemocentro text not null,
  tipo_sanguineo text not null,
  urgencia text default 'Alta',
  latitude float8,
  longitude float8
);

