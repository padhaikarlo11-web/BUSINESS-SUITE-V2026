-- Singh Motors Suite: schema + security + accounting functions. Run once in Supabase SQL Editor.
create extension if not exists pgcrypto;
create table companies(id uuid primary key default gen_random_uuid(), name text not null, gstin text, pan text, address text,
  state_code text, fy_start date default date_trunc('year',now())::date, created_by uuid default auth.uid(), created_at timestamptz default now());
create table company_members(company_id uuid references companies on delete cascade, user_id uuid references auth.users on delete cascade,
  role text not null check(role in('owner','admin','accountant','staff','viewer')), primary key(company_id,user_id));
create or replace function is_member(c uuid, roles text[] default null) returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from company_members m where m.company_id=c and m.user_id=auth.uid() and (roles is null or m.role=any(roles))) $$;
create table accounts(id uuid primary key default gen_random_uuid(), company_id uuid not null references companies on delete cascade,
  name text not null, type text not null check(type in('asset','liability','income','expense','equity')), unique(company_id,name));
create table parties(id uuid primary key default gen_random_uuid(), company_id uuid not null references companies on delete cascade,
  name text not null, kind text not null check(kind in('customer','vendor','both')), phone text, email text, address text, shipping_address text,
  gstin text, state_code text, credit_limit numeric default 0 check(credit_limit>=0), payment_terms text, notes text,
  account_id uuid references accounts, active boolean default true, created_by uuid default auth.uid(), created_at timestamptz default now(),
  unique(company_id,name));
create table warehouses(id uuid primary key default gen_random_uuid(), company_id uuid not null references companies on delete cascade,
  name text not null, created_at timestamptz default now(), unique(company_id,name));
create table items(id uuid primary key default gen_random_uuid(), company_id uuid not null references companies on delete cascade,
  name text not null, sku text not null, oem_no text, alt_nos text, brand text, vehicle text, category text, unit text default 'Nos',
  hsn text, gst_rate numeric not null default 18 check(gst_rate>=0 and gst_rate<=40), purchase_price numeric default 0 check(purchase_price>=0),
  sale_price numeric default 0 check(sale_price>=0), wholesale_price numeric default 0 check(wholesale_price>=0), min_stock numeric default 0,
  barcode text, description text, active boolean default true, created_by uuid default auth.uid(), created_at timestamptz default now(),
  unique(company_id,sku));
create index on items(company_id,oem_no); create index on items(company_id,name);
create table vouchers(id uuid primary key default gen_random_uuid(), company_id uuid not null references companies on delete cascade,
  type text not null check(type in('sale','purchase','sales_return','purchase_return','receipt','payment')), number text not null, date date not null,
  party_id uuid references parties, supplier_inv_no text, taxable numeric default 0, cgst numeric default 0, sgst numeric default 0, igst numeric default 0,
  total numeric default 0 check(total>=0), paid numeric default 0 check(paid>=0), mode text, notes text,
  status text not null default 'active' check(status in('active','cancelled')), created_by uuid default auth.uid(), created_at timestamptz default now(),
  unique(company_id,type,number));
create table voucher_lines(id uuid primary key default gen_random_uuid(), voucher_id uuid not null references vouchers on delete cascade,
  company_id uuid not null references companies, item_id uuid not null references items, qty numeric not null check(qty>0), rate numeric not null check(rate>=0),
  discount_pct numeric default 0 check(discount_pct between 0 and 100), gst_rate numeric default 0, taxable numeric, tax numeric);
create table stock_movements(id uuid primary key default gen_random_uuid(), company_id uuid not null references companies on delete cascade,
  item_id uuid not null references items, warehouse_id uuid references warehouses, qty numeric not null check(qty<>0), rate numeric default 0,
  kind text not null, voucher_id uuid references vouchers, note text, created_by uuid default auth.uid(), created_at timestamptz default now());
create index on stock_movements(company_id,item_id);
create table journal_entries(id uuid primary key default gen_random_uuid(), company_id uuid not null references companies on delete cascade,
  voucher_id uuid references vouchers, date date not null, narration text, created_by uuid default auth.uid(), created_at timestamptz default now());
