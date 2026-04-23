create table if not exists user_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  phone_number text not null,
  email text,
  created_at timestamptz default now()
);

-- Index for fast lookup by phone number
create index idx_user_contacts_phone on user_contacts (phone_number);
create index idx_user_contacts_user on user_contacts (user_id);

-- RLS
alter table user_contacts enable row level security;

create policy "Users can view their own contacts"
  on user_contacts for select using (auth.uid() = user_id);

create policy "Users can insert their own contacts"
  on user_contacts for insert with check (auth.uid() = user_id);

create policy "Users can update their own contacts"
  on user_contacts for update using (auth.uid() = user_id);

create policy "Users can delete their own contacts"
  on user_contacts for delete using (auth.uid() = user_id);
