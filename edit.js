// Edit screens. Loaded after app.js; replaces the add-only screens with add + edit.
const today=()=>new Date().toISOString().slice(0,10);
const lab=(l,id,v,t='text')=>`<label style="display:flex;flex-direction:column;font-size:12px;gap:2px">${l}<input id="${id}" type="${t}" step="any" value="${e(v??'')}"></label>`;
const sel=(l,id,opts)=>`<label style="display:flex;flex-direction:column;font-size:12px;gap:2px">${l}<select id="${id}">${opts}</select></label>`;
const openAmt=async(tag,acct)=>{const r=await sb.from('journal_entries').select('journal_entry_lines(debit,credit,account_id)').eq('opening_for',tag);
 return(r.data||[]).flatMap(j=>j.journal_entry_lines).filter(l=>l.account_id===acct).reduce((s,l)=>s+l.debit-l.credit,0)};
Object.assign(tabs,{vch:'All Vouchers (edit)',co:'Company Settings'});

views.items=async function(el){
 const[s,a]=await Promise.all([q('item_stock'),q('items').order('name')]);const stk=Object.fromEntries((s.data||[]).map(x=>[x.id,x]));const all=a.data||[];
 el.innerHTML='<div class="card" id="fm"></div><div class="card"><input id="sr" placeholder="Search name / SKU / OEM / alternate no."><div id="il"></div></div>';
 const T=[['name','Name'],['sku','SKU / Part no.'],['oem_no','OEM no.'],['alt_nos','Alternate nos.'],['brand','Brand'],['vehicle','Vehicle / model'],['category','Category'],['hsn','HSN'],['unit','Unit'],['barcode','Barcode']];
 const N=[['gst_rate','GST %'],['purchase_price','Purchase price'],['sale_price','Sale price'],['wholesale_price','Wholesale price'],['min_stock','Min stock']];
 const form=async it=>{it=it||{};let o0=0;if(it.id)o0=((await q('stock_movements').eq('item_id',it.id).eq('kind','opening')).data||[]).reduce((x,y)=>x+y.qty,0);
  $('#fm').innerHTML=`<b>${it.id?'Edit item':'Add item'}</b><div class="row">${T.map(([f,l])=>lab(l,'i_'+f,it[f])).join('')}${N.map(([f,l])=>lab(l,'i_'+f,it[f],'number')).join('')}${lab('Opening qty (valued at purchase price)','i_oq',o0||'','number')}</div><button id="sv">Save</button> ${it.id?'<button class="alt" id="cn">Cancel edit</button>':''}`;
  $('#sv').onclick=async()=>{const p={};T.forEach(([f])=>p[f]=$('#i_'+f).value);N.forEach(([f])=>p[f]=+$('#i_'+f).value||0);
   const r=it.id?await sb.from('items').update(p).eq('id',it.id).select().single():await sb.from('items').insert({...p,company_id:co.id}).select().single();
   if(fail(r))return;const nq=+$('#i_oq').value||0;if((nq!==o0||it.id&&p.purchase_price!==it.purchase_price)&&(nq>0||o0>0)&&fail(await sb.rpc('post_opening_stock',{c:co.id,i:r.data.id,q:nq,r:p.purchase_price})))return;views.items(el)};
  if(it.id)$('#cn').onclick=()=>form()};
 const draw=t=>{t=t.toLowerCase();$('#il').innerHTML=tbl(['','SKU','Item','OEM','Brand','Sale ₹','GST','Stock'],all.filter(i=>[i.name,i.sku,i.oem_no,i.alt_nos].join(' ').toLowerCase().includes(t)).map(i=>[`<button class="alt" data-e="${i.id}">Edit</button>`,e(i.sku),e(i.name),e(i.oem_no),e(i.brand),m(i.sale_price),i.gst_rate+'%',`<span class="${stk[i.id]?.qty<0?'bad':''}">${stk[i.id]?.qty??0}</span>`]));
  el.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>{form(all.find(x=>x.id===b.dataset.e));scrollTo(0,0)})};
 draw('');$('#sr').oninput=x=>draw(x.target.value);form()};