create table journal_entry_lines(id uuid primary key default gen_random_uuid(), entry_id uuid not null references journal_entries on delete cascade,
  company_id uuid not null references companies, account_id uuid not null references accounts, debit numeric not null default 0, credit numeric not null default 0,
  check(debit>=0 and credit>=0 and (debit=0 or credit=0)));
create index on journal_entry_lines(company_id,account_id);
create table audit_logs(id bigserial primary key, company_id uuid, user_id uuid default auth.uid(), action text, ref uuid, at timestamptz default now());

create or replace function party_account() returns trigger language plpgsql security definer set search_path=public as $$
declare a uuid; begin
 insert into accounts(company_id,name,type) values(new.company_id,new.name||' (Party)',case when new.kind='vendor' then 'liability' else 'asset' end) returning id into a;
 new.account_id:=a; return new; end $$;
create trigger trg_party_account before insert on parties for each row execute function party_account();

do $$ declare t text; begin
 foreach t in array array['companies','company_members','accounts','parties','warehouses','items','vouchers','voucher_lines','stock_movements','journal_entries','journal_entry_lines','audit_logs'] loop
  execute format('alter table %I enable row level security',t); end loop;
 foreach t in array array['accounts','vouchers','voucher_lines','stock_movements','journal_entries','journal_entry_lines','audit_logs','warehouses'] loop
  execute format('create policy sel on %I for select using(is_member(company_id))',t); end loop;
 foreach t in array array['parties','items'] loop
  execute format('create policy sel on %I for select using(is_member(company_id))',t);
  execute format($f$create policy ins on %I for insert with check(is_member(company_id,array['owner','admin','accountant','staff']))$f$,t);
  execute format($f$create policy upd on %I for update using(is_member(company_id,array['owner','admin','accountant']))$f$,t);
 end loop; end $$;
create policy sel on companies for select using(is_member(id));
create policy upd on companies for update using(is_member(id,array['owner','admin']));
create policy sel on company_members for select using(is_member(company_id));

create or replace function acc(c uuid, nm text) returns uuid language sql stable security definer set search_path=public as $$ select id from accounts where company_id=c and name=nm $$;
create or replace function jl(e uuid,c uuid,a uuid,dr numeric,cr numeric) returns void language sql security definer set search_path=public as
$$ insert into journal_entry_lines(entry_id,company_id,account_id,debit,credit) select e,c,a,dr,cr where dr>0 or cr>0 $$;

create or replace function create_company(nm text, gst text, pan_ text, addr text, st text) returns uuid language plpgsql security definer set search_path=public as $$
declare c uuid; x text[]; begin
 if auth.uid() is null then raise exception 'login required'; end if;
 insert into companies(name,gstin,pan,address,state_code,created_by) values(nm,gst,pan_,addr,st,auth.uid()) returning id into c;
 insert into company_members values(c,auth.uid(),'owner'); insert into warehouses(company_id,name) values(c,'Main');
 foreach x slice 1 in array array[['Cash','asset'],['Bank','asset'],['Stock in Hand','asset'],['Input CGST','asset'],['Input SGST','asset'],['Input IGST','asset'],
  ['Output CGST','liability'],['Output SGST','liability'],['Output IGST','liability'],['Sales','income'],['Purchases','expense'],['Other Expenses','expense'],
  ['Capital','equity'],['Drawings','equity'],['Opening Balance Equity','equity']] loop
  insert into accounts(company_id,name,type) values(c,x[1],x[2]); end loop;
 insert into audit_logs(company_id,action,ref) values(c,'create_company',c); return c; end $$;

