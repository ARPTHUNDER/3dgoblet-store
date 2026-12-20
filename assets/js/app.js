/* 3D Goblet — storefront behaviour */
(function(){
  const WA='916378160541';
  const KEY='3dgoblet-cart-v1';
  const money=n=>'₹'+Number(n).toLocaleString('en-IN');

  const read=()=>{try{return JSON.parse(localStorage.getItem(KEY))||[]}catch(e){return []}};
  const write=v=>{localStorage.setItem(KEY,JSON.stringify(v)); paintCount()};

  function paintCount(){
    const n=read().reduce((s,i)=>s+i.qty,0);
    document.querySelectorAll('[data-cart-count]').forEach(el=>{
      el.textContent=n; el.classList.toggle('on',n>0);
    });
  }

  function toast(msg){
    const t=document.querySelector('[data-toast]');
    if(!t) return;
    t.textContent=msg; t.classList.add('on');
    clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove('on'),2400);
  }

  let catalog=null;
  async function loadCatalog(){
    if(catalog) return catalog;
    const r=await fetch('/assets/data/products.json');
    catalog=await r.json();
    return catalog;
  }

  /* mobile nav */
  const mb=document.querySelector('[data-menu-btn]');
  const mn=document.querySelector('[data-mobile-nav]');
  if(mb&&mn) mb.addEventListener('click',()=>{
    const open=mn.classList.toggle('open');
    mb.setAttribute('aria-expanded',open?'true':'false');
  });

  /* product page */
  const opts=document.querySelector('[data-opts]');
  if(opts) opts.addEventListener('click',e=>{
    const b=e.target.closest('.opt'); if(!b) return;
    opts.querySelectorAll('.opt').forEach(o=>o.setAttribute('aria-pressed','false'));
    b.setAttribute('aria-pressed','true');
  });

  let qty=1;
  const qEl=document.querySelector('[data-qty]');
  document.querySelectorAll('[data-q]').forEach(b=>b.addEventListener('click',()=>{
    qty=Math.max(1,Math.min(20,qty+(b.dataset.q==='+'?1:-1)));
    if(qEl) qEl.textContent=qty;
  }));

  const addBtn=document.querySelector('[data-add]');
  if(addBtn) addBtn.addEventListener('click',()=>{
    const id=addBtn.dataset.add;
    const optEl=document.querySelector('[data-opts] .opt[aria-pressed="true"]');
    const opt=optEl?optEl.textContent.trim():'';
    const cart=read();
    const found=cart.find(i=>i.id===id&&i.opt===opt);
    if(found) found.qty+=qty; else cart.push({id,qty,opt});
    write(cart);
    toast('Added to cart');
  });

  /* shop filters */
  const chips=[...document.querySelectorAll('[data-filter]')];
  if(chips.length){
    const apply=cat=>{
      chips.forEach(c=>c.setAttribute('aria-pressed',c.dataset.filter===cat?'true':'false'));
      let shown=0;
      document.querySelectorAll('[data-card]').forEach(card=>{
        const ok=cat==='All'||card.dataset.cat===cat;
        card.style.display=ok?'':'none';
        if(ok) shown++;
      });
      const empty=document.querySelector('[data-empty]');
      if(empty) empty.style.display=shown?'none':'block';
    };
    chips.forEach(c=>c.addEventListener('click',()=>apply(c.dataset.filter)));
    const q=new URLSearchParams(location.search).get('c');
    apply(q||'All');
  }

  /* cart page */
  const linesEl=document.querySelector('[data-cart-lines]');
  if(linesEl){
    loadCatalog().then(list=>{
      const render=()=>{
        const cart=read();
        const empty=document.querySelector('[data-cart-empty]');
        if(!cart.length){ linesEl.innerHTML=''; if(empty) empty.style.display='block'; paintTotals(0); return; }
        if(empty) empty.style.display='none';
        linesEl.innerHTML=cart.map((it,idx)=>{
          const p=list.find(x=>x.id===it.id)||{name:it.id,img:'',price:0};
          return `<div class="line">
            <img src="/assets/img/${p.img}" alt="${p.name}">
            <div>
              <a href="/shop/${p.id}.html" style="font-weight:500">${p.name}</a>
              ${it.opt?`<div class="mono" style="margin-top:4px">${it.opt}</div>`:''}
              <div style="margin-top:8px;display:flex;align-items:center;gap:10px">
                <div class="qty"><button data-line-q="-" data-i="${idx}">−</button><span>${it.qty}</span><button data-line-q="+" data-i="${idx}">+</button></div>
                <button class="rm" data-rm="${idx}">Remove</button>
              </div>
            </div>
            <div>${money((p.price||0)*it.qty)}</div>
          </div>`;
        }).join('');
        paintTotals(cart.reduce((s,it)=>{const p=list.find(x=>x.id===it.id);return s+((p&&p.price)||0)*it.qty},0));
      };
      const paintTotals=sub=>{
        document.querySelectorAll('[data-subtotal],[data-total]').forEach(el=>el.textContent=money(sub));
      };
      linesEl.addEventListener('click',e=>{
        const rm=e.target.closest('[data-rm]');
        const q=e.target.closest('[data-line-q]');
        const cart=read();
        if(rm){ cart.splice(+rm.dataset.rm,1); write(cart); render(); }
        if(q){ const i=+q.dataset.i; cart[i].qty=Math.max(1,cart[i].qty+(q.dataset.lineQ==='+'?1:-1)); write(cart); render(); }
      });
      render();
    });
  }

  /* checkout */
  const coForm=document.querySelector('[data-checkout]');
  if(coForm){
    loadCatalog().then(list=>{
      const cart=read();
      const box=document.querySelector('[data-checkout-lines]');
      let total=0;
      if(box){
        box.innerHTML=cart.length?cart.map(it=>{
          const p=list.find(x=>x.id===it.id)||{name:it.id,price:0};
          total+=(p.price||0)*it.qty;
          return `<div class="row"><span>${p.name}${it.opt?' · '+it.opt:''} × ${it.qty}</span><span>${money((p.price||0)*it.qty)}</span></div>`;
        }).join(''):'<div class="row"><span>Cart is empty</span><span></span></div>';
        const t=document.querySelector('[data-checkout-total]');
        if(t) t.textContent=money(total);
      }
      coForm.addEventListener('submit',ev=>{
        ev.preventDefault();
        const f=new FormData(coForm);
        if(!read().length){ toast('Your cart is empty'); return; }
        const items=read().map(it=>{
          const p=list.find(x=>x.id===it.id)||{name:it.id,price:0};
          return `• ${p.name}${it.opt?' ('+it.opt+')':''} × ${it.qty} — ${p.price?money(p.price*it.qty):'price on request'}`;
        }).join('\n');
        const msg=`New order from the website\n\n${items}\n\nTotal shown: ${money(total)} (delivery to be added)\n\nName: ${f.get('name')}\nPhone: ${f.get('phone')}\nEmail: ${f.get('email')||'-'}\nAddress: ${f.get('address')}, ${f.get('city')}, ${f.get('state')} ${f.get('pincode')}\nPayment: ${f.get('pay')}\nNote: ${f.get('note')||'-'}`;
        const url='https://wa.me/'+WA+'?text='+encodeURIComponent(msg);
        const m=document.querySelector('[data-msg]');
        if(m){ m.classList.add('on'); m.innerHTML='Order ready. <a href="'+url+'" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline">Tap to send it on WhatsApp →</a>'; }
        window.open(url,'_blank');
      });
    });
  }

  /* custom form */
  const cuForm=document.querySelector('[data-custom]');
  if(cuForm) cuForm.addEventListener('submit',ev=>{
    ev.preventDefault();
    const f=new FormData(cuForm);
    const msg=`Custom order enquiry\n\nWhat: ${f.get('requirement')}\nModel: ${f.get('model')}\nSize: ${f.get('size')||'-'}\nQuantity: ${f.get('quantity')||'-'}\nMaterial: ${f.get('material')}\nColour: ${f.get('colour')||'-'}\n\nName: ${f.get('name')}\nPhone: ${f.get('phone')}\nEmail: ${f.get('email')||'-'}`;
    const url='https://wa.me/'+WA+'?text='+encodeURIComponent(msg);
    const m=document.querySelector('[data-msg]');
    if(m){ m.classList.add('on'); m.innerHTML='Enquiry ready. <a href="'+url+'" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline">Tap to send it on WhatsApp →</a> and attach your photos there.'; }
    window.open(url,'_blank');
  });

  paintCount();
})();