views.parties=async function(el){
 const[p,t]=await Promise.all([q('parties').order('name'),q('trial_balance')]);const bal=Object.fromEntries((t.data||[]).map(a=>[a.account_id,a.debit-a.credit]));const all=p.data||[];
 const T=[['name','Name'],['phone','Phone'],['email','Email'],['gstin','GSTIN'],['state_code','State code'],['address','Billing address'],['shipping_address','Shipping address'],['payment_terms','Payment terms'],['notes','Notes']];
 el.innerHTML='<div class="card" id="fm"></div><div class="card" id="pl"></div>';
 const form=async x=>{x=x||{};const o0=x.id?Math.abs(await openAmt(x.account_id,x.account_id)):0;
  $('#fm').innerHTML=`<b>${x.id?'Edit party':'Add party'}</b><div class="row">${T.map(([f,l])=>lab(l,'p_'+f,x[f])).join('')}${sel('Type','p_kind',['customer','vendor','both'].map(k=>`<option ${x.kind===k?'selected':''}>${k}</option>`).join(''))}${lab('Credit limit','p_cl',x.credit_limit,'number')}${lab('Opening balance ₹ (customer: they owe us / vendor: we owe)','p_ob',o0||'','number')}</div><button id="sv">Save</button> ${x.id?'<button class="alt" id="cn">Cancel edit</button>':''}`;
  $('#sv').onclick=async()=>{const d={};T.forEach(([f])=>d[f]=$('#p_'+f).value);d.kind=$('#p_kind').value;d.credit_limit=+$('#p_cl').value||0;
   const r=x.id?await sb.from('parties').update(d).eq('id',x.id).select().single():await sb.from('parties').insert({...d,company_id:co.id}).select().single();
   if(fail(r))return;const n=+$('#p_ob').value||0;if((n!==o0||x.id&&x.kind!==d.kind)&&(n>0||o0>0)&&fail(await sb.rpc('post_opening_account',{c:co.id,a:r.data.account_id,amt:n,dr:d.kind!=='vendor'})))return;views.parties(el)};
  if(x.id)$('#cn').onclick=()=>form()};
 $('#pl').innerHTML=tbl(['','Name','Type','Phone','GSTIN','Balance ₹ (positive = they owe us)'],all.map(x=>[`<button class="alt" data-e="${x.id}">Edit</button>`,e(x.name),x.kind,e(x.phone),e(x.gstin),m(bal[x.account_id])]));
 el.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>{form(all.find(x=>x.id===b.dataset.e));scrollTo(0,0)});form()};

views.vch=async function(el){
 const v=(await sb.from('vouchers').select('*,parties(name)').eq('company_id',co.id).order('created_at',{ascending:false}).limit(200)).data||[];
 el.innerHTML=`<div class="card">${tbl(['','No.','Type','Date','Party','Total','Paid','Status'],v.map(x=>[`<button class="alt" data-e="${x.id}">Edit</button> ${x.status==='active'?`<button class="alt" data-c="${x.id}">Cancel</button>`:''}`,x.number,x.type,x.date,e(x.parties?.name),m(x.total),m(x.paid),x.status]))}</div>`;
 el.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>{const x=v.find(a=>a.id===b.dataset.e);['receipt','payment'].includes(x.type)?payForm(el,x):invForm(el,x.type,x)});
 el.querySelectorAll('[data-c]').forEach(b=>b.onclick=async()=>{if(confirm('Cancel this voucher? Its stock and account entries will be reversed.')&&!fail(await sb.rpc('cancel_voucher',{vid:b.dataset.c})))views.vch(el)})};

