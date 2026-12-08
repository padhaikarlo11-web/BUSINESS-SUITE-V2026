# Singh Motors Suite (foundation version)
Honest status: this is a working FOUNDATION, not the full BUSY replacement. It is UNTESTED against a live Supabase project. Test with dummy data first.
## Built
Login/signup/password reset, multi-company with roles + RLS, items (SKU/OEM/alternate search), parties, sales/purchase/returns (GST split CGST+SGST or IGST, atomic, numbered, stock ledger + double-entry), receipts/payments, opening balances (no fake invoices), trial balance (CSV), dashboard.
## Not built yet
Payment-to-invoice allocation, cancellations, stock adjustments, multiple warehouses UI, financial year UI, P&L, balance sheet, GST registers, ageing, party statements, PDF invoices, attachments, user-invite screen, realtime refresh.
## Setup
1. supabase.com > New project. Save the database password.
2. SQL Editor > paste all of `sql/01_schema.sql` > Run. It should say Success.
3. Project Settings > API: copy Project URL and the **anon/public** key (never service_role).
4. Authentication > URL Configuration: set Site URL to your GitHub Pages address (step 6).
5. Copy `js/config.sample.js` to `js/config.js`, paste URL and key. (The anon key is safe to be public; RLS protects data.)
6. GitHub: new repo > upload all files (including js/config.js; remove it from .gitignore first) > Settings > Pages > Deploy from branch `main` / root. Open the URL it shows.
7. Open site > Create account > create company > add parties/items with opening amounts > Opening Balances for cash/bank.
GST outputs need CA verification; this is not a validated return.
