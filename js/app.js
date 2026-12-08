const sb=supabase.createClient(CONFIG.url,CONFIG.key);const R=document.getElementById('root');
let co=null,tab='dash',cos=[];const $=s=>document.querySelector(s);
const m=n=>Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const e=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fail=x=>{if(x.error){alert(x.error.message);return true}};
const tbl=(h,rows)=>`<table><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')||'<tr><td>Nothing here yet.</td></tr>'}</table>`;
const q=t=>sb.from(t).select('*').eq('company_id',co.id);
function login(msg=''){R.innerHTML=`<div class="card login"><h2>Singh Motors Suite</h2><p class="bad">${msg}</p><div class="row"><input id="em" type="email" placeholder="Email"><input id="pw" type="password" placeholder="Password"></div>
<div class="row"><button id="in">Log in</button><button class="alt" id="up">Create account</button><button class="alt" id="rs">Forgot password</button></div></div>`;
$('#in').onclick=async()=>{const r=await sb.auth.signInWithPassword({email:$('#em').value,password:$('#pw').value});r.error?login(r.error.message):boot()};
$('#up').onclick=async()=>{const r=await sb.auth.signUp({email:$('#em').value,password:$('#pw').value});r.error?login(r.error.message):login('Account created. Check your email if confirmation is on, then log in.')};
$('#rs').onclick=async()=>{await sb.auth.resetPasswordForEmail($('#em').value,{redirectTo:location.href});login('If the email exists, a reset link was sent.')}}
async function boot(){const{data:s}=await sb.auth.getSession();if(!s.session)return login();
const r=await sb.from('companies').select('*').order('created_at');cos=r.data||[];if(!cos.length)return newCo();
co=cos.find(c=>c.id===localStorage.co)||cos[0];shell()}
function newCo(){R.innerHTML=`<div class="card login"><h2>Create a company</h2><div class="row"><input id="n" placeholder="Company name" value="Singh Motors"><input id="g" placeholder="GSTIN"><input id="p" placeholder="PAN"><input id="a" placeholder="Address"><input id="s" placeholder="State code (Delhi = 07)" value="07"></div><button id="go">Create</button></div>`;
$('#go').onclick=async()=>{const r=await sb.rpc('create_company',{nm:$('#n').value,gst:$('#g').value,pan_:$('#p').value,addr:$('#a').value,st:$('#s').value});if(!fail(r))boot()}}
const tabs={dash:'Dashboard',items:'Items & Stock',parties:'Customers / Vendors',sale:'New Sale',purchase:'New Purchase',pay:'Payments & Receipts',open:'Opening Balances',rep:'Reports'};
function shell(){R.innerHTML=`<div id="app"><nav><h1>Singh Motors Suite</h1><select id="cs" style="width:100%;margin-bottom:8px">${cos.map(c=>`<option value="${c.id}" ${c.id===co.id?'selected':''}>${e(c.name)}</option>`).join('')}<option value="+">+ New company</option></select>
${Object.entries(tabs).map(([k,v])=>`<a data-t="${k}" class="${k===tab?'on':''}">${v}</a>`).join('')}<a id="lo">Log out</a></nav><main id="mn"></main></div>`;
$('#cs').onchange=x=>x.target.value==='+'?newCo():(localStorage.co=x.target.value,boot());
document.querySelectorAll('nav a[data-t]').forEach(a=>a.onclick=()=>{tab=a.dataset.t;shell()});$('#lo').onclick=async()=>{await sb.auth.signOut();login()};views[tab]($('#mn'))}
const views={
async dash(el){const[tb,st,v]=await Promise.all([q('trial_balance'),q('item_stock'),q('vouchers').order('created_at',{ascending:false}).limit(10)]);const T=tb.data||[];
const bal=n=>T.filter(a=>a.name===n).reduce((s,a)=>s+a.debit-a.credit,0);const low=(st.data||[]).filter(i=>i.qty<=i.min_stock);
const recv=T.filter(a=>a.name.endsWith('(Party)')&&a.type==='asset').reduce((s,a)=>s+a.debit-a.credit,0),pay=T.filter(a=>a.name.endsWith('(Party)')&&a.type==='liability').reduce((s,a)=>s+a.credit-a.debit,0);
const val=(st.data||[]).reduce((s,i)=>s+i.qty*(i.avg_cost||0),0);
el.innerHTML=`<h2>${e(co.name)}</h2><div class="row">${[['Sales (net)',-bal('Sales')],['Purchases (net)',bal('Purchases')],['Cash',bal('Cash')],['Bank',bal('Bank')],['Customers owe',recv],['We owe vendors',pay],['Stock value (avg cost)',val]].map(([a,b])=>`<div class="card kpi">${a}<b>₹ ${m(b)}</b></div>`).join('')}</div>
<div class="card"><b>Low stock (${low.length})</b>${tbl(['SKU','Item','Stock','Min'],low.map(i=>[e(i.sku),e(i.name),i.qty,i.min_stock]))}</div>
<div class="card"><b>Recent vouchers</b>${tbl(['No.','Type','Date','Total'],(v.data||[]).map(x=>[x.number,x.type,x.date,m(x.total)]))}</div>`},
async items(el){const s=await q('item_stock').order('name');
el.innerHTML=`<div class="card"><b>Add item</b><div class="row">${['name','sku','oem_no','alt_nos','brand','vehicle','category','hsn'].map(f=>`<input id="i_${f}" placeholder="${f}">`).join('')}<input id="i_gst" type="number" placeholder="GST %" value="18"><input id="i_pp" type="number" placeholder="Purchase price"><input id="i_sp" type="number" placeholder="Sale price"><input id="i_min" type="number" placeholder="Min stock"><input id="i_oq" type="number" placeholder="Opening qty"></div><button id="ai">Save item</button></div>
<div class="card"><input id="sr" placeholder="Search name / SKU / OEM / alternate no."><div id="il"></div></div>`;
const all=(await q('items')).data||[];const stk=Object.fromEntries((s.data||[]).map(x=>[x.id,x]));
const draw=t=>{t=t.toLowerCase();$('#il').innerHTML=tbl(['SKU','Item','OEM','Brand','Sale ₹','GST','Stock'],all.filter(i=>[i.name,i.sku,i.oem_no,i.alt_nos].join(' ').toLowerCase().includes(t)).map(i=>[e(i.sku),e(i.name),e(i.oem_no),e(i.brand),m(i.sale_price),i.gst_rate+'%',`<span class="${stk[i.id]?.qty<0?'bad':''}">${stk[i.id]?.qty??0}</span>`]))};draw('');$('#sr').oninput=x=>draw(x.target.value);
$('#ai').onclick=async()=>{const v=k=>$('#i_'+k).value;const r=await sb.from('items').insert({company_id:co.id,name:v('name'),sku:v('sku'),oem_no:v('oem_no'),alt_nos:v('alt_nos'),brand:v('brand'),vehicle:v('vehicle'),category:v('category'),hsn:v('hsn'),gst_rate:+v('gst')||0,purchase_price:+v('pp')||0,sale_price:+v('sp')||0,min_stock:+v('min')||0}).select().single();
if(fail(r))return;if(+v('oq')>0&&fail(await sb.rpc('post_opening_stock',{c:co.id,i:r.data.id,q:+v('oq'),r:+v('pp')||0})))return;views.items(el)}},
async parties(el){const p=await q('parties').order('name');const tb=Object.fromEntries(((await q('trial_balance')).data||[]).map(a=>[a.account_id,a.debit-a.credit]));
el.innerHTML=`<div class="card"><b>Add party</b><div class="row"><input id="p_name" placeholder="Name"><select id="p_kind"><option>customer</option><option>vendor</option><option>both</option></select><input id="p_phone" placeholder="Phone"><input id="p_gstin" placeholder="GSTIN"><input id="p_st" placeholder="State code" value="07"><input id="p_addr" placeholder="Address"><input id="p_ob" type="number" placeholder="Opening balance ₹"></div><button id="ap">Save party</button></div>
<div class="card">${tbl(['Name','Type','Phone','GSTIN','Balance ₹ (positive = they owe us)'],(p.data||[]).map(x=>[e(x.name),x.kind,e(x.phone),e(x.gstin),m(tb[x.account_id])]))}</div>`;
$('#ap').onclick=async()=>{const v=k=>$('#p_'+k).value;const r=await sb.from('parties').insert({company_id:co.id,name:v('name'),kind:v('kind'),phone:v('phone'),gstin:v('gstin'),state_code:v('st'),address:v('addr')}).select().single();
if(fail(r))return;if(+v('ob')>0&&fail(await sb.rpc('post_opening_account',{c:co.id,a:r.data.account_id,amt:+v('ob'),dr:r.data.kind!=='vendor'})))return;views.parties(el)}},
async sale(el){return invForm(el,'sale')},async purchase(el){return invForm(el,'purchase')},
async pay(el){const p=(await q('parties')).data||[];el.innerHTML=`<div class="card"><b>Receipt / Payment</b><div class="row"><select id="y"><option value="receipt">Receipt (from customer)</option><option value="payment">Payment (to vendor)</option></select><select id="pp">${p.map(x=>`<option value="${x.id}">${e(x.name)}</option>`).join('')}</select><input id="d" type="date" value="${new Date().toISOString().slice(0,10)}"><input id="am" type="number" placeholder="Amount ₹"><select id="md"><option>Cash</option><option>Bank</option><option>UPI</option></select></div><button id="go">Post</button></div>`;
$('#go').onclick=async()=>{if(!fail(await sb.rpc('post_payment',{c:co.id,typ:$('#y').value,pid:$('#pp').value,d:$('#d').value,amt:+$('#am').value,mode_:$('#md').value,notes_:''})))alert('Posted')}},
async open(el){const a=((await q('accounts')).data||[]).filter(x=>['Cash','Bank'].includes(x.name));el.innerHTML=`<div class="card"><b>Opening cash / bank</b><p>Parties and stock: enter opening amounts when you add them.</p><div class="row"><select id="ac">${a.map(x=>`<option value="${x.id}">${x.name}</option>`).join('')}</select><input id="am" type="number" placeholder="Amount ₹"></div><button id="go">Save</button></div>`;
$('#go').onclick=async()=>{if(!fail(await sb.rpc('post_opening_account',{c:co.id,a:$('#ac').value,amt:+$('#am').value,dr:true})))alert('Saved')}},
async rep(el){const t=((await q('trial_balance').order('type')).data||[]);const D=t.reduce((s,a)=>s+a.debit,0),C=t.reduce((s,a)=>s+a.credit,0);
el.innerHTML=`<div class="card"><b>Trial balance</b> <button class="alt" id="ex">Export CSV</button>${tbl(['Account','Type','Debit','Credit'],t.map(a=>[e(a.name),a.type,m(a.debit),m(a.credit)]).concat([['<b>Total</b>','',`<b>${m(D)}</b>`,`<b>${m(C)}</b>`]]))}<p class="${D===C?'':'bad'}">${D===C?'Books are balanced.':'NOT balanced. Do not rely on these books.'}</p></div>`;
$('#ex').onclick=()=>{const c='Account,Type,Debit,Credit\n'+t.map(a=>[a.name,a.type,a.debit,a.credit].map(x=>'"'+x+'"').join(',')).join('\n');const l=document.createElement('a');l.href=URL.createObjectURL(new Blob([c]));l.download='trial-balance.csv';l.click()}}};
async function invForm(el,typ){const p=(await q('parties')).data||[],it=(await q('items')).data||[];let L=[];
el.innerHTML=`<div class="card"><b>New ${typ}</b><div class="row"><select id="pa">${p.map(x=>`<option value="${x.id}">${e(x.name)}</option>`).join('')}</select><input id="d" type="date" value="${new Date().toISOString().slice(0,10)}">${typ==='purchase'?'<input id="si" placeholder="Supplier invoice no.">':''}</div>
<div class="row"><select id="it">${it.map(x=>`<option value="${x.id}">${e(x.sku)} - ${e(x.name)}</option>`).join('')}</select><input id="qt" type="number" placeholder="Qty"><input id="rt" type="number" placeholder="Rate (ex-GST)"><input id="dc" type="number" placeholder="Disc %"><button class="alt" id="ad">Add line</button></div><div id="ln"></div>
<div class="row"><input id="pd" type="number" placeholder="Paid now ₹"><select id="md"><option>Cash</option><option>Bank</option><option>UPI</option></select><button id="go">Post ${typ}</button></div></div>`;
$('#it').onchange=()=>{const i=it.find(x=>x.id===$('#it').value);if(i)$('#rt').value=typ==='sale'?i.sale_price:i.purchase_price};$('#it').onchange();
$('#ad').onclick=()=>{L.push({item_id:$('#it').value,qty:+$('#qt').value,rate:+$('#rt').value,disc:+$('#dc').value||0});$('#ln').innerHTML=tbl(['Item','Qty','Rate','Disc'],L.map(l=>[e(it.find(x=>x.id===l.item_id).name),l.qty,l.rate,l.disc]))};
$('#go').onclick=async()=>{if(!L.length)return alert('Add at least one line');if(typ==='sale'){const s=(await q('item_stock')).data||[];
for(const l of L){const x=s.find(a=>a.id===l.item_id);if(x&&x.qty<l.qty&&!confirm('Stock will go negative for an item. Continue?'))return}}
const r=await sb.rpc('post_invoice',{c:co.id,typ,pid:$('#pa').value,d:$('#d').value,lines:L,paid_:+$('#pd').value||0,mode_:$('#md').value,sinv:$('#si')?.value||'',notes_:''});if(!fail(r)){alert('Posted');views[typ](el)}}}
boot();