async function invForm(el,typ,ev){const p=(await q('parties')).data||[],it=(await q('items')).data||[];let L=[];
 if(ev)L=((await q('voucher_lines').eq('voucher_id',ev.id)).data||[]).map(l=>({item_id:l.item_id,qty:+l.qty,rate:+l.rate,disc:+l.discount_pct}));
 const md=['Cash','Bank','UPI','Credit'].map(x=>`<option>${x}</option>`).join('');
 el.innerHTML=`<div class="card"><b>${ev?'Edit '+ev.number:'New '+typ}</b><div class="row">${sel('Party','pa',p.map(x=>`<option value="${x.id}">${e(x.name)}</option>`).join(''))}${lab('Date','d',ev?.date||today(),'date')}${typ.startsWith('purchase')?lab('Supplier invoice no.','si',ev?.supplier_inv_no):''}${lab('Notes','nt',ev?.notes)}</div>
<div class="row">${sel('Item','it',it.map(x=>`<option value="${x.id}">${e(x.sku)} - ${e(x.name)}</option>`).join(''))}${lab('Qty','qt','','number')}${lab('Rate (ex-GST)','rt','','number')}${lab('Disc %','dc','','number')}<button class="alt" id="ad">Add line</button></div><div id="ln"></div>
<div class="row">${lab('Paid now ₹','pd',ev?.paid||'','number')}${sel('Mode','md',md)}<button id="go">${ev?'Save changes':'Post '+typ}</button></div></div>`;
 if(ev){$('#pa').value=ev.party_id;$('#md').value=ev.mode||'Cash'}
 const draw=()=>{$('#ln').innerHTML=tbl(['','Item','Qty','Rate','Disc %'],L.map((l,i)=>[`<button class="alt" data-r="${i}">Remove</button>`,e(it.find(x=>x.id===l.item_id)?.name),l.qty,l.rate,l.disc]));el.querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{L.splice(+b.dataset.r,1);draw()})};draw();
 $('#it').onchange=()=>{const i=it.find(x=>x.id===$('#it').value);if(i)$('#rt').value=typ.startsWith('sale')?i.sale_price:i.purchase_price};$('#it').onchange();
 $('#ad').onclick=()=>{if(!(+$('#qt').value>0))return alert('Enter quantity');L.push({item_id:$('#it').value,qty:+$('#qt').value,rate:+$('#rt').value,disc:+$('#dc').value||0});$('#qt').value='';draw()};
 $('#go').onclick=async()=>{if(!L.length)return alert('Add at least one line');
  if(!ev&&typ==='sale'){const s=(await q('item_stock')).data||[];for(const l of L){const x=s.find(a=>a.id===l.item_id);if(x&&x.qty<l.qty&&!confirm('Stock will go negative for an item. Continue?'))return}}
  const a={pid:$('#pa').value,d:$('#d').value,lines:L,paid_:+$('#pd').value||0,mode_:$('#md').value,sinv:$('#si')?.value||'',notes_:$('#nt').value};
  const r=ev?await sb.rpc('edit_invoice',{vid:ev.id,...a}):await sb.rpc('post_invoice',{c:co.id,typ,...a});
  if(!fail(r)){alert('Saved');ev?views.vch(el):views[typ](el)}}}

async function payForm(el,ev){const p=(await q('parties')).data||[];
 el.innerHTML=`<div class="card"><b>${ev?'Edit '+ev.number:'Receipt / Payment'}</b><div class="row">${sel('Type','y','<option value="receipt">Receipt (from customer)</option><option value="payment">Payment (to vendor)</option>')}${sel('Party','pp',p.map(x=>`<option value="${x.id}">${e(x.name)}</option>`).join(''))}${lab('Date','d',ev?.date||today(),'date')}${lab('Amount ₹','am',ev?.total,'number')}${sel('Mode','md','<option>Cash</option><option>Bank</option><option>UPI</option>')}${lab('Notes','nt',ev?.notes)}</div><button id="go">${ev?'Save changes':'Post'}</button></div>`;
 if(ev){$('#y').value=ev.type;$('#y').disabled=true;$('#pp').value=ev.party_id;$('#md').value=ev.mode||'Cash'}
 $('#go').onclick=async()=>{const a={pid:$('#pp').value,d:$('#d').value,amt:+$('#am').value,mode_:$('#md').value,notes_:$('#nt').value};
  const r=ev?await sb.rpc('edit_payment',{vid:ev.id,...a}):await sb.rpc('post_payment',{c:co.id,typ:$('#y').value,...a});
  if(!fail(r)){alert('Saved');ev?views.vch(el):payForm(el)}}}
views.pay=el=>payForm(el);

views.open=async function(el){const a=((await q('accounts')).data||[]).filter(x=>['Cash','Bank'].includes(x.name));const cur={};for(const x of a)cur[x.id]=await openAmt(x.id,x.id);
 el.innerHTML=`<div class="card"><b>Opening cash / bank (change any time)</b><p>Customer, vendor and stock openings are edited on their own screens.</p><div class="row">${a.map(x=>lab(x.name+' ₹','o_'+x.id,cur[x.id]||'','number')).join('')}</div><button id="go">Save</button></div>`;
 $('#go').onclick=async()=>{for(const x of a){const n=+$('#o_'+x.id).value||0;if(n!==(cur[x.id]||0)&&fail(await sb.rpc('post_opening_account',{c:co.id,a:x.id,amt:n,dr:true})))return}alert('Saved');views.open(el)}};

views.co=function(el){const T=[['name','Company name'],['gstin','GSTIN'],['pan','PAN'],['address','Address'],['state_code','State code (Delhi = 07)']];
 el.innerHTML=`<div class="card"><b>Company settings</b><div class="row">${T.map(([f,l])=>lab(l,'c_'+f,co[f])).join('')}</div><button id="go">Save</button></div>`;
 $('#go').onclick=async()=>{const p={};T.forEach(([f])=>p[f]=$('#c_'+f).value);if(!fail(await sb.from('companies').update(p).eq('id',co.id))){alert('Saved');boot()}}};
