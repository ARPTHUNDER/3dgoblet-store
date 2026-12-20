/* 3D Goblet — storefront behaviour (live catalogue with static fallback) */
(function(){
  const CFG = window.DG_CONFIG || {};
  const WA = CFG.whatsapp || '916378160541';
  const KEY = '3dgoblet-cart-v1';
  const money = n => '₹' + Number(n).toLocaleString('en-IN');
  const esc = s => String(s==null?'':s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

  const read = () => { try{ return JSON.parse(localStorage.getItem(KEY))||[] }catch(e){ return [] } };
  const write = v => { localStorage.setItem(KEY, JSON.stringify(v)); paintCount() };

  function paintCount(){
    const n = read().reduce((s,i)=>s+i.qty,0);
    document.querySelectorAll('[data-cart-count]').forEach(el=>{ el.textContent=n; el.classList.toggle('on', n>0); });
  }
  function toast(msg){
    const t = document.querySelector('[data-toast]'); if(!t) return;
    t.textContent = msg; t.classList.add('on');
    clearTimeout(t._h); t._h = setTimeout(()=>t.classList.remove('on'), 2600);
  }

  /* ---------- catalogue ---------- */
  let CATALOG = null;

  function fromDb(p){
    return {
      id: p.slug, uuid: p.id, name: p.name, cat: p.category,
      price: p.price==null?null:Number(p.price),
      blurb: p.blurb||'', description: p.description||'',
      img: (p.images && p.images[0]) ? p.images[0].replace(/^\/?assets\/img\//,'') : '',
      imageUrl: (p.images && p.images[0]) || '',
      opts: p.options||[], made: p.made||'Made to order', sort: p.sort||0
    };
  }

  let CATEGORIES = null;

  async function catalog(){
    if(CATALOG) return CATALOG;
    let list = null;
    if(window.DG){
      try{
        const [rows, cats, links] = await Promise.all([
          DG.publicSelect('products','select=*&active=eq.true&order=sort.asc'),
          DG.publicSelect('categories','select=*&active=eq.true&order=sort.asc').catch(()=>[]),
          DG.publicSelect('product_categories','select=product_id,category_id').catch(()=>[])
        ]);
        if(Array.isArray(rows) && rows.length){
          const byId = {};
          (cats||[]).forEach(c=>{ byId[c.id] = c; });
          CATEGORIES = (cats||[]).map(c=>c.name);
          list = rows.map(p=>{
            const item = fromDb(p);
            const mine = (links||[]).filter(l=>l.product_id===p.id).map(l=>byId[l.category_id] && byId[l.category_id].name).filter(Boolean);
            item.cats = mine.length ? mine : [p.category];
            return item;
          });
        }
      }catch(e){ console.warn('live catalogue unavailable', e.message); }
    }
    if(!list){
      try{
        const r = await fetch('assets/data/products.json');
        const j = await r.json();
        list = j.map(x=>({id:x.id, uuid:null, name:x.name, cat:x.cat, price:x.price, blurb:x.blurb, description:'', img:x.img, imageUrl:'assets/img/'+x.img, opts:x.opts||[], made:x.made||'Made to order', cats:[x.cat]}));
      }catch(e){ list = []; }
    }
    CATALOG = list;
    return list;
  }

  const imgSrc = p => p.imageUrl && p.imageUrl.startsWith('http') ? p.imageUrl : ('assets/img/' + p.img);

  /* ---------- mobile nav ---------- */
  const mb = document.querySelector('[data-menu-btn]'), mn = document.querySelector('[data-mobile-nav]');
  if(mb&&mn) mb.addEventListener('click',()=>{
    const open = mn.classList.toggle('open');
    mb.setAttribute('aria-expanded', open?'true':'false');
  });

  /* ---------- shop grid ---------- */
  const grid = document.querySelector('[data-grid]');
  if(grid){
    catalog().then(list=>{
      const catOf = el => el.dataset.cat;
      const catsOf = p => (p.cats && p.cats.length ? p.cats : [p.cat]);
      const cardHtml = p => `<a class="card" href="p-${esc(p.id)}.html" data-card data-slug="${esc(p.id)}" data-cat="${esc(p.cat)}" data-cats="${esc(catsOf(p).join('|'))}">
        <div class="ph"><img src="${esc(imgSrc(p))}" alt="${esc(p.name)}" loading="lazy"></div>
        <div class="cat">${esc(catsOf(p).join(' · '))}</div>
        <h3>${esc(p.name)}</h3>
        <div class="price">${p.price?money(p.price):'<span class="ask">Price on request</span>'}</div>
      </a>`;
      const existing = [...grid.querySelectorAll('[data-card]')].map(c=>c.dataset.slug);
      const listIds = list.map(p=>p.id);
      const same = existing.length===listIds.length && existing.every((s,i)=>s===listIds[i]);
      if(!same) grid.innerHTML = list.map(cardHtml).join('');
      const chips = [...document.querySelectorAll('[data-filter]')];
      const ordered = (CATEGORIES && CATEGORIES.length) ? CATEGORIES : [...new Set(list.flatMap(p=>p.cats||[p.cat]))];
      const cats = ['All', ...ordered];
      const chipWrap = document.querySelector('[data-filters]');
      if(chipWrap && [...chipWrap.children].map(c=>c.dataset.filter).join('|') !== cats.join('|')){
        chipWrap.innerHTML = cats.map((c,i)=>`<button class="chip" data-filter="${esc(c)}" aria-pressed="${i===0}">${esc(c)}</button>`).join('');
        bindFilters();
      }
      applyFilter();
    });
  }

  function applyFilter(){
    const active = document.querySelector('[data-filter][aria-pressed="true"]');
    const cat = active ? active.dataset.filter : 'All';
    let shown = 0;
    document.querySelectorAll('[data-card]').forEach(card=>{
      const mine = (card.dataset.cats||card.dataset.cat||'').split('|');
      const ok = cat==='All' || mine.includes(cat);
      card.style.display = ok?'':'none';
      if(ok) shown++;
    });
    const empty = document.querySelector('[data-empty]');
    if(empty) empty.style.display = shown?'none':'block';
  }
  function bindFilters(){
    const chips = [...document.querySelectorAll('[data-filter]')];
    chips.forEach(c=>c.addEventListener('click',()=>{
      chips.forEach(x=>x.setAttribute('aria-pressed', x===c?'true':'false'));
      applyFilter();
    }));
    const q = new URLSearchParams(location.search).get('c');
    if(q){
      const hit = chips.find(c=>c.dataset.filter.toLowerCase()===q.toLowerCase());
      if(hit){ chips.forEach(x=>x.setAttribute('aria-pressed', x===hit?'true':'false')); }
    }
  }
  if(document.querySelector('[data-filters]')) bindFilters();

  /* ---------- product page ---------- */
  const pdp = document.querySelector('[data-product]');
  if(pdp){
    const slug = pdp.dataset.product;
    catalog().then(list=>{
      const p = list.find(x=>x.id===slug);
      if(!p) return;
      const set = (sel,val)=>{ const el=pdp.querySelector(sel); if(el) el.innerHTML = val; };
      const catsEl = pdp.querySelector('[data-f-cats]');
      if(catsEl) catsEl.textContent = (p.cats && p.cats.length ? p.cats.join(' · ') : p.cat);
      set('[data-f-name]', esc(p.name));
      set('[data-f-price]', p.price?money(p.price):'<span class="mono" style="font-size:12px">Price on request</span>');
      set('[data-f-blurb]', esc(p.blurb));
      const img = pdp.querySelector('[data-f-img]'); if(img) img.src = imgSrc(p);
      const opts = pdp.querySelector('[data-f-opts]');
      if(opts && p.opts.length) opts.innerHTML = p.opts.map((o,i)=>`<button class="opt" aria-pressed="${i===0}">${esc(o)}</button>`).join('');
      pdp.dataset.price = p.price==null?'':p.price;
      pdp.dataset.uuid = p.uuid||'';
      document.title = p.name + ' — 3D Goblet';
      const buy = pdp.querySelector('[data-buy]');
      if(buy){
        if(p.price){
          buy.innerHTML = `<div class="qty"><button data-q="-">−</button><span data-qty>1</span><button data-q="+">+</button></div>
            <button class="btn" data-add="${esc(p.id)}">Add to cart</button>`;
          bindBuy();
        }
      }
    });
  }

  const optsEl = document.querySelector('[data-opts]');
  if(optsEl) optsEl.addEventListener('click', e=>{
    const b = e.target.closest('.opt'); if(!b) return;
    optsEl.querySelectorAll('.opt').forEach(o=>o.setAttribute('aria-pressed','false'));
    b.setAttribute('aria-pressed','true');
  });

  let qty = 1;
  function bindBuy(){
    const qEl = document.querySelector('[data-qty]');
    document.querySelectorAll('[data-q]').forEach(b=>b.onclick = ()=>{
      qty = Math.max(1, Math.min(20, qty + (b.dataset.q==='+'?1:-1)));
      if(qEl) qEl.textContent = qty;
    });
    const addBtn = document.querySelector('[data-add]');
    if(addBtn) addBtn.onclick = async ()=>{
      const id = addBtn.dataset.add;
      const optEl = document.querySelector('[data-opts] .opt[aria-pressed="true"]');
      const opt = optEl ? optEl.textContent.trim() : '';
      const list = await catalog();
      const p = list.find(x=>x.id===id)||{};
      const cart = read();
      const found = cart.find(i=>i.id===id && i.opt===opt);
      if(found){ found.qty += qty; found.name = found.name || p.name; found.price = found.price!=null ? found.price : p.price; found.uuid = found.uuid || p.uuid || null; }
      else cart.push({id, uuid:p.uuid||null, name:p.name, price:p.price, img:p.img, opt, qty});
      write(cart); toast('Added to cart');
    };
  }
  bindBuy();

  /* ---------- cart ---------- */
  const linesEl = document.querySelector('[data-cart-lines]');
  if(linesEl){
    const render = async ()=>{
      const cart = read();
      const empty = document.querySelector('[data-cart-empty]');
      if(!cart.length){ linesEl.innerHTML=''; if(empty) empty.style.display='block'; paintTotals(0); return; }
      if(empty) empty.style.display='none';
      const list = await catalog();
      let total = 0;
      linesEl.innerHTML = cart.map((it,idx)=>{
        const p = list.find(x=>x.id===it.id) || it;
        const price = it.price!=null?it.price:(p.price||0);
        total += price * it.qty;
        return `<div class="line">
          <img src="${esc(imgSrc(p))}" alt="${esc(p.name||'')}">
          <div>
            <a href="p-${esc(it.id)}.html" style="font-weight:500">${esc(p.name||it.id)}</a>
            ${it.opt?`<div class="mono" style="margin-top:4px">${esc(it.opt)}</div>`:''}
            <div style="margin-top:8px;display:flex;align-items:center;gap:10px">
              <div class="qty"><button data-line-q="-" data-i="${idx}">−</button><span>${it.qty}</span><button data-line-q="+" data-i="${idx}">+</button></div>
              <button class="rm" data-rm="${idx}">Remove</button>
            </div>
          </div>
          <div>${money(price*it.qty)}</div>
        </div>`;
      }).join('');
      paintTotals(total);
    };
    const paintTotals = sub => document.querySelectorAll('[data-subtotal],[data-total]').forEach(el=>el.textContent=money(sub));
    linesEl.addEventListener('click', e=>{
      const rm = e.target.closest('[data-rm]'), q = e.target.closest('[data-line-q]');
      const cart = read();
      if(rm){ cart.splice(+rm.dataset.rm,1); write(cart); render(); }
      if(q){ const i=+q.dataset.i; cart[i].qty = Math.max(1, cart[i].qty + (q.dataset.lineQ==='+'?1:-1)); write(cart); render(); }
    });
    render();
  }

  /* ---------- checkout ---------- */
  const coForm = document.querySelector('[data-checkout]');
  if(coForm){
    const render = async ()=>{
      const cart = read();
      const list = await catalog();
      const priceOf = it => { if(it.price!=null) return it.price; const p = list.find(x=>x.id===it.id); return p && p.price ? p.price : 0; };
      const box = document.querySelector('[data-checkout-lines]');
      let total = 0;
      if(box){
        box.innerHTML = cart.length ? cart.map(it=>{
          const price = priceOf(it);
          total += price*it.qty;
          return `<div class="row"><span>${esc(it.name)}${it.opt?' · '+esc(it.opt):''} × ${it.qty}</span><span>${money(price*it.qty)}</span></div>`;
        }).join('') : '<div class="row"><span>Cart is empty</span><span></span></div>';
        const t = document.querySelector('[data-checkout-total]'); if(t) t.textContent = money(total);
      }
      return total;
    };
    render();
    coForm.addEventListener('submit', async ev=>{
      ev.preventDefault();
      const cart = read();
      if(!cart.length){ toast('Your cart is empty'); return; }
      const f = new FormData(coForm);
      const btn = coForm.querySelector('button[type=submit]');
      if(btn){ btn.disabled = true; btn.textContent = 'Placing order…'; }
      const list2 = await catalog();
      const resolve = it => { if(it.price!=null) return it.price; const p = list2.find(x=>x.id===it.id); return (p && p.price) ? p.price : 0; };
      const items = cart.map(it=>{ const p = list2.find(x=>x.id===it.id)||{}; return { product_id: it.uuid||p.uuid||null, name: it.name||p.name||it.id, option: it.opt||null, qty: it.qty, price: resolve(it) }; });
      const subtotal = items.reduce((s,i)=>s + (i.price||0)*i.qty, 0);
      let ref = null, err = null;
      if(window.DG){
        try{
          const r = await DG.rpc('place_order', { payload:{
            name:f.get('name'), phone:f.get('phone'), email:f.get('email'), address:f.get('address'),
            city:f.get('city'), state:f.get('state'), pincode:f.get('pincode'), note:f.get('note'),
            payment_method: f.get('pay'), subtotal: subtotal, items: items
          }});
          ref = r && r.ref;
        }catch(e){ err = e.message; }
      }
      const lines = cart.map(it=>`• ${it.name||it.id}${it.opt?' ('+it.opt+')':''} × ${it.qty} — ${money((it.price||0)*it.qty)}`).join('\n');
      const msg = `New order${ref?(' '+ref):''} from the website\n\n${lines}\n\nTotal: ${money(subtotal)} (delivery to be added)\n\nName: ${f.get('name')}\nPhone: ${f.get('phone')}\nEmail: ${f.get('email')||'-'}\nAddress: ${f.get('address')}, ${f.get('city')}, ${f.get('state')} ${f.get('pincode')}\nPayment: ${f.get('pay')}\nNote: ${f.get('note')||'-'}${err?('\n\n(Order could not be saved automatically: '+err+')'):''}`;
      const url = 'https://wa.me/'+WA+'?text='+encodeURIComponent(msg);
      const m = document.querySelector('[data-msg]');
      if(m){
        m.classList.add('on');
        m.innerHTML = (ref ? `<b>Order ${esc(ref)} placed.</b> ` : '<b>Order ready.</b> ') +
          `<a href="${url}" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline">Send it on WhatsApp →</a>`;
      }
      window.open(url,'_blank');
      localStorage.removeItem(KEY); paintCount();
      if(btn){ btn.disabled = false; btn.textContent = 'Place order'; }
    });
  }

  /* ---------- custom enquiry ---------- */
  const cuForm = document.querySelector('[data-custom]');
  if(cuForm) cuForm.addEventListener('submit', async ev=>{
    ev.preventDefault();
    const f = new FormData(cuForm);
    const btn = cuForm.querySelector('button[type=submit]');
    if(btn){ btn.disabled = true; btn.textContent = 'Sending…'; }
    let photos = [], note = '';
    const files = [...(cuForm.querySelector('input[type=file]')?.files || [])].slice(0,5);
    if(window.DG && files.length){
      for(const file of files){
        try{
          const ext = (file.name.split('.').pop()||'jpg').toLowerCase();
          const path = `enq/${Date.now()}-${Math.random().toString(36).slice(2,8)}.${ext}`;
          const stored = await DG.upload('enquiry-photos', path, file);
          photos.push(stored);
        }catch(e){ note = ' (photos could not be uploaded: ' + e.message + ')'; }
      }
    }
    let saved = false;
    if(window.DG){
      try{
        await DG.rpc('place_enquiry', { payload:{
          name:f.get('name'), phone:f.get('phone'), email:f.get('email'), requirement:f.get('requirement'),
          model:f.get('model'), size:f.get('size'), quantity:f.get('quantity'),
          material:f.get('material'), colour:f.get('colour'), photos: photos
        }});
        saved = true;
      }catch(e){ note += ' (' + e.message + ')'; }
    }
    const msg = `Custom order enquiry\n\nWhat: ${f.get('requirement')}\nModel: ${f.get('model')}\nSize: ${f.get('size')||'-'}\nQuantity: ${f.get('quantity')||'-'}\nMaterial: ${f.get('material')}\nColour: ${f.get('colour')||'-'}\n\nName: ${f.get('name')}\nPhone: ${f.get('phone')}\nEmail: ${f.get('email')||'-'}${note}`;
    const url = 'https://wa.me/'+WA+'?text='+encodeURIComponent(msg);
    const m = document.querySelector('[data-msg]');
    if(m){
      m.classList.add('on');
      m.innerHTML = (saved?'<b>Enquiry saved.</b> ':'<b>Enquiry ready.</b> ') +
        `<a href="${url}" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline">Send it on WhatsApp →</a> and attach your photos there.`;
    }
    window.open(url,'_blank');
    if(btn){ btn.disabled = false; btn.textContent = 'Send enquiry'; }
  });

  /* ---------- editable pages ---------- */
  const pageEl = document.querySelector('[data-page]');
  if(pageEl && window.DG){
    DG.publicSelect('pages','select=title,body&slug=eq.'+encodeURIComponent(pageEl.dataset.page)).then(rows=>{
      if(rows && rows[0] && rows[0].body && rows[0].body.trim().length > 20){
        pageEl.innerHTML = rows[0].body;
      }
    }).catch(()=>{});
  }

  paintCount();
})();