create or replace function post_invoice(c uuid, typ text, pid uuid, d date, lines jsonb, paid_ numeric, mode_ text, sinv text, notes_ text)
returns uuid language plpgsql security definer set search_path=public as $$
declare v uuid; je uuid; pa uuid; wh uuid; l jsonb; q numeric; r numeric; dc numeric; gr numeric; tx numeric; tt numeric:=0; tg numeric:=0;
 cg numeric:=0; sg numeric:=0; ig numeric:=0; intra boolean; sgn int; pre text; num text; drp boolean; ba text; gp text; cash uuid; bal numeric; begin
 if not is_member(c,array['owner','admin','accountant','staff']) then raise exception 'Not allowed'; end if;
 if typ not in('sale','purchase','sales_return','purchase_return') then raise exception 'Bad voucher type'; end if;
 if paid_<0 then raise exception 'Paid amount cannot be negative'; end if;
 select account_id into pa from parties where id=pid and company_id=c; if pa is null then raise exception 'Party not found'; end if;
 intra:=coalesce((select state_code from parties where id=pid),'x')=coalesce((select state_code from companies where id=c),'y');
 perform pg_advisory_xact_lock(hashtext(c::text||typ));
 select id into wh from warehouses where company_id=c order by created_at limit 1;
 sgn:=case when typ in('purchase','sales_return') then 1 else -1 end;
 pre:=case typ when 'sale' then 'SAL' when 'purchase' then 'PUR' when 'sales_return' then 'SRT' else 'PRT' end;
 num:=pre||'-'||lpad(((select count(*) from vouchers where company_id=c and type=typ)+1)::text,5,'0');
 insert into vouchers(company_id,type,number,date,party_id,supplier_inv_no,mode,notes) values(c,typ,num,d,pid,sinv,mode_,notes_) returning id into v;
 for l in select * from jsonb_array_elements(lines) loop
  q:=(l->>'qty')::numeric; r:=(l->>'rate')::numeric; dc:=coalesce((l->>'disc')::numeric,0);
  select gst_rate into gr from items where id=(l->>'item_id')::uuid and company_id=c; if gr is null then raise exception 'Item not found'; end if;
  tx:=round(q*r*(1-dc/100),2); tt:=tt+tx; tg:=tg+round(tx*gr/100,2);
  insert into voucher_lines(voucher_id,company_id,item_id,qty,rate,discount_pct,gst_rate,taxable,tax) values(v,c,(l->>'item_id')::uuid,q,r,dc,gr,tx,round(tx*gr/100,2));
  insert into stock_movements(company_id,item_id,warehouse_id,qty,rate,kind,voucher_id) values(c,(l->>'item_id')::uuid,wh,sgn*q,r,typ,v);
 end loop;
 if tt<=0 then raise exception 'Invoice is empty'; end if;
 if intra then cg:=round(tg/2,2); sg:=tg-cg; else ig:=tg; end if;
 if paid_>tt+tg then raise exception 'Paid amount exceeds invoice total'; end if;
 update vouchers set taxable=tt,cgst=cg,sgst=sg,igst=ig,total=tt+tg,paid=paid_ where id=v;
 insert into journal_entries(company_id,voucher_id,date,narration) values(c,v,d,typ||' '||num) returning id into je;
 drp:=typ in('sale','purchase_return'); ba:=case when typ in('sale','sales_return') then 'Sales' else 'Purchases' end;
 gp:=case when typ in('sale','sales_return') then 'Output ' else 'Input ' end;
 if drp then perform jl(je,c,pa,tt+tg,0); perform jl(je,c,acc(c,ba),0,tt); perform jl(je,c,acc(c,gp||'CGST'),0,cg); perform jl(je,c,acc(c,gp||'SGST'),0,sg); perform jl(je,c,acc(c,gp||'IGST'),0,ig);
 else perform jl(je,c,acc(c,ba),tt,0); perform jl(je,c,acc(c,gp||'CGST'),cg,0); perform jl(je,c,acc(c,gp||'SGST'),sg,0); perform jl(je,c,acc(c,gp||'IGST'),ig,0); perform jl(je,c,pa,0,tt+tg); end if;
 if paid_>0 then cash:=acc(c,case when mode_='Cash' then 'Cash' else 'Bank' end);
  if drp then perform jl(je,c,cash,paid_,0); perform jl(je,c,pa,0,paid_); else perform jl(je,c,pa,paid_,0); perform jl(je,c,cash,0,paid_); end if; end if;
 select sum(debit)-sum(credit) into bal from journal_entry_lines where entry_id=je; if bal<>0 then raise exception 'Journal not balanced'; end if;
 insert into audit_logs(company_id,action,ref) values(c,'post_'||typ,v); return v; end $$;

