/* 3D Goblet admin panel */
(function(){
  const $ = s => document.querySelector(s);
  const money = n => '₹' + Number(n||0).toLocaleString('en-IN');
  const esc = s => String(s==null?'':s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const dt = s => { if(!s) return ''; const d=new Date(s); return d.toLocaleDateString('en-IN',{day:'2-digit',month:'short'}) + ' ' + d.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}); };
  const view = () => $('#view');
  let SETTINGS = null, PRODUCTS = [], PAGES = [], CATS = [], LINKS = [];

  function toast(msg){ const t=$('#toast'); t.textContent=msg; t.classList.add('on'); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove('on'),2400); }

  /* ---------- boot ---------- */
  async function boot(){
    const ok = window.DG && await DG.ensureAuth();
    if(ok){ showApp(); } else { $('#login').hidden=false; $('#app').hidden=true; }
  }
  function showApp(){
    $('#login').hidden = true;
    $('#app').hidden = false;
    go('home');
  }

  $('#login-form').addEventListener('submit', async e=>{
    e.preventDefault();
    const btn=$('#login-btn'), msg=$('#login-msg');
    btn.disabled=true; btn.textContent='Signing in…'; msg.classList.remove('on');
    try{
      await DG.signIn($('#email').value.trim(), $('#password').value);
      showApp();
    }catch(err){
      msg.textContent = /Invalid/i.test(err.message) ? 'Wrong email or password.' : err.message;
      msg.classList.add('on');
    }finally{ btn.disabled=false; btn.textContent='Sign in'; }
  });

  $('#signout').addEventListener('click', async ()=>{ await DG.signOut(); location.reload(); });

  /* ---------- navigation ---------- */
  document.querySelectorAll('.tabbar button').forEach(b=>b.addEventListener('click',()=>go(b.dataset.tab)));
  function setTab(name){
    document.querySelectorAll('.tabbar button').forEach(b=>b.classList.toggle('on', b.dataset.tab===name));
  }
  function go(tab){
    setTab((tab==='pages'||tab==='settings'||tab==='reports'||tab==='categories') ? 'more' : tab);
    if(tab==='home') return home();
    if(tab==='orders') return orders();
    if(tab==='products') return products();
    if(tab==='enquiries') return enquiries();
    if(tab==='more') return more();
    if(tab==='categories') return categories();
    if(tab==='pages') return pages();
    if(tab==='settings') return settings();
    if(tab==='reports') return reports();
  }

  /* ---------- helpers ---------- */
  async function loadSettings(){
    if(SETTINGS) return SETTINGS;
    try{ const r = await DG.select('settings','select=*&id=eq.1'); SETTINGS = r[0]||{}; }catch(e){ SETTINGS={}; }
    return SETTINGS;
  }
  function sheet(title, bodyHtml){
    const wrap = document.createElement('div');
    wrap.className='sheet open';
    wrap.innerHTML = `<div class="sheet-in"><div class="sheet-head"><h2>${esc(title)}</h2><button class="btn ghost small" data-close>Close</button></div><div data-body>${bodyHtml}</div></div>`;
    document.body.appendChild(wrap);
    wrap.addEventListener('click', e=>{ if(e.target===wrap || e.target.hasAttribute('data-close')) wrap.remove(); });
    return wrap;
  }

  /* ---------- home ---------- */
  async function home(){
    view().innerHTML = `<h1>Today</h1><p class="sub">Loading…</p>`;
    try{
      const [orders, enq] = await Promise.all([
        DG.select('orders','select=*,order_items(name,qty,price)&order=created_at.desc&limit=200'),
        DG.select('enquiries','select=*&order=created_at.desc&limit=50')
      ]);
      const now = new Date(), m0 = new Date(now.getFullYear(), now.getMonth(), 1);
      const monthOrders = orders.filter(o=>new Date(o.created_at) >= m0);
      const paid = monthOrders.filter(o=>o.payment_status==='paid').reduce((s,o)=>s+Number(o.total||0),0);
      const unpaid = orders.filter(o=>o.payment_status!=='paid' && o.status!=='cancelled');
      const open = orders.filter(o=>['new','confirmed','printing'].includes(o.status));
      const newEnq = enq.filter(e=>e.status==='new');
      view().innerHTML = `
        <h1>Today</h1>
        <p class="sub">${now.toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'})}</p>
        <div class="stats-grid">
          <div class="kpi"><b>${open.length}</b><span>Orders to make</span></div>
          <div class="kpi warn"><b>${unpaid.length}</b><span>Unpaid orders</span></div>
          <div class="kpi"><b>${money(paid)}</b><span>Paid this month</span></div>
          <div class="kpi"><b>${newEnq.length}</b><span>New enquiries</span></div>
        </div>
        <h2>Latest orders</h2>
        <div class="list">${orders.slice(0,5).map(orderCard).join('') || '<p class="sub">No orders yet.</p>'}</div>
        <h2>Latest enquiries</h2>
        <div class="list">${enq.slice(0,3).map(enqCard).join('') || '<p class="sub">No enquiries yet.</p>'}</div>
      `;
      bindOrderCards();
      bindEnqCards();
    }catch(e){ view().innerHTML = `<h1>Today</h1><p class="err">${esc(e.message)}</p>`; }
  }

  /* ---------- orders ---------- */
  function orderCard(o){
    return `<div class="item" data-order="${o.id}">
      <div class="top">
        <div><div class="name">${esc(o.ref)} · ${esc(o.customer_name)}</div>
        <div class="meta">${dt(o.created_at)} · ${esc(o.payment_method||'')}</div></div>
        <div class="amount">${money(o.total)}</div>
      </div>
      <div class="row">
        <span class="pill ${o.payment_status==='paid'?'paid':'unpaid'}">${esc(o.payment_status)}</span>
        <span class="pill">${esc(o.status)}</span>
        <span class="pill">${(o.order_items||[]).reduce((s,i)=>s+i.qty,0)} item(s)</span>
      </div>
    </div>`;
  }
  function bindOrderCards(){
    document.querySelectorAll('[data-order]').forEach(el=>{
      if(el._b) return; el._b=1;
      el.addEventListener('click', ()=> openOrder(el.dataset.order));
    });
  }

  let ORDER_FILTER='all';
  async function orders(){
    view().innerHTML = `<h1>Orders</h1><p class="sub">Loading…</p>`;
    try{
      const rows = await DG.select('orders','select=*,order_items(*)&order=created_at.desc&limit=200');
      const filters = ['all','new','confirmed','printing','shipped','delivered','unpaid'];
      const list = rows.filter(o=> ORDER_FILTER==='all' ? true : (ORDER_FILTER==='unpaid' ? o.payment_status!=='paid' : o.status===ORDER_FILTER));
      view().innerHTML = `
        <h1>Orders</h1><p class="sub">${rows.length} total · tap an order to change payment or status</p>
        <div class="seg">${filters.map(f=>`<button data-f="${f}" class="${ORDER_FILTER===f?'on':''}">${f}</button>`).join('')}</div>
        <div class="list">${list.map(orderCard).join('') || '<p class="sub">Nothing here.</p>'}</div>`;
      document.querySelectorAll('[data-f]').forEach(b=>b.addEventListener('click',()=>{ ORDER_FILTER=b.dataset.f; orders(); }));
      bindOrderCards();
    }catch(e){ view().innerHTML = `<h1>Orders</h1><p class="err">${esc(e.message)}</p>`; }
  }

  async function openOrder(id){
    const rows = await DG.select('orders','select=*,order_items(*)&id=eq.'+id);
    const o = rows[0]; if(!o) return;
    const wa = 'https://wa.me/' + String(o.phone||'').replace(/[^0-9]/g,'').replace(/^0+/,'');
    const body = `
      <div class="item" style="margin-bottom:12px">
        <div class="top"><div><div class="name">${esc(o.customer_name)}</div><div class="meta">${esc(o.ref)} · ${dt(o.created_at)}</div></div><div class="amount">${money(o.total)}</div></div>
        <p>${esc(o.address)}${o.city?', '+esc(o.city):''}${o.state?', '+esc(o.state):''} ${esc(o.pincode||'')}</p>
        <div class="row">
          <a class="btn ghost small" href="tel:${esc(o.phone)}">Call</a>
          <a class="btn ghost small" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>
        </div>
      </div>
      <h2>Items</h2>
      <div class="list">${(o.order_items||[]).map(i=>`<div class="item"><div class="top"><div><div class="name">${esc(i.name)}</div><div class="meta">${esc(i.option||'')} · qty ${i.qty}</div></div><div class="amount">${money(i.price*i.qty)}</div></div></div>`).join('')}</div>
      <h2>Payment</h2>
      <div class="grid2">
        ${['unpaid','paid','refunded'].map(v=>`<label class="chk"><input type="radio" name="pay" value="${v}" ${o.payment_status===v?'checked':''}> ${v}</label>`).join('')}
      </div>
      <h2>Status</h2>
      <div class="field"><select id="o-status">${['new','confirmed','printing','shipped','delivered','cancelled'].map(v=>`<option value="${v}" ${o.status===v?'selected':''}>${v}</option>`).join('')}</select></div>
      <h2>Note (only you see this)</h2>
      <div class="field"><textarea id="o-note" placeholder="Courier, tracking, colour agreed…">${esc(o.admin_note||'')}</textarea></div>
      ${o.note?`<p class="hint">Customer note: ${esc(o.note)}</p>`:''}
      <button class="btn" id="o-save" style="width:100%;margin-top:16px">Save</button>
      <div id="o-msg"></div>`;
    const s = sheet('Order '+o.ref, body);
    s.querySelector('#o-save').addEventListener('click', async ()=>{
      const pay = s.querySelector('input[name=pay]:checked').value;
      const status = s.querySelector('#o-status').value;
      const note = s.querySelector('#o-note').value;
      try{
        await DG.update('orders','id=eq.'+id,{ payment_status:pay, status:status, admin_note:note, updated_at:new Date().toISOString() });
        s.querySelector('#o-msg').innerHTML = '<p class="ok">Saved.</p>';
        setTimeout(()=>{ s.remove(); go('orders'); }, 700);
      }catch(e){ s.querySelector('#o-msg').innerHTML = '<p class="err">'+esc(e.message)+'</p>'; }
    });
  }

  /* ---------- products ---------- */
  async function products(){
    view().innerHTML = `<h1>Products</h1><p class="sub">Loading…</p>`;
    try{
      const [prods, cats, links] = await Promise.all([
        DG.select('products','select=*&order=sort.asc'),
        DG.select('categories','select=*&order=sort.asc').catch(()=>[]),
        DG.select('product_categories','select=*').catch(()=>[])
      ]);
      PRODUCTS = prods; CATS = cats; LINKS = links;
      const catName = cid => (CATS.find(c=>c.id===cid)||{}).name;
      const catsFor = pid => LINKS.filter(l=>l.product_id===pid).map(l=>catName(l.category_id)).filter(Boolean);
      view().innerHTML = `
        <h1>Products</h1><p class="sub">${PRODUCTS.length} products · tap to edit</p>
        <button class="btn" id="new-product" style="width:100%;margin-bottom:14px">+ Add a product</button>
        <div class="list">${PRODUCTS.map(p=>`
          <div class="item" data-product="${p.id}" style="display:flex;gap:12px;align-items:center">
            ${p.images&&p.images[0]?`<img class="thumb" src="${esc(p.images[0].startsWith('http')?p.images[0]:p.images[0])}" alt="">`:''}
            <div style="flex:1">
              <div class="name">${esc(p.name)}</div>
              <div class="meta">${esc((catsFor(p.id).length?catsFor(p.id):[p.category]).join(' · '))} · ${p.price!=null?money(p.price):'on request'}</div>
              <div class="row"><span class="pill ${p.active?'paid':''}">${p.active?'live':'hidden'}</span></div>
            </div>
          </div>`).join('')}</div>`;
      document.querySelectorAll('[data-product]').forEach(el=>el.addEventListener('click',()=>openProduct(el.dataset.product)));
      $('#new-product').addEventListener('click',()=>openProduct(null));
    }catch(e){ view().innerHTML = `<h1>Products</h1><p class="err">${esc(e.message)}</p>`; }
  }

  async function openProduct(id){
    const p = id ? Object.assign({}, PRODUCTS.find(x=>x.id===id)) : { name:'', slug:'', category:'Gifts', price:null, blurb:'', description:'', images:[], options:[], made:'Made to order · 2–3 days', made_to_order:true, active:true, sort:100 };
    p._cats = id ? LINKS.filter(l=>l.product_id===id).map(l=>l.category_id) : [];
    let images = [...(p.images||[])];
    const body = `
      <div class="field"><label>Name</label><input id="p-name" value="${esc(p.name)}"></div>
      <div class="field"><label>Categories (pick one or more)</label>
        <div class="grid2" id="p-cats">
          ${CATS.map(c=>`<label class="chk"><input type="checkbox" value="${c.id}" ${(p._cats||[]).includes(c.id)?'checked':''}> ${esc(c.name)}</label>`).join('') || '<p class="hint">No categories yet. Add them under More → Categories.</p>'}
        </div>
      </div>
      <div class="field"><label>Price (₹, blank = on request)</label><input id="p-price" inputmode="decimal" value="${p.price!=null?p.price:''}"></div>
      <div class="field"><label>Short line (shown on cards)</label><input id="p-blurb" value="${esc(p.blurb||'')}"></div>
      <div class="field"><label>Description</label><textarea id="p-desc">${esc(p.description||'')}</textarea></div>
      <div class="field"><label>Options (comma separated)</label><input id="p-opts" value="${esc((p.options||[]).join(', '))}"></div>
      <div class="field"><label>Lead time</label><input id="p-made" value="${esc(p.made||'')}"></div>
      <div class="grid2">
        <label class="chk"><input type="checkbox" id="p-active" ${p.active?'checked':''}> Visible in shop</label>
        <label class="chk"><input type="checkbox" id="p-mto" ${p.made_to_order?'checked':''}> Made to order</label>
      </div>
      <h2>Photos</h2>
      <div class="thumbs" id="p-thumbs"></div>
      <div class="field" style="margin-top:10px"><label>Add photos</label><input type="file" id="p-file" accept="image/*" multiple></div>
      <p class="hint">First photo is the main one. JPG or PNG, up to 5 MB each.</p>
      <button class="btn" id="p-save" style="width:100%;margin-top:16px">Save product</button>
      ${id?`<button class="btn ghost" id="p-del" style="width:100%;margin-top:8px">Delete product</button>`:''}
      <div id="p-msg"></div>`;
    const s = sheet(id?'Edit product':'New product', body);
    const drawThumbs = ()=>{
      s.querySelector('#p-thumbs').innerHTML = images.map((src,i)=>`<div class="t"><img src="${esc(src)}" alt=""><button data-rm-img="${i}">×</button></div>`).join('');
      s.querySelectorAll('[data-rm-img]').forEach(b=>b.addEventListener('click',()=>{ images.splice(+b.dataset.rmImg,1); drawThumbs(); }));
    };
    drawThumbs();

    s.querySelector('#p-file').addEventListener('change', async e=>{
      const files = [...e.target.files];
      const msg = s.querySelector('#p-msg');
      for(const f of files){
        try{
          msg.innerHTML = '<p class="hint">Uploading '+esc(f.name)+'…</p>';
          const ext = (f.name.split('.').pop()||'jpg').toLowerCase();
          const path = 'products/' + Date.now() + '-' + Math.random().toString(36).slice(2,8) + '.' + ext;
          const url = await DG.upload('product-images', path, f);
          images.push(url);
          drawThumbs();
          msg.innerHTML='';
        }catch(err){ msg.innerHTML = '<p class="err">'+esc(err.message)+'</p>'; }
      }
      e.target.value='';
    });

    s.querySelector('#p-save').addEventListener('click', async ()=>{
      const msg = s.querySelector('#p-msg');
      const name = s.querySelector('#p-name').value.trim();
      if(!name){ msg.innerHTML='<p class="err">Give it a name.</p>'; return; }
      const slug = (p.slug || name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')).slice(0,60);
      const priceRaw = s.querySelector('#p-price').value.trim();
      const picked = [...s.querySelectorAll('#p-cats input:checked')].map(i=>i.value);
      const payload = {
        name, slug,
        category: (CATS.find(c=>c.id===picked[0])||{}).name || p.category || 'Gifts',
        price: priceRaw===''?null:Number(priceRaw),
        blurb: s.querySelector('#p-blurb').value,
        description: s.querySelector('#p-desc').value,
        options: s.querySelector('#p-opts').value.split(',').map(x=>x.trim()).filter(Boolean),
        made: s.querySelector('#p-made').value,
        images,
        active: s.querySelector('#p-active').checked,
        made_to_order: s.querySelector('#p-mto').checked,
        updated_at: new Date().toISOString()
      };
      try{
        let pid = id;
        if(id) await DG.update('products','id=eq.'+id,payload);
        else { const made = await DG.insert('products',[payload]); pid = made && made[0] && made[0].id; }
        if(pid){
          await DG.remove('product_categories','product_id=eq.'+pid);
          if(picked.length) await DG.insert('product_categories', picked.map(cid=>({product_id:pid, category_id:cid})));
        }
        msg.innerHTML='<p class="ok">Saved.</p>';
        setTimeout(()=>{ s.remove(); go('products'); }, 700);
      }catch(err){ msg.innerHTML = '<p class="err">'+esc(err.message)+'</p>'; }
    });

    if(id) s.querySelector('#p-del').addEventListener('click', async ()=>{
      if(!confirm('Delete this product? Orders already placed keep their own copy of the name and price.')) return;
      try{ await DG.remove('products','id=eq.'+id); s.remove(); go('products'); }
      catch(err){ s.querySelector('#p-msg').innerHTML = '<p class="err">'+esc(err.message)+'</p>'; }
    });
  }

  /* ---------- enquiries ---------- */
  function enqCard(e){
    return `<div class="item" data-enq="${e.id}">
      <div class="top"><div><div class="name">${esc(e.name)}</div><div class="meta">${dt(e.created_at)} · ${esc(e.phone)}</div></div>
      <span class="pill ${e.status==='new'?'new':''}">${esc(e.status)}</span></div>
      <p>${esc((e.requirement||'').slice(0,120))}${(e.requirement||'').length>120?'…':''}</p>
    </div>`;
  }
  function bindEnqCards(){
    document.querySelectorAll('[data-enq]').forEach(el=>{
      if(el._b) return; el._b=1;
      el.addEventListener('click',()=>openEnquiry(el.dataset.enq));
    });
  }
  async function enquiries(){
    view().innerHTML = `<h1>Enquiries</h1><p class="sub">Loading…</p>`;
    try{
      const rows = await DG.select('enquiries','select=*&order=created_at.desc&limit=200');
      view().innerHTML = `<h1>Enquiries</h1><p class="sub">${rows.length} custom-order enquiries</p>
        <div class="list">${rows.map(enqCard).join('') || '<p class="sub">No enquiries yet.</p>'}</div>`;
      bindEnqCards();
    }catch(e){ view().innerHTML = `<h1>Enquiries</h1><p class="err">${esc(e.message)}</p>`; }
  }
  async function openEnquiry(id){
    const rows = await DG.select('enquiries','select=*&id=eq.'+id);
    const e = rows[0]; if(!e) return;
    const photos = [];
    for(const path of (e.photos||[])){
      try{ photos.push(await DG.signedUrl('enquiry-photos', path, 3600)); }catch(err){}
    }
    const wa = 'https://wa.me/' + String(e.phone||'').replace(/[^0-9]/g,'');
    const s = sheet('Enquiry', `
      <div class="item"><div class="top"><div><div class="name">${esc(e.name)}</div><div class="meta">${dt(e.created_at)}</div></div></div>
      <p>${esc(e.requirement)}</p>
      <div class="row">
        <a class="btn ghost small" href="tel:${esc(e.phone)}">Call</a>
        <a class="btn ghost small" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>
        ${e.email?`<a class="btn ghost small" href="mailto:${esc(e.email)}">Email</a>`:''}
      </div></div>
      <h2>Details</h2>
      <div class="item">
        <div class="meta">Model</div><p>${esc(e.model||'-')}</p>
        <div class="meta">Size</div><p>${esc(e.size||'-')}</p>
        <div class="meta">Quantity</div><p>${esc(e.quantity||'-')}</p>
        <div class="meta">Material</div><p>${esc(e.material||'-')}</p>
        <div class="meta">Colour</div><p>${esc(e.colour||'-')}</p>
      </div>
      ${photos.length?`<h2>Reference photos</h2><div class="thumbs">${photos.map(u=>`<a href="${u}" target="_blank" rel="noopener"><img src="${u}" alt=""></a>`).join('')}</div>`:''}
      <h2>Status</h2>
      <div class="field"><select id="e-status">${['new','replied','quoted','won','closed'].map(v=>`<option value="${v}" ${e.status===v?'selected':''}>${v}</option>`).join('')}</select></div>
      <div class="field"><label>Note</label><textarea id="e-note">${esc(e.admin_note||'')}</textarea></div>
      <button class="btn" id="e-save" style="width:100%;margin-top:14px">Save</button>
      <div id="e-msg"></div>`);
    s.querySelector('#e-save').addEventListener('click', async ()=>{
      try{
        await DG.update('enquiries','id=eq.'+id,{ status: s.querySelector('#e-status').value, admin_note: s.querySelector('#e-note').value });
        s.querySelector('#e-msg').innerHTML='<p class="ok">Saved.</p>';
        setTimeout(()=>{ s.remove(); go('enquiries'); }, 700);
      }catch(err){ s.querySelector('#e-msg').innerHTML = '<p class="err">'+esc(err.message)+'</p>'; }
    });
  }

  /* ---------- more ---------- */
  function more(){
    view().innerHTML = `
      <h1>More</h1><p class="sub">Everything else you can change without touching code.</p>
      <div class="list">
        <div class="item" data-go="categories"><div class="name">Categories</div><div class="meta">Create, rename, reorder, hide</div></div>
        <div class="item" data-go="pages"><div class="name">Pages</div><div class="meta">About, contact, FAQ, policies</div></div>
        <div class="item" data-go="settings"><div class="name">Shop settings</div><div class="meta">WhatsApp, address, delivery charge</div></div>
        <div class="item" data-go="reports"><div class="name">Reports</div><div class="meta">Sales by month, unpaid list, CSV</div></div>
        <a class="item" href="index.html" target="_blank" rel="noopener"><div class="name">Open the shop ↗</div><div class="meta">What customers see</div></a>
      </div>`;
    document.querySelectorAll('[data-go]').forEach(el=>el.addEventListener('click',()=>go(el.dataset.go)));
  }

  /* ---------- categories ---------- */
  async function categories(){
    view().innerHTML = `<h1>Categories</h1><p class="sub">Loading…</p>`;
    try{
      const [cats, links] = await Promise.all([
        DG.select('categories','select=*&order=sort.asc'),
        DG.select('product_categories','select=*')
      ]);
      const count = id => links.filter(l=>l.category_id===id).length;
      view().innerHTML = `<h1>Categories</h1><p class="sub">These are the filter chips on the shop page, in this order. A product can sit in more than one.</p>
        <button class="btn" id="new-cat" style="width:100%;margin-bottom:14px">+ Add a category</button>
        <div class="list">${cats.map((c,i)=>`
          <div class="item">
            <div class="top"><div><div class="name">${esc(c.name)}</div>
            <div class="meta">${count(c.id)} product(s)${c.active?'':' · hidden'}</div></div>
            <span class="pill ${c.active?'paid':''}">${c.active?'live':'hidden'}</span></div>
            <div class="row">
              <button class="btn ghost small" data-up="${c.id}" ${i===0?'disabled':''}>↑</button>
              <button class="btn ghost small" data-down="${c.id}" ${i===cats.length-1?'disabled':''}>↓</button>
              <button class="btn ghost small" data-rename="${c.id}">Rename</button>
              <button class="btn ghost small" data-toggle="${c.id}">${c.active?'Hide':'Show'}</button>
              <button class="btn ghost small" data-del="${c.id}">Delete</button>
            </div>
          </div>`).join('') || '<p class="sub">No categories yet.</p>'}</div>`;

      const reload = ()=> categories();
      const byId = id => cats.find(c=>c.id===id);

      $('#new-cat').addEventListener('click', ()=>{
        const sh = sheet('New category', `
          <div class="field"><label>Name</label><input id="c-name" placeholder="Lamps, Gifts, Keychains…"></div>
          <button class="btn" id="c-save" style="width:100%;margin-top:12px">Create</button>
          <div id="c-msg"></div>`);
        sh.querySelector('#c-save').addEventListener('click', async ()=>{
          const name = sh.querySelector('#c-name').value.trim();
          if(!name) return;
          const slug = name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
          try{
            await DG.insert('categories',[{ name, slug, sort:(cats.length?Math.max(...cats.map(c=>c.sort))+1:0) }]);
            sh.remove(); reload();
          }catch(e){ sh.querySelector('#c-msg').innerHTML = '<p class="err">'+esc(e.message)+'</p>'; }
        });
      });

      view().querySelectorAll('[data-up]').forEach(b=>b.addEventListener('click', async ()=>{
        const c = byId(b.dataset.up); const i = cats.indexOf(c); if(i<1) return;
        const prev = cats[i-1];
        await DG.update('categories','id=eq.'+c.id,{ sort: prev.sort });
        await DG.update('categories','id=eq.'+prev.id,{ sort: c.sort });
        reload();
      }));
      view().querySelectorAll('[data-down]').forEach(b=>b.addEventListener('click', async ()=>{
        const c = byId(b.dataset.down); const i = cats.indexOf(c); if(i<0 || i>=cats.length-1) return;
        const next = cats[i+1];
        await DG.update('categories','id=eq.'+c.id,{ sort: next.sort });
        await DG.update('categories','id=eq.'+next.id,{ sort: c.sort });
        reload();
      }));
      view().querySelectorAll('[data-rename]').forEach(b=>b.addEventListener('click', ()=>{
        const c = byId(b.dataset.rename);
        const sh = sheet('Rename category', `
          <div class="field"><label>Name</label><input id="c-name" value="${esc(c.name)}"></div>
          <button class="btn" id="c-save" style="width:100%;margin-top:12px">Save</button>
          <div id="c-msg"></div>`);
        sh.querySelector('#c-save').addEventListener('click', async ()=>{
          const name = sh.querySelector('#c-name').value.trim(); if(!name) return;
          try{ await DG.update('categories','id=eq.'+c.id,{ name }); sh.remove(); reload(); }
          catch(e){ sh.querySelector('#c-msg').innerHTML='<p class="err">'+esc(e.message)+'</p>'; }
        });
      }));
      view().querySelectorAll('[data-toggle]').forEach(b=>b.addEventListener('click', async ()=>{
        const c = byId(b.dataset.toggle);
        await DG.update('categories','id=eq.'+c.id,{ active: !c.active });
        reload();
      }));
      view().querySelectorAll('[data-del]').forEach(b=>b.addEventListener('click', async ()=>{
        const c = byId(b.dataset.del); const n = count(c.id);
        const msg = n ? `${n} product(s) are in "${c.name}". They stay in the shop but lose this category. Delete it?` : `Delete "${c.name}"?`;
        if(!confirm(msg)) return;
        try{ await DG.remove('categories','id=eq.'+c.id); reload(); }
        catch(e){ alert(e.message); }
      }));
    }catch(e){ view().innerHTML = `<h1>Categories</h1><p class="err">${esc(e.message)}</p>`; }
  }

  /* ---------- pages ---------- */
  const PAGE_LIST = [
    ['about','About'],['contact','Contact'],['faq','FAQ'],
    ['terms','Terms & conditions'],['privacy','Privacy policy'],
    ['returns','Returns & refunds'],['shipping','Shipping & delivery']
  ];
  async function pages(){
    view().innerHTML = `<h1>Pages</h1><p class="sub">Loading…</p>`;
    try{
      PAGES = await DG.select('pages','select=*');
      view().innerHTML = `<h1>Pages</h1><p class="sub">Tap a page to edit its text. Leave it empty to keep the built-in wording.</p>
        <div class="list">${PAGE_LIST.map(([slug,label])=>{
          const row = PAGES.find(p=>p.slug===slug);
          return `<div class="item" data-page="${slug}"><div class="top"><div class="name">${label}</div><span class="pill ${row&&row.body?'paid':''}">${row&&row.body?'edited':'built-in'}</span></div></div>`;
        }).join('')}</div>`;
      document.querySelectorAll('[data-page]').forEach(el=>el.addEventListener('click',()=>editPage(el.dataset.page)));
    }catch(e){ view().innerHTML = `<h1>Pages</h1><p class="err">${esc(e.message)}</p>`; }
  }
  async function editPage(slug){
    const row = PAGES.find(p=>p.slug===slug) || { slug, title:(PAGE_LIST.find(p=>p[0]===slug)||[])[1]||slug, body:'' };
    const s = sheet(row.title, `
      <p class="hint">You can use simple HTML: &lt;p&gt;, &lt;h2&gt;, &lt;ul&gt;&lt;li&gt;, &lt;b&gt;, &lt;a href&gt;.</p>
      <div class="field"><textarea id="pg-body" style="min-height:320px;font-family:var(--mono);font-size:13px">${esc(row.body||'')}</textarea></div>
      <button class="btn" id="pg-save" style="width:100%;margin-top:12px">Save page</button>
      <button class="btn ghost" id="pg-reset" style="width:100%;margin-top:8px">Restore built-in wording</button>
      <div id="pg-msg"></div>`);
    s.querySelector('#pg-save').addEventListener('click', async ()=>{
      const body = s.querySelector('#pg-body').value;
      try{
        if(PAGES.find(p=>p.slug===slug)) await DG.update('pages','slug=eq.'+slug,{ body, updated_at:new Date().toISOString() });
        else await DG.insert('pages',[{ slug, title:row.title, body }]);
        s.querySelector('#pg-msg').innerHTML='<p class="ok">Saved. The site shows this from the next reload.</p>';
      }catch(e){ s.querySelector('#pg-msg').innerHTML='<p class="err">'+esc(e.message)+'</p>'; }
    });
    s.querySelector('#pg-reset').addEventListener('click', async ()=>{
      try{
        if(PAGES.find(p=>p.slug===slug)) await DG.update('pages','slug=eq.'+slug,{ body:'' });
        s.querySelector('#pg-msg').innerHTML='<p class="ok">Back to the built-in wording.</p>';
      }catch(e){ s.querySelector('#pg-msg').innerHTML='<p class="err">'+esc(e.message)+'</p>'; }
    });
  }

  /* ---------- settings ---------- */
  async function settings(){
    await loadSettings();
    const s = SETTINGS||{};
    view().innerHTML = `
      <h1>Shop settings</h1><p class="sub">These feed the storefront and the WhatsApp messages.</p>
      <div class="field"><label>Shop name</label><input id="s-name" value="${esc(s.shop_name||'3D Goblet')}"></div>
      <div class="field"><label>WhatsApp number (with country code, no +)</label><input id="s-wa" value="${esc(s.whatsapp||'')}"></div>
      <div class="field"><label>Email</label><input id="s-email" value="${esc(s.email||'')}"></div>
      <div class="field"><label>Address (shown on the contact page)</label><textarea id="s-addr">${esc(s.address||'')}</textarea></div>
      <div class="field"><label>GSTIN</label><input id="s-gst" value="${esc(s.gstin||'')}"></div>
      <div class="grid2">
        <div class="field"><label>Delivery charge (₹)</label><input id="s-ship" inputmode="decimal" value="${s.shipping_flat||0}"></div>
        <div class="field"><label>Free delivery above (₹)</label><input id="s-free" inputmode="decimal" value="${s.free_ship_above||0}"></div>
      </div>
      <div class="field"><label>Razorpay payment link (optional)</label><input id="s-rzp" value="${esc(s.razorpay_link||'')}" placeholder="https://rzp.io/l/..."></div>
      <label class="chk"><input type="checkbox" id="s-cod" ${s.cod_enabled?'checked':''}> Cash on delivery available</label>
      <button class="btn" id="s-save" style="width:100%;margin-top:16px">Save settings</button>
      <div id="s-msg"></div>`;
    $('#s-save').addEventListener('click', async ()=>{
      const patch = {
        shop_name: $('#s-name').value, whatsapp: $('#s-wa').value.replace(/[^0-9]/g,''),
        email: $('#s-email').value, address: $('#s-addr').value, gstin: $('#s-gst').value,
        shipping_flat: Number($('#s-ship').value||0), free_ship_above: Number($('#s-free').value||0),
        razorpay_link: $('#s-rzp').value, cod_enabled: $('#s-cod').checked, updated_at:new Date().toISOString()
      };
      try{ await DG.update('settings','id=eq.1',patch); SETTINGS=null; $('#s-msg').innerHTML='<p class="ok">Saved.</p>'; }
      catch(e){ $('#s-msg').innerHTML='<p class="err">'+esc(e.message)+'</p>'; }
    });
  }

  /* ---------- reports ---------- */
  async function reports(){
    view().innerHTML = `<h1>Reports</h1><p class="sub">Loading…</p>`;
    try{
      const rows = await DG.select('orders','select=*,order_items(name,qty,price)&order=created_at.desc&limit=500');
      const months = {};
      rows.forEach(o=>{ const k = (o.created_at||'').slice(0,7); months[k] = months[k] || {count:0,total:0,paid:0,unpaid:0}; const m=months[k]; m.count++; m.total+=Number(o.total||0); if(o.payment_status==='paid') m.paid+=Number(o.total||0); else m.unpaid+=Number(o.total||0); });
      const keys = Object.keys(months).sort().reverse();
      const prod = {};
      rows.forEach(o=>(o.order_items||[]).forEach(i=>{ prod[i.name]=(prod[i.name]||0)+i.qty; }));
      const top = Object.entries(prod).sort((a,b)=>b[1]-a[1]).slice(0,8);
      view().innerHTML = `<h1>Reports</h1><p class="sub">Sales by month, best sellers, and a CSV of every order.</p>
        <table class="table"><thead><tr><th>Month</th><th>Orders</th><th>Paid</th><th>Unpaid</th></tr></thead><tbody>
        ${keys.map(k=>`<tr><td>${k}</td><td>${months[k].count}</td><td>${money(months[k].paid)}</td><td>${money(months[k].unpaid)}</td></tr>`).join('') || '<tr><td colspan="4">No orders yet</td></tr>'}
        </tbody></table>
        <h2>Best sellers</h2>
        <table class="table"><tbody>${top.map(([n,q])=>`<tr><td>${esc(n)}</td><td>${q}</td></tr>`).join('') || '<tr><td>No sales yet</td></tr>'}</tbody></table>
        <button class="btn" id="csv" style="width:100%;margin-top:18px">Download orders CSV</button>`;
      $('#csv').addEventListener('click', ()=>{
        const head = ['ref','date','name','phone','email','address','city','state','pincode','items','total','payment_method','payment_status','status','note'];
        const lines = rows.map(o=>[
          o.ref, o.created_at, o.customer_name, o.phone, o.email||'', o.address, o.city||'', o.state||'', o.pincode||'',
          (o.order_items||[]).map(i=>`${i.name} x${i.qty}`).join('; '), o.total, o.payment_method, o.payment_status, o.status, (o.admin_note||'').replace(/\n/g,' ')
        ].map(v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"').join(','));
        const blob = new Blob([head.join(',')+'\n'+lines.join('\n')], {type:'text/csv'});
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '3dgoblet-orders.csv'; a.click();
      });
    }catch(e){ view().innerHTML = `<h1>Reports</h1><p class="err">${esc(e.message)}</p>`; }
  }

  boot();
})();