create or replace function post_payment(c uuid, typ text, pid uuid, d date, amt numeric, mode_ text, notes_ text) returns uuid language plpgsql security definer set search_path=public as $$
declare v uuid; je uuid; pa uuid; cash uuid; num text; begin
 if not is_member(c,array['owner','admin','accountant','staff']) then raise exception 'Not allowed'; end if;
 if typ not in('receipt','payment') or amt<=0 then raise exception 'Bad payment'; end if;
 select account_id into pa from parties where id=pid and company_id=c; if pa is null then raise exception 'Party not found'; end if;
 perform pg_advisory_xact_lock(hashtext(c::text||typ));
 num:=case typ when 'receipt' then 'RCT' else 'PAY' end||'-'||lpad(((select count(*) from vouchers where company_id=c and type=typ)+1)::text,5,'0');
 insert into vouchers(company_id,type,number,date,party_id,total,paid,mode,notes) values(c,typ,num,d,pid,amt,amt,mode_,notes_) returning id into v;
 insert into journal_entries(company_id,voucher_id,date,narration) values(c,v,d,typ||' '||num) returning id into je;
 cash:=acc(c,case when mode_='Cash' then 'Cash' else 'Bank' end);
 if typ='receipt' then perform jl(je,c,cash,amt,0); perform jl(je,c,pa,0,amt); else perform jl(je,c,pa,amt,0); perform jl(je,c,cash,0,amt); end if;
 insert into audit_logs(company_id,action,ref) values(c,'post_'||typ,v); return v; end $$;

create or replace function post_opening_account(c uuid, a uuid, amt numeric, dr boolean) returns void language plpgsql security definer set search_path=public as $$
declare je uuid; o uuid:=acc(c,'Opening Balance Equity'); begin
 if not is_member(c,array['owner','admin','accountant']) then raise exception 'Not allowed'; end if; if amt<=0 then return; end if;
 insert into journal_entries(company_id,date,narration) values(c,current_date,'Opening balance') returning id into je;
 perform jl(je,c,a,case when dr then amt else 0 end,case when dr then 0 else amt end); perform jl(je,c,o,case when dr then 0 else amt end,case when dr then amt else 0 end); end $$;
create or replace function post_opening_stock(c uuid, i uuid, q numeric, r numeric) returns void language plpgsql security definer set search_path=public as $$
begin
 if not is_member(c,array['owner','admin','accountant']) then raise exception 'Not allowed'; end if; if q<=0 or r<0 then raise exception 'Bad opening stock'; end if;
 insert into stock_movements(company_id,item_id,warehouse_id,qty,rate,kind,note) values(c,i,(select id from warehouses where company_id=c limit 1),q,r,'opening','Opening stock');
 perform post_opening_account(c,acc(c,'Stock in Hand'),round(q*r,2),true); end $$;

create view item_stock with(security_invoker=true) as
 select i.id,i.company_id,i.sku,i.name,i.min_stock,coalesce(sum(m.qty),0) qty,
 coalesce(sum(m.qty*m.rate) filter(where m.qty>0),0)/nullif(coalesce(sum(m.qty) filter(where m.qty>0),0),0) avg_cost
 from items i left join stock_movements m on m.item_id=i.id group by i.id;
create view trial_balance with(security_invoker=true) as
 select a.company_id,a.id account_id,a.name,a.type,coalesce(sum(l.debit),0) debit,coalesce(sum(l.credit),0) credit
 from accounts a left join journal_entry_lines l on l.account_id=a.id group by a.id;
grant execute on function create_company,post_invoice,post_payment,post_opening_account,post_opening_stock to authenticated;
revoke execute on function jl,acc from public,anon,authenticated;
