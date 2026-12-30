/* غيث ويب — محرك الموقع (الطلب يُكمَل ويُدفع بالاتفاق على واتساب) */
(function () {
  "use strict";

  /* ---------------- storage ---------------- */
  const KEY = "ghaithweb.db.v2";
  const freshDB = () => ({
    version: 2,
    siteWallet: 0,              // إيرادات الموقع (بالدولار)
    clientCredit: 0,            // رصيد العميل للاستخدام
    currency: "USD",
    mode: "sandbox",            // sandbox | live
    providers: { payoneer: { holder: "", currency: "USD", bank: "", iban: "", swift: "" }, wise: "", gateway: "" },
    txs: [],
    orders: [],
    subs: [],
    invoices: [],
    requests: [],
    seq: 1
  });
  let DB;
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      DB = raw ? JSON.parse(raw) : freshDB();
    } catch (e) { DB = freshDB(); }
    const _p = DB.providers || {};
    DB.providers = {
      payoneer: (typeof _p.payoneer === "object" && _p.payoneer) ? Object.assign({ holder: "", currency: "USD", bank: "", iban: "", swift: "" }, _p.payoneer) : { holder: "", currency: "USD", bank: "", iban: "", swift: "" },
      wise: typeof _p.wise === "string" ? _p.wise : "",
      gateway: typeof _p.gateway === "string" ? _p.gateway : ""
    };
    ["txs", "orders", "subs", "invoices", "requests"].forEach(k => { if (!Array.isArray(DB[k])) DB[k] = []; });
    if (typeof DB.seq !== "number") DB.seq = 1;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {} }
  function uid(prefix) {
    const n = DB.seq++;
    save();
    return prefix + "-" + String(n).padStart(4, "0");
  }

  /* ---------------- money & currency ---------------- */
  function cur() { return CURRENCIES.find(c => c.code === DB.currency) || CURRENCIES[0]; }
  function money(usd) {
    const c = cur();
    let v = usd * c.rate;
    const dec = Math.abs(v % 1) > 0.001 ? (c.decimals === 0 ? 0 : 2) : 0;
    v = Number(v.toFixed(dec));
    return "\u2066" + v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + " " + c.sym + "\u2069";
  }
  const fmtDate = ts => new Date(ts).toLocaleDateString("ar-TN", { day: "2-digit", month: "short", year: "numeric" });
  const nowISO = () => Date.now();

  /* ---------------- catalogue ---------------- */
  const svc = id => SERVICES.find(s => s.id === id);
  const plan = id => PLANS.find(p => p.id === id);
  function quote(serviceId, addonIds) {
    const s = svc(serviceId);
    if (!s) return { base: 0, addons: 0, total: 0, lines: [] };
    const addons = (addonIds || []).map(id => ADDONS.find(a => a.id === id)).filter(Boolean);
    const addonSum = addons.reduce((t, a) => t + a.p, 0);
    return { base: s.price, addons: addonSum, total: s.price + addonSum, lines: addons };
  }

  /* ---------------- ui helpers ---------------- */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = str => String(str == null ? "" : str).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let toastT;
  function toast(msg) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("on");
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.remove("on"), 2600);
  }

  /* ---------------- header / nav ---------------- */
  const ROUTES = [
    { h: "#/", n: "الرئيسية", k: "home" },
    { h: "#/services", n: "الخدمات", k: "services" },
    { h: "#/pricing", n: "الباقات", k: "pricing" },
    { h: "#/wallet", n: "محفظتي", k: "wallet" },
    { h: "#/connect", n: "الدفع", k: "connect" }
  ];
  function renderNav(active) {
    return ROUTES.map(r =>
      `<a href="${r.h}" data-nav="${r.k}" data-testid="nav-${r.k}" class="${r.k === active ? "on" : ""}">${r.n}</a>`
    ).join("");
  }
  function renderCurrency() {
    return `<select id="curSel" class="inp" style="width:auto;padding:6px 28px 6px 10px;font-size:12.5px;border-radius:9px" aria-label="اختيار العملة">
      ${CURRENCIES.map(c => `<option value="${c.code}" ${c.code === DB.currency ? "selected" : ""}>${c.code} · ${c.name}</option>`).join("")}
    </select>`;
  }

  /* ---------------- views ---------------- */
  function viewHome() {
    const featured = SERVICES.filter(s => s.hot);
    return `
    <div class="wrap hero">
      <div>
        <span class="kick">● نعمل الآن مع تجار ومبدعي الخليج والمغرب</span>
        <h1>حلول ذكاء اصطناعي عملية<br>تُسلَّم <em>في أسبوع</em>، وتُقاس بالأرقام.</h1>
        <p class="lead">${esc(BRAND.tag)}. ثلاث ركائز فقط: متجر يعمل، محتوى بلهجتك، وقوائم ثلاثية الأبعاد وحقائب تعليمية — بلا وعود لا تُقاس.</p>
        <div class="hero-cta">
          <a class="btn btn-p" href="#/services" data-testid="cta-services">اطّلع على الخدمات</a>
          <a class="btn btn-g" href="#/pricing" data-testid="cta-pricing">الأسعار والاشتراك</a>
        </div>
        <div class="hero-note">
          <span><b>دفع مرن</b> من أي بلد</span>
          <span><b>محفظة</b> وفواتير جاهزة</span>
          <span><b>ربط</b> (Payoneer) لاحقًا</span>
        </div>
      </div>
      <div class="mock" aria-hidden="true">
        <div class="bar"><i></i><i></i><i></i><span class="title">طلب جديد · متجر إلكتروني</span></div>
        <div class="row"><span>الحالة</span><b class="pill">قيد التنفيذ</b></div>
        <div class="row"><span>اللهجة</span><b>خليجي مبسّط</b></div>
        <div class="row"><span>المدة</span><b>7 أيام</b></div>
        <div class="row"><span>الدفع</span><b class="pill gold">يُتفق عليه في واتساب</b></div>
        <div class="kpi">
          <div><b>\u2066-52%\u2069</b><span>زمن الإنتاج</span></div>
          <div><b>\u2066-34%\u2069</b><span>تكلفة التشغيل</span></div>
        </div>
      </div>
    </div>
    <div class="wrap" style="padding-bottom:18px">
      <div class="trust">
        ${TRUST.map(t => `<div><b>\u2066${esc(t[0])}\u2069</b><span>${esc(t[1])}</span></div>`).join("")}
      </div>
    </div>

    <section class="blk tint">
      <div class="wrap">
        <div class="sec-head">
          <div><span class="num">01 — الخدمات</span><h2>ثلاث ركائز، لا قائمة لا تنتهي</h2></div>
          <p>كل خدمة لها نطاق مكتوب وسعر ومدة ومعيار قياس. وما لا نقدمه مذكور صراحةً في صفحتها.</p>
        </div>
        <div class="cards" id="homeCards">
          ${featured.map(cardHTML).join("")}
        </div>
        <div class="center" style="margin-top:22px"><a class="btn btn-g" href="#/services" data-testid="all-services">كل الخدمات (${SERVICES.length})</a></div>
      </div>
    </section>

        <section class="blk">
      <div class="wrap">
        <div class="sec-head"><div><span class="num">02 — تجربة</span><h2>القائمة ثلاثية الأبعاد تُجرَّب هنا</h2></div>
          <p>مرّر المؤشر أو اضغط الصنف. هذه معاينة بنفس الحجم الذي يراه عميلك من الهاتف.</p></div>
        <div class="demo3d" id="demo3d">
          ${[["☕", "قهوة مختصة", 12, "تُحمَّص أسبوعيًا"],
             ["🍛", "طبق اليوم", 28, "يتغيّر كل يوم"],
             ["🍧", "حلوى العيد", 18, "موسمية"]].map(d => `
            <article class="dish" tabindex="0" data-testid="dish"><div class="plate">${d[0]}</div>
            <b>${d[1]}</b><span>${money(d[2])} · ${d[3]}</span></article>`).join("")}
        </div>
        <div class="center" style="margin-top:16px"><a class="btn btn-g" href="#/service/menu-3d">اطلب قائمتك ثلاثية الأبعاد</a></div>
      </div>
    </section>

<section class="blk">
      <div class="wrap">
        <div class="sec-head"><div><span class="num">03 — الطريقة</span><h2>من التشخيص إلى القياس</h2></div>
          <p>لا نبدأ بالتنفيذ. نبدأ برقمك الحالي، ثم نسعّر ما يمكن قياسه.</p></div>
        <div class="steps">${STEPS.map((s, i) => `<div class="step"><div class="n">${i + 1}</div><h4>${esc(s[0])}</h4><p>${esc(s[1])}</p></div>`).join("")}</div>
      </div>
    </section>

    <section class="blk tint">
      <div class="wrap">
        <div class="sec-head"><div><span class="num">04 — الأسعار</span><h2>من 29$ شهريًا، ودرس أول مجاني</h2></div>
          <p>المهارات تُباع وحدها أو باشتراك. الاشتراك يشمل مراجعة وتعديلات، ويُلغى في أي وقت.</p></div>
        <div class="plans">${PLANS.map(planHTML).join("")}</div>
      </div>
    </section>

    <section class="blk">
      <div class="wrap">
        <div class="sec-head"><div><span class="num">05 — الدفع</span><h2>ادفع بالطريقة التي تناسب بلدك</h2></div>
          <p>لا نُجبر أحدًا على وسيلة واحدة. تُرسل طلبك، ثم نتفق في واتساب على الوسيلة والسعر كتابةً.</p></div>
        <div class="grid3">
          ${PAY_OPTIONS.map(m => `<div class="card" style="padding:16px"><b style="font-size:14.5px">${esc(m.n)}</b>
            <div style="font-size:12.5px;color:var(--muted);margin-top:4px">${esc(m.note)}</div></div>`).join("")}
        </div>
        <div class="center" style="margin-top:20px"><a class="btn btn-g" href="#/connect">كيف يتم الاتفاق على الدفع</a></div>
      </div>
    </section>

    <section class="blk">
      <div class="wrap">
        <div class="band">
          <div><h2>جاهز لمعرفة رقمك الحالي؟</h2><p>خمس دقائق تشخيص، ثم عرض مكتوب بالنطاق والسعر والمدة.</p></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <a class="btn btn-p" href="#/order?service=store-launch" data-testid="band-order">ابدأ طلبًا</a>
            <a class="btn btn-g" href="#/trial" data-testid="band-trial">درس أول مجاني</a>
          </div>
        </div>
      </div>
    </section>

    <section class="blk tint" id="faq">
      <div class="wrap faq">
        <div class="sec-head" style="margin-bottom:18px"><div><span class="num">06 — الأسئلة</span><h2>ما يُسأل قبل الدفع عادة</h2></div></div>
        ${FAQ.map((f, i) => `<div class="q" data-testid="faq-${i}"><button data-faq="${i}" aria-expanded="false">${esc(f[0])}<i>+</i></button><div class="a">${esc(f[1])}</div></div>`).join("")}
      </div>
    </section>`;
  }

  function cardHTML(s) {
    return `<article class="card ${s.hot ? "hot" : ""}" data-service="${s.id}" data-testid="card-${s.id}">
      ${s.hot ? '<span class="badge">الأكثر طلبًا</span>' : ""}
      <div class="cat">${esc((CATEGORIES.find(c => c.id === s.cat) || {}).n || "")}</div>
      <h3>${esc(s.n)}</h3>
      <p class="desc">${esc(s.short)}</p>
      <div class="price"><b>${money(s.price)}</b><span>${s.unit ? "/ " + esc(s.unit) : "بدء من"} · ${s.days} أيام</span></div>
      <ul>${s.includes.slice(0, 3).map(x => `<li>${esc(x)}</li>`).join("")}</ul>
      <div class="metric">${esc(s.metric)}</div>
      <div class="foot">
        <a class="btn btn-p btn-sm" href="#/order?service=${s.id}" data-act="order" data-id="${s.id}" data-testid="order-${s.id}">اطلب الآن</a>
        <a class="btn btn-g btn-sm" href="#/service/${s.id}" data-testid="detail-${s.id}">التفاصيل</a>
      </div>
    </article>`;
  }

  function planHTML(p) {
    if (p.id === "trial") {
      return `<div class="plan" data-plan="${p.id}"><div class="tag">مجانًا</div><h3>${esc(p.n)}</h3>
        <div class="p"><b>0</b><span>${esc(p.per)}</span></div>
        <div style="font-size:12.5px;color:var(--muted)">${esc(p.line)}</div>
        <ul>${p.feats.map(f => `<li>${esc(f)}</li>`).join("")}</ul>
        <div class="foot"><a class="btn btn-g btn-block" href="#/trial" data-testid="plan-${p.id}">ابدأ مجانًا</a></div></div>`;
    }
    return `<div class="plan ${p.best ? "best" : ""}" data-plan="${p.id}">
      <div class="tag">${p.best ? "الأنسب" : "اشتراك"}</div>
      <h3>${esc(p.n)}</h3>
      <div class="p"><b>${money(p.price)}</b><span>/ ${esc(p.per)}</span></div>
      <div style="font-size:12.5px;${p.best ? "color:#94b7b0" : "color:var(--muted)"}">${esc(p.line)}</div>
      <ul>${p.feats.map(f => `<li>${esc(f)}</li>`).join("")}</ul>
      <div class="foot"><button class="btn ${p.best ? "btn-p" : "btn-g"} btn-block" data-act="subscribe" data-plan="${p.id}" data-testid="plan-${p.id}">اشترك</button></div></div>`;
  }

  function viewServices() {
    return `<section class="blk">
      <div class="wrap">
        <div class="sec-head"><div><span class="num">الخدمات</span><h1>${SERVICES.length} خدمات، بنطاق مكتوب</h1></div>
          <p>اختر التصنيف، ثم اطّلع على ما يشمله السعر وما لا يشمله قبل الطلب.</p></div>
        <div class="filters" id="filters">
          ${CATEGORIES.map((c, i) => `<button class="chipbtn ${i === 0 ? "on" : ""}" data-cat="${c.id}" data-testid="filter-${c.id}">${esc(c.n)}</button>`).join("")}
        </div>
        <div class="cards" id="cards">${SERVICES.map(cardHTML).join("")}</div>
      </div>
    </section>`;
  }

  function viewService(id) {
    const s = svc(id);
    if (!s) return viewNotFound();
    return `<section class="blk"><div class="wrap">
      <a class="btn btn-g btn-sm" href="#/services" style="margin-bottom:18px">→ كل الخدمات</a>
      <div class="grid2" style="align-items:start">
        <div class="panelbox">
          <div class="cat" style="font-size:12px;color:var(--muted)">${esc((CATEGORIES.find(c => c.id === s.cat) || {}).n || "")}</div>
          <h1 style="font-size:30px;margin:6px 0 8px">${esc(s.n)}</h1>
          <p style="color:var(--ink2)">${esc(s.short)}</p>
          <div class="price" style="margin:18px 0;display:flex;align-items:baseline;gap:8px">
            <b style="font-size:32px">${money(s.price)}</b><span style="color:var(--muted);font-size:13px">${s.unit ? "/ " + esc(s.unit) : "بدء من"} · ${s.days} أيام</span>
          </div>
          <h4 style="margin-top:18px">ما يشمله</h4>
          <ul style="font-size:14px;color:var(--ink2);padding-inline-start:18px">${s.includes.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
          <h4 style="margin-top:18px">ما لا يشمله</h4>
          <ul style="font-size:14px;color:var(--warm);padding-inline-start:18px">${s.notIncluded.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
          <div class="alert info" style="margin-top:18px">${esc(s.metric)}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">
            <a class="btn btn-p" href="#/order?service=${s.id}" data-testid="detail-order">اطلب هذه الخدمة</a>
            <button class="btn btn-g" data-act="ask" data-id="${s.id}" data-testid="ask-service">اسأل قبل الطلب</button>
          </div>
        </div>
        <div class="summary">
          <h4>الإضافات المتاحة</h4>
          ${ADDONS.map(a => `<div class="li"><span>${esc(a.n)}</span><b>+${money(a.p)}</b></div>`).join("")}
          <div class="tiny">تُختار الإضافات في خطوة الطلب، ويظهر المجموع قبل الدفع.</div>
        </div>
      </div>
    </div></section>`;
  }

  function viewNotFound() {
    return `<section class="blk"><div class="wrap center"><h1 style="font-size:28px">الصفحة غير موجودة</h1>
      <p style="margin-top:10px;color:var(--muted)">الرابط الذي فتحته لا يطابق صفحة.</p>
      <div style="margin-top:18px"><a class="btn btn-p" href="#/">العودة للرئيسية</a></div></div></section>`;
  }

  /* ---------------- order wizard ---------------- */
  let order = { serviceId: "store-launch", addons: [], step: 1, method: "whatsapp", details: {}, note: "" };

  function viewOrder(params) {
    const sid = params.get("service") || order.serviceId;
    if (svc(sid) && sid !== order.serviceId) {
      order = { serviceId: sid, addons: [], step: 1, method: "whatsapp", details: {}, note: "" };
    } else if (svc(sid)) { order.serviceId = sid; }
    const s = svc(order.serviceId);
    const q = quote(order.serviceId, order.addons);
    return `<section class="blk"><div class="wrap">
      <div style="margin-bottom:18px">
        <span style="font-size:12px;font-weight:700;color:var(--accent);letter-spacing:.06em">طلب · ${esc(s.days)} أيام عمل</span>
        <h2 style="font-size:29px;margin-top:6px">${esc(s.n)}</h2>
        <p style="color:var(--muted);font-size:14px;max-width:62ch;margin-top:6px">ثلاث خطوات قصيرة: الإضافات، بياناتك، ثم الإرسال إلى واتساب. يمكنك الرجوع في أي وقت.</p>
      </div>
      <div class="wiz" data-testid="wizard">
        ${["الإضافات", "بياناتك", "الدفع"].map((t, i) => {
          const n = i + 1;
          const cls = order.step === n ? "on" : (order.step > n ? "done" : "");
          return `<div class="s ${cls}" data-testid="wiz-${n}"><b>${order.step > n ? "✓" : n}</b>${t}</div>`;
        }).join("")}
      </div>
      <div class="grid2" style="align-items:start">
        <div class="panelbox" id="wizBody">${wizBody()}</div>
        <div class="summary" data-testid="summary">
          <h4>ملخّص الطلب</h4>
          <div class="li"><span>${esc(s.n)}</span><b>${money(q.base)}</b></div>
          ${q.lines.map(a => `<div class="li"><span>${esc(a.n)}</span><b>+${money(a.p)}</b></div>`).join("")}
          <div class="tot"><span>المجموع</span><b data-testid="total">${money(q.total)}</b></div>
          <div class="tiny">${s.days} أيام عمل · ${order.addons.includes("rush") ? "مدة مستعجلة" : "مدة قياسية"} · السعر بعملة العرض ${cur().code}</div>
        </div>
      </div>
    </div></section>`;
  }

  function wizBody() {
    if (order.step === 1) {
      return `<h3 style="font-size:18px">هل تحتاج إضافات؟</h3>
        <p style="font-size:13.5px;color:var(--muted);margin:6px 0 14px">كلها اختيارية، وتظهر في المجموع فورًا.</p>
        ${ADDONS.map(a => `<label class="opt ${order.addons.includes(a.id) ? "on" : ""}" data-testid="addon-${a.id}">
          <input type="checkbox" data-addon="${a.id}" ${order.addons.includes(a.id) ? "checked" : ""}>
          <span style="flex:1"><b>${esc(a.n)}</b></span><span class="fee" dir="ltr">+${money(a.p)}</span></label>`).join("")}
        <div class="field" style="margin-top:16px"><label for="f-note">تفاصيل تساعدنا (اختياري)</label>
          <textarea class="inp" id="f-note" placeholder="مثال: متجر عطور، 22 منتجًا، الدفع عند الاستلام...">${esc(order.note)}</textarea></div>
        <button class="btn btn-p btn-block" data-act="step2" data-testid="to-step-2">متابعة إلى بياناتك</button>`;
    }
    if (order.step === 2) {
      const d = order.details;
      return `<h3 style="font-size:18px">بيانات التواصل</h3>
        <p style="font-size:13.5px;color:var(--muted);margin:6px 0 14px">نستخدمها للعرض والفاتورة فقط.</p>
        <div class="field ${d._errName ? "bad" : ""}"><label for="f-name">الاسم</label>
          <input class="inp" id="f-name" data-testid="f-name" maxlength="80" value="${esc(d.name || "")}" placeholder="الاسم الكامل">
          <div class="err">اكتب الاسم (حرفان على الأقل).</div></div>
        <div class="field ${d._errEmail ? "bad" : ""}"><label for="f-email">البريد الإلكتروني</label>
          <input class="inp" id="f-email" data-testid="f-email" maxlength="120" type="email" value="${esc(d.email || "")}" placeholder="name@example.com">
          <div class="err">بريد غير صحيح — مثال: name@example.com</div></div>
        <div class="field ${d._errWa ? "bad" : ""}"><label for="f-wa">واتساب (مع رمز البلد)</label>
          <input class="inp" id="f-wa" data-testid="f-wa" maxlength="24" value="${esc(d.wa || "")}" placeholder="+966 5X XXX XXXX" inputmode="tel">
          <div class="err">أدخل رقمًا دوليًا بين 8 و16 رقمًا.</div></div>
        <div class="field"><label for="f-country">البلد</label>
          <select class="inp" id="f-country" data-testid="f-country">
            ${["السعودية", "الإمارات", "الكويت", "قطر", "البحرين", "عُمان", "المغرب", "تونس", "الجزائر", "مصر", "أخرى"].map(c => `<option ${d.country === c ? "selected" : ""}>${c}</option>`).join("")}
          </select></div>
        <div style="display:flex;gap:8px"><button class="btn btn-g" data-act="back1" data-testid="back-1">رجوع</button>
          <button class="btn btn-p" style="flex:1" data-act="step3" data-testid="to-step-3">متابعة إلى الدفع</button></div>`;
    }
    const s = svc(order.serviceId), q = quote(order.serviceId, order.addons);
    const d = order.details || {};
    return `<h3 style="font-size:18px">الخطوة الأخيرة</h3>
      <div class="alert info" data-testid="mode-alert">
        الدفع يُتفق عليه معك في واتساب حسب بلدك ووسيلتك. تُرسل طلبك الآن بكل تفاصيله، ويصلك الرد برقم الحساب المناسب وتأكيد السعر.
      </div>

      <div class="panelbox" data-testid="wa-summary" style="margin-top:12px">
        <h4 style="font-size:15px">ملخّص ما سيُرسل</h4>
        <div class="li"><span>الخدمة</span><b>${esc(s.n)}</b></div>
        ${q.lines.map(x => `<div class="li"><span>إضافة</span><b>${esc(x.n)}</b></div>`).join("")}
        <div class="li"><span>الإجمالي قبل الاتفاق</span><b class="mono">${money(q.total)}</b></div>
        <div class="li"><span>الاسم</span><b>${esc(d.name || "—")}</b></div>
        <div class="li"><span>البلد</span><b>${esc(d.country || "—")}</b></div>
        <div class="li"><span>واتساب</span><b class="mono" dir="ltr">${esc(d.wa || "—")}</b></div>
      </div>

      <div class="field" style="margin-top:14px"><label for="o-note">ما تريد إضافته قبل الاتفاق (اختياري)</label>
        <textarea class="inp" id="o-note" data-testid="o-note" rows="3" placeholder="وسيلة الدفع المفضلة، أو تفاصيل عن مشروعك">${esc(order.note || "")}</textarea></div>

      <div class="alert warn" style="margin-top:6px">لن تُخصم أي مبالغ من الموقع. الدفع يتم بعد اتفاقك الكتابي في واتساب.</div>
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
        <button class="btn btn-g" data-act="back2" data-testid="back-2">رجوع</button>
        <button class="btn btn-p" style="flex:1" data-act="send-wa" data-testid="send-whatsapp">إرسال الطلب إلى واتساب · ${money(q.total)}</button>
      </div>`;
  }

  function readDetails() {
    const d = order.details;
    const name = ($("#f-name") || {}).value || "";
    const email = ($("#f-email") || {}).value || "";
    const wa = ($("#f-wa") || {}).value || "";
    const country = ($("#f-country") || {}).value || "";
    d.name = name.trim(); d.email = email.trim(); d.wa = wa.trim(); d.country = country;
    d._errName = d.name.length < 2;
    d._errEmail = !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(d.email);
    d._errWa = !/^\+?[0-9\s-]{8,16}$/.test(d.wa);
    return !(d._errName || d._errEmail || d._errWa);
  }

  function waMessage(inv) {
    const s = svc(inv.serviceId) || {};
    const d = inv.payer || {};
    const lines = [
      "السلام عليكم، أريد طلب خدمة من غيث ويب.",
      "",
      "الخدمة: " + (s.n || ""),
      ...inv.items.slice(1).map(i => "إضافة: " + i.n),
      "الإجمالي المعروض: " + inv.total + " دولار",
      "الرقم المرجعي: " + inv.id,
      "",
      "الاسم: " + (d.name || ""),
      "البلد: " + (d.country || ""),
      "واتساب: " + (d.wa || "")
    ];
    if (inv.note) { lines.push("", "ملاحظة: " + inv.note); }
    return lines.join("\n");
  }

  let sending = false;
  function sendWhatsApp() {
    if (sending) return;
    sending = true;
    const q = quote(order.serviceId, order.addons);
    const s = svc(order.serviceId);
    const noteEl = $("#o-note");
    if (noteEl) order.note = noteEl.value.trim();
    const inv = {
      id: uid("GW"), ts: nowISO(),
      items: [{ n: s.n, p: q.base }].concat(q.lines.map(a => ({ n: a.n, p: a.p }))),
      total: q.total, method: "whatsapp", payer: order.details, serviceId: s.id,
      note: order.note, status: "عرض سعر"
    };
    DB.invoices.unshift(inv);
    DB.orders.unshift({
      id: uid("ORD"), ts: inv.ts, serviceId: s.id, serviceName: s.n, addons: order.addons.slice(),
      total: q.total, method: "whatsapp", status: "بانتظار الاتفاق على الدفع",
      invoiceId: inv.id, note: order.note
    });
    DB.requests.unshift({ id: uid("REQ"), ts: inv.ts, kind: "order", name: (order.details || {}).name || "", serviceId: s.id, invoiceId: inv.id });
    save();
    const url = "https://wa.me/21694384492?text=" + encodeURIComponent(waMessage(inv));
    try { window.open(url, "_blank", "noopener"); } catch (e) {}
    order = { serviceId: "store-launch", addons: [], step: 1, method: "whatsapp", details: {}, note: "" };
    sending = false;
    location.hash = "#/done/" + inv.id;
  }

  function viewDone(id) {
    const inv = DB.invoices.find(i => i.id === id);
    if (!inv) return viewNotFound();
    const s = svc(inv.serviceId) || {};
    const url = "https://wa.me/21694384492?text=" + encodeURIComponent(waMessage(inv));
    return `<section class="blk"><div class="wrap" style="max-width:820px">
      <div class="panelbox center" data-testid="success">
        <div style="width:58px;height:58px;border-radius:50%;background:#e8f5ee;color:var(--ok);display:grid;place-items:center;font-size:28px;margin:0 auto 12px">✓</div>
        <h1 style="font-size:26px">سُجّل طلبك — نكمل على واتساب</h1>
        <p style="color:var(--muted);margin-top:8px">الرقم المرجعي <b class="mono" data-testid="invoice-no">${esc(inv.id)}</b> · ${esc(s.n || "")} · ${fmtDate(inv.ts)}</p>
        <div class="alert info" style="margin-top:18px;text-align:start">
          إن لم تُفتح المحادثة تلقائيًا، اضغط الزر أدناه. نتفق هناك على وسيلة الدفع المناسبة لبلدك، ويُثبَّت السعر كتابةً قبل أي تحويل.
        </div>
        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px">
          <a class="btn btn-p" href="${url}" target="_blank" rel="noopener" data-testid="open-whatsapp">افتح واتساب وأكمل الطلب</a>
          <a class="btn btn-g" href="#/invoice/${inv.id}" data-testid="open-invoice">عرض الملخّص</a>
          <a class="btn btn-g" href="#/services">خدمة أخرى</a>
        </div>
      </div>
      <div class="panelbox" style="margin-top:16px">
        <h4 style="font-size:15px">ما يحدث بعد الإرسال</h4>
        <ul style="font-size:14px;color:var(--ink2);padding-inline-start:18px;margin-top:8px">
          <li>نراجع طلبك ونردّ برقم الحساب المناسب لبلدك.</li>
          <li>يُثبَّت السعر والموعد كتابةً في المحادثة.</li>
          <li>يبدأ التنفيذ بعد الدفع، والتسليم على مراحل بقياس قبل/بعد.</li>
        </ul>
        <div class="tiny">طلبك محفوظ في «محفظتي» بالرقم المرجعي أعلاه.</div>
      </div>
    </div></section>`;
  }

  function viewInvoice(id) {
    const inv = DB.invoices.find(i => i.id === id);
    if (!inv) return viewNotFound();
    return `<section class="blk"><div class="wrap" style="max-width:760px">
      <div style="display:flex;gap:8px;margin-bottom:14px" class="noprint">
        <button class="btn btn-g btn-sm" onclick="window.print()" data-testid="print">طباعة / PDF</button>
        <a class="btn btn-g btn-sm" href="#/wallet">المحفظة</a>
      </div>
      <div class="panelbox" id="invoiceBox" data-testid="invoice">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
          <div><div class="brand" style="font-size:20px"><span class="mark">غ</span><span>${esc(BRAND.name)}<span class="lat">${esc(BRAND.latin)}</span></span></div>
            <div style="font-size:12px;color:var(--muted);margin-top:8px">${esc(BRAND.site)} · ${esc(BRAND.email)}</div></div>
          <div style="text-align:end"><div style="font-size:12px;color:var(--muted)">عرض سعر · ملخّص طلب</div>
            <div class="mono" style="font-size:18px;font-weight:700">${esc(inv.id)}</div>
            <div style="font-size:12px;color:var(--muted)">${fmtDate(inv.ts)}</div>
            <div class="tag ${inv.status === "بانتظار التأكيد" ? "wait" : "ok"}" style="margin-top:4px" data-testid="invoice-status">${esc(inv.status || "مدفوعة")}</div></div>
        </div>
        <div class="divider" style="margin:18px 0"></div>
        <div class="grid2" style="font-size:13px">
          <div><div style="color:var(--muted)">إلى</div><b>${esc(inv.payer.name || "—")}</b>
            <div style="color:var(--muted)">${esc(inv.payer.email || "")}</div><div style="color:var(--muted)">${esc(inv.payer.country || "")}</div></div>
          <div><div style="color:var(--muted)">الدفع</div><b>يُتفق عليه في واتساب</b>
            <div style="color:var(--muted)"><span dir="auto">يُتفق عليه في واتساب</span> · حسب البلد</div></div>
        </div>
        <table class="tb" style="margin-top:16px"><thead><tr><th>البند</th><th style="text-align:end">المبلغ</th></tr></thead>
          <tbody>${inv.items.map(i => `<tr><td>${esc(i.n)}</td><td style="text-align:end" class="mono">${money(i.p)}</td></tr>`).join("")}</tbody></table>
        <div class="summary" style="position:static;border:none;padding:14px 0 0;background:none">
          <div class="tot"><span>الإجمالي</span><b class="mono">${money(inv.total)}</b></div>
        </div>
        <div class="alert info" style="margin-top:14px" data-testid="invoice-transfer">
          <b>الدفع:</b> يُتفق عليه في واتساب حسب البلد والوسيلة. أرسل الرقم المرجعي <b class="mono" dir="ltr">${esc(inv.id)}</b> في المحادثة لتثبيت السعر والموعد.
        </div>
        <div class="tiny" style="margin-top:10px">السعر معروض بعملة ${cur().code}؛ التحويل تقريبي ويُثبَّت عند الدفع الفعلي. لا توجد فوائد ولا غرامات تأخير.</div>
      </div>
    </div></section>
    <style>@media print{.hdr,footer.ft,.noprint,#toast{display:none!important}body{background:#fff}}</style>`;
  }

  /* ---------------- trial ---------------- */
  function viewTrial() {
    return `<section class="blk"><div class="wrap" style="max-width:720px">
      <div class="panelbox">
        <span class="kick">مجانًا · بلا بطاقة</span>
        <h1 style="font-size:28px;margin:12px 0 6px">الدرس الأول</h1>
        <p style="color:var(--ink2);font-size:14.5px">مهارة واحدة كاملة تُسلَّم خلال يومين، لترى الجودة قبل الاشتراك.</p>
        <div class="field" style="margin-top:18px"><label for="t-name">الاسم</label><input class="inp" id="t-name" data-testid="t-name" placeholder="الاسم"></div>
        <div class="field"><label for="t-email">البريد</label><input class="inp" id="t-email" data-testid="t-email" type="email" placeholder="name@example.com"></div>
        <div class="field"><label for="t-skill">المهارة المطلوبة</label>
          <select class="inp" id="t-skill" data-testid="t-skill">${SERVICES.map(s => `<option value="${s.id}">${esc(s.n)}</option>`).join("")}</select></div>
        <div class="field"><label for="t-lang">اللهجة</label>
          <select class="inp" id="t-lang" data-testid="t-lang">${["خليجي مبسّط", "مغربي", "تونسي", "فصحى مبسّطة"].map(x => `<option>${x}</option>`).join("")}</select></div>
        <div class="err" id="t-err" style="display:none">اكتب الاسم وبريدًا صحيحًا.</div>
        <button class="btn btn-p btn-block" data-act="trial" data-testid="trial-submit" style="margin-top:6px">اطلب الدرس المجاني</button>
        <div class="tiny" style="margin-top:10px">لا نطلب بطاقة، ولا اشتراكًا تلقائيًا بعد الدرس.</div>
      </div>
    </div></section>`;
  }

  /* ---------------- pricing ---------------- */
  function viewPricing() {
    return `<section class="blk"><div class="wrap">
      <div class="sec-head"><div><span class="num">الباقات</span><h1>اشتراك واحد، ومهارات بلا حدّ</h1></div>
        <p>الاشتراك شهري ويُلغى في أي وقت. الدفع بسبع وسائل، ويُقيَّد في المحفظة بفاتورة.</p></div>
      <div class="plans">${PLANS.map(planHTML).join("")}</div>
      <div class="alert info" style="margin-top:22px">الاشتراك لا يتجدد تلقائيًا: يُنشَّط بعد تأكيد التحويل، ويُلغى من لوحة المحفظة في أي وقت.</div>
      <div class="sec-head" style="margin-top:40px"><div><span class="num">الخدمات المفردة</span><h2>أو ادفع لكل مشروع</h2></div></div>
      <div class="cards">${SERVICES.slice(0, 6).map(cardHTML).join("")}</div>
    </div></section>`;
  }

  /* ---------------- wallet ---------------- */
  function viewWallet() {
    const txs = DB.txs;
    const activeSubs = DB.subs.filter(s => s.status === "active");
    return `<section class="blk"><div class="wrap">
      <div class="sec-head"><div><span class="num">المحفظة</span><h1>محفظتك ومحفظة الموقع</h1></div>
        <p>كل دفعة تدخل محفظة الموقع أولًا، ثم تُحوَّل إلى Payoneer أو حسابك البنكي بطلب سحب.</p></div>
      <div class="wallet">
        <div>
          <div class="balance">
            <div class="lbl">إيرادات الموقع (قابلة للسحب)</div>
            <div class="amt mono" data-testid="site-balance">${money(DB.siteWallet)}</div>
            <div class="sub">رصيد العميل للاستخدام: <b data-testid="client-balance">${money(DB.clientCredit)}</b></div>
            <div class="acts">
              <button class="btn btn-p btn-sm" data-act="payout" data-testid="payout">طلب سحب</button>
              <button class="btn btn-g btn-sm" data-act="topup" data-testid="topup">شحن رصيد</button>
              <button class="btn btn-g btn-sm" data-act="reset" data-testid="reset">تصفير التجربة</button>
            </div>
          </div>
          <div class="panelbox" style="margin-top:16px">
            <h4 style="font-size:15px;margin-bottom:10px">الحركات</h4>
            <div class="txlist" data-testid="txlist">
              ${txs.length ? txs.map(t => `<div class="tx"><div><div>${esc(t.label)}</div><div class="t">${fmtDate(t.ts)} · ${esc(t.method === "whatsapp" ? "واتساب" : (t.method || "—"))}</div></div>
                <div class="amt ${t.kind === "in" ? "in" : "out"}">${t.kind === "in" ? "+" : "−"}${money(t.amount)}</div></div>`).join("") : `<div class="empty" data-testid="tx-empty">لا حركات بعد. ابدأ بطلب أو شحن رصيد.</div>`}
            </div>
          </div>
        </div>
        <div>
          <div class="panelbox">
            <div class="tabs" id="wTabs">
              <button class="on" data-wtab="subs">اشتراكاتي</button>
              <button data-wtab="orders">طلباتي</button>
              <button data-wtab="invoices">فواتيري</button>
            </div>
            <div data-panel="subs">
              ${DB.subs.filter(s => s.status === "بانتظار الدفع").length ? DB.subs.filter(s => s.status === "بانتظار الدفع").map(s => `<div class="tx"><div><div><b>${esc(s.name)}</b></div>
                <div class="t">${esc(s.per)} · يُنشَّط بعد تأكيد التحويل</div></div>
                <div style="text-align:end"><span class="tag wait">بانتظار الدفع</span>
                  <div class="t" style="margin-top:4px"><a href="#/wallet">أكّد من الفواتير</a></div></div></div>`).join("") : ""}
              ${activeSubs.length ? activeSubs.map(s => `<div class="tx"><div><div><b>${esc(s.name)}</b></div><div class="t">${esc(s.per)} · يُلغى في أي وقت</div></div>
                <div><span class="tag ok">نشط</span> <button class="btn btn-g btn-sm" data-act="cancel-sub" data-id="${s.id}" style="margin-inline-start:6px">إلغاء</button></div></div>`).join("")
                : (DB.subs.filter(s => s.status === "بانتظار الدفع").length ? "" : `<div class="empty" data-testid="subs-empty">لا اشتراك نشط. <a href="#/pricing">اختر باقة</a></div>`)}
              ${DB.subs.filter(s => s.status === "canceled").length ? `<div class="tiny" style="margin-top:10px">ملغاة: ${DB.subs.filter(s => s.status === "canceled").length}</div>` : ""}
            </div>
            <div data-panel="orders" class="hide">
              ${DB.orders.length ? DB.orders.map(o => `<div class="tx"><div><div>${esc(o.serviceName)}</div><div class="t">${esc(o.id)} · ${fmtDate(o.ts)}</div></div>
                <div style="text-align:end"><span class="tag wait">${esc(o.status)}</span><div class="t mono">${money(o.total)}</div></div></div>`).join("")
                : `<div class="empty" data-testid="orders-empty">لا طلبات بعد.</div>`}
            </div>
            <div data-panel="invoices" class="hide">
              ${DB.invoices.length ? DB.invoices.map(i => `<div class="tx"><div><div class="mono">${esc(i.id)}</div>
                <div class="t">${fmtDate(i.ts)} · ${esc(i.status || "مدفوعة")}</div></div>
                <div style="text-align:end"><span class="mono">${money(i.total)}</span>
                  <div style="display:flex;gap:6px;justify-content:flex-end;margin-top:4px">
                    <a class="btn btn-g btn-sm" href="#/invoice/${i.id}">عرض</a>
                    ${i.status === "بانتظار التأكيد" ? `<button class="btn btn-p btn-sm" data-act="confirm-tx" data-id="${i.id}" data-testid="confirm-tx-${i.id}">تأكيد الوصول</button>` : ""}
                  </div></div></div>`).join("")
                : `<div class="empty" data-testid="invoices-empty">لا فواتير بعد.</div>`}
            </div>
          </div>
          <div class="panelbox" style="margin-top:16px">
            <h4 style="font-size:15px">سحب إلى بايونير</h4>
            <p style="font-size:13px;color:var(--muted);margin:6px 0 10px">الحد الأدنى 50$ من إيرادات مؤكَّدة. الطلب يُسجَّل ويُنفَّذ يدويًا بعد المراجعة.</p>
            <div class="field"><label for="po-mail">بريد بايونير</label><input class="inp" id="po-mail" data-testid="po-email" placeholder="name@example.com"></div>
            <button class="btn btn-gold btn-block" data-act="payout-payoneer" data-testid="payout-payoneer">اطلب تحويلًا</button>
          </div>
        </div>
      </div>
    </div></section>`;
  }

  /* ---------------- connect ---------------- */
  function viewConnect() {
    const p = DB.providers.payoneer;
    return `<section class="blk"><div class="wrap" style="max-width:900px">
      <div class="sec-head"><div><span class="num">الدفع</span><h1>الدفع يُتفق عليه مع كل عميل</h1></div>
        <p>لا وسيلة واحدة تصلح للجميع: الخليج يختلف عن المغرب وتونس، والبطاقة تختلف عن الحوالة. لذلك يُحسم الأمر في محادثة واحدة.</p></div>

      <div class="panelbox">
        <h4 style="font-size:15px">كيف تسير الخطوات</h4>
        <ol style="font-size:14px;color:var(--ink2);padding-inline-start:18px;line-height:2;margin-top:8px">
          <li>العميل يختار الخدمة وإضافاتها، فيرى الإجمالي قبل أي التزام.</li>
          <li>يضغط «إرسال الطلب إلى واتساب»، فتُفتح محادثة فيها كل التفاصيل والرقم المرجعي.</li>
          <li>تتفقان على الوسيلة المناسبة لبلده: بايونير أو حوالة بنكية أو محفظة محلية أو بطاقة عبر بوابة.</li>
          <li>يُثبَّت السعر والموعد كتابةً، ثم يبدأ التنفيذ بعد الدفع.</li>
        </ol>
        <div class="alert info" style="margin-top:12px">لا يوجد دفع تلقائي في الموقع، ولا تُخصم مبالغ بغير اتفاقك الكتابي.</div>
      </div>

      <div class="grid2" style="margin-top:16px">
        <div class="panelbox">
          <h4 style="font-size:15px">بيانات الاستقبال (تُرسل عند الاتفاق)</h4>
          <p class="tiny" style="margin-bottom:10px">اختياري: احفظها لتجدها بسرعة حين يطلبها عميل. لا كلمة سر ولا رمز سري.</p>
          <div class="field"><label for="k-holder">اسم صاحب الحساب</label>
            <input class="inp" id="k-holder" data-testid="k-holder" placeholder="الاسم كما هو في الحساب" value="${esc(p.holder)}"></div>
          <div class="field"><label for="k-currency">عملة الاستقبال</label>
            <select class="inp" id="k-currency" data-testid="k-currency">
              ${["USD", "EUR", "GBP"].map(c => `<option ${p.currency === c ? "selected" : ""}>${c}</option>`).join("")}
            </select></div>
          <div class="field"><label for="k-bank">البنك</label>
            <input class="inp" id="k-bank" data-testid="k-bank" placeholder="اسم البنك" value="${esc(p.bank)}"></div>
          <div class="field"><label for="k-iban">رقم الحساب أو الآيبان</label>
            <input class="inp" id="k-iban" data-testid="k-iban" dir="ltr" placeholder="IBAN / Account number" value="${esc(p.iban)}"></div>
          <div class="field"><label for="k-swift">رمز سويفت</label>
            <input class="inp" id="k-swift" data-testid="k-swift" dir="ltr" placeholder="SWIFT / BIC" value="${esc(p.swift)}"></div>
          <button class="btn btn-p btn-block" data-act="save-keys" data-testid="save-keys">حفظ البيانات</button>
          <div class="tiny" id="keysMsg" data-testid="keys-msg"></div>
        </div>
        <div class="panelbox">
          <h4 style="font-size:15px">لماذا هذا أنسب لجمهورك</h4>
          <ul style="font-size:13.5px;color:var(--ink2);padding-inline-start:18px;line-height:1.9">
            <li>لا يُستبعد عميل لأن وسيلته غير مدعومة.</li>
            <li>السعر والتوقيت يُتفق عليهما في الحوار لا في قالب جامد.</li>
            <li>البطاقات تحتاج بوابة، وتُضاف حين يكون لها جدوى.</li>
            <li>التحويل المباشر يبقى خيارًا لا شرطًا.</li>
          </ul>
          <div class="alert warn" style="margin-top:12px">قيد يجب معرفته: الطلب في واتساب يعني أن البيع يحتاج ردّك. من يريد الدفع فورًا في الليل قد يذهب لغيره.</div>
        </div>
      </div>
    </div></section>`;
  }

  /* ---------------- router ---------------- */
  function parseHash() {
    const raw = location.hash.replace(/^#\/?/, "");
    const [pathPart, queryPart] = raw.split("?");
    const parts = pathPart.split("/").filter(Boolean);
    return { route: parts[0] || "home", param: parts[1] || "", params: new URLSearchParams(queryPart || "") };
  }

  function render() {
    const rawHash = location.hash || "#/";
    const isAnchor = rawHash.length > 1 && rawHash.indexOf("#/") !== 0;
    const { route, param, params } = parseHash();
    let html = "", active = "";
    switch (isAnchor ? "home" : route) {
      case "home": html = viewHome(); active = "home"; break;
      case "services": html = viewServices(); active = "services"; break;
      case "service": html = viewService(param); active = "services"; break;
      case "pricing": html = viewPricing(); active = "pricing"; break;
      case "order": html = viewOrder(params); active = "services"; break;
      case "done": html = viewDone(param); break;
      case "invoice": html = viewInvoice(param); break;
      case "trial": html = viewTrial(); break;
      case "wallet": html = viewWallet(); active = "wallet"; break;
      case "connect": html = viewConnect(); active = "connect"; break;
      case "store": location.replace("#/service/store-launch"); return;
      default: html = viewNotFound();
    }
    $("#navLinks").innerHTML = renderNav(active);
    $("#app").innerHTML = html;
    $("#navLinks").classList.remove("open");
    if (isAnchor) {
      const el = document.getElementById(rawHash.slice(1));
      if (el) { el.scrollIntoView({ block: "start" }); return; }
    }
    if (!$("#curSel")) return;
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
    bind();
  }

  /* ---------------- bindings ---------------- */
  function bind() {
    const curSel = $("#curSel");
    if (curSel) curSel.onchange = e => { DB.currency = e.target.value; save(); render(); };

    $$("#filters .chipbtn").forEach(b => {
      b.onclick = () => {
        $$("#filters .chipbtn").forEach(x => x.classList.remove("on"));
        b.classList.add("on");
        const cat = b.dataset.cat;
        const list = cat === "all" ? SERVICES : SERVICES.filter(s => s.cat === cat);
        $("#cards").innerHTML = list.length ? list.map(cardHTML).join("") : `<div class="empty">لا خدمة في هذا التصنيف بعد.</div>`;
      };
    });

    $$("[data-faq]").forEach(b => {
      b.onclick = () => {
        const q = b.closest(".q");
        const open = q.classList.toggle("open");
        b.setAttribute("aria-expanded", open ? "true" : "false");
      };
    });

    $$("[data-addon]").forEach(inp => {
      inp.onchange = () => {
        const id = inp.dataset.addon;
        order.addons = order.addons.includes(id) ? order.addons.filter(x => x !== id) : order.addons.concat(id);
        const q = quote(order.serviceId, order.addons);
        const tot = $("[data-testid=total]");
        if (tot) tot.textContent = money(q.total);
        const sum = $("[data-testid=summary]");
        if (sum) {
          const s = svc(order.serviceId);
          sum.innerHTML = `<h4>ملخّص الطلب</h4>
            <div class="li"><span>${esc(s.n)}</span><b>${money(q.base)}</b></div>
            ${q.lines.map(a => `<div class="li"><span>${esc(a.n)}</span><b>+${money(a.p)}</b></div>`).join("")}
            <div class="tot"><span>المجموع</span><b data-testid="total">${money(q.total)}</b></div>
            <div class="tiny">${s.days} أيام عمل · ${order.addons.includes("rush") ? "مدة مستعجلة" : "مدة قياسية"} · السعر بعملة العرض ${cur().code}</div>`;
        }
        inp.closest(".opt").classList.toggle("on", inp.checked);
      };
    });

    $$("input[name=method]").forEach(r => {
      r.onchange = () => {
        order.method = r.value;
        $$("input[name=method]").forEach(x => x.closest(".opt").classList.toggle("on", x.checked));
      };
    });

    $$("input[name=mode]").forEach(r => {
      r.onchange = () => {
        DB.mode = r.value; save();
        $$("input[name=mode]").forEach(x => x.closest(".opt").classList.toggle("on", x.checked));
        toast(r.value === "sandbox" ? "وضع التجربة مُفعَّل" : "وضع الدفع الحقيقي — يحتاج خادمًا ومفاتيح");
      };
    });

    $$("#wTabs button").forEach(b => {
      b.onclick = () => {
        $$("#wTabs button").forEach(x => x.classList.remove("on"));
        b.classList.add("on");
        $$("[data-panel]").forEach(p => p.classList.toggle("hide", p.dataset.panel !== b.dataset.wtab));
      };
    });

    const note = $("#f-note");
    if (note) note.oninput = () => { order.note = note.value; };
  }

  /* ---------------- actions ---------------- */
  document.addEventListener("click", e => {
    const nav = e.target.closest("[data-nav]");
    if (nav) { $("#navLinks").classList.remove("open"); return; }

    /* البطاقة كلها قابلة للنقر: تفتح صفحة الخدمة ما لم يُضغط زر داخلها */
    const cardEl = e.target.closest("[data-service]");
    if (cardEl && !e.target.closest("a,button")) {
      location.hash = "#/service/" + cardEl.dataset.service;
      return;
    }

    const t = e.target.closest("[data-act]");
    if (!t) return;
    const act = t.dataset.act;

    if (act === "order") {
      order = { serviceId: t.dataset.id, addons: [], step: 1, method: "payoneer", details: {}, note: "" };
      return; // href handles navigation
    }
    if (act === "ask") {
      const s = svc(t.dataset.id);
      location.hash = "#/order?service=" + s.id;
      toast("اكتب سؤالك في خانة التفاصيل");
      return;
    }
    if (act === "step2") {
      const n = $("#f-note"); if (n) order.note = n.value;
      order.step = 2; render(); return;
    }
    if (act === "back1") { order.step = 1; render(); return; }
    if (act === "step3") {
      if (!readDetails()) { render(); return; }
      order.step = 3; render(); return;
    }
    if (act === "back2") { order.step = 2; render(); return; }
    if (act === "send-wa") {
      if (t.disabled) return;
      t.disabled = true;
      t.textContent = "جارٍ التحويل إلى واتساب…";
      sendWhatsApp();
      return;
    }

    if (act === "subscribe") {
      const p = plan(t.dataset.plan);
      const subId = uid("SUB");
      DB.subs.unshift({ id: subId, planId: p.id, name: p.n, price: p.price, per: p.per, ts: nowISO(), status: p.price > 0 ? "بانتظار الدفع" : "active" });
      if (p.price > 0) {
        const inv = { id: uid("GW"), ts: nowISO(), items: [{ n: "اشتراك · " + p.n, p: p.price }], total: p.price, method: "payoneer", payer: { name: "—", email: "", country: "" }, planId: p.id, status: "بانتظار التأكيد" };
        DB.invoices.unshift(inv);
        const sub = DB.subs.find(s => s.id === subId);
        if (sub) sub.invoiceId = inv.id;
        save();
        location.hash = "#/done/" + inv.id;
      } else {
        save(); toast("تم تنشيط الاشتراك المجاني"); location.hash = "#/wallet";
      }
      return;
    }

    if (act === "trial") {
      const name = ($("#t-name") || {}).value || "";
      const email = ($("#t-email") || {}).value || "";
      const okEmail = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email.trim());
      const errEl = $("#t-err");
      if (name.trim().length < 2 || !okEmail) {
        if (errEl) errEl.style.display = "block";
        return;
      }
      DB.subs.unshift({ id: uid("SUB"), planId: "trial", name: "الدرس الأول", price: 0, per: "مجانًا", ts: nowISO(), status: "active" });
      DB.requests.unshift({ id: uid("REQ"), ts: nowISO(), kind: "trial", name: name.trim(), email: email.trim(), skill: ($("#t-skill") || {}).value || "", lang: ($("#t-lang") || {}).value || "" });
      save(); toast("وصل الطلب — سنراسلك على البريد"); location.hash = "#/wallet";
      return;
    }

    if (act === "cancel-sub") {
      const s = DB.subs.find(x => x.id === t.dataset.id);
      if (s) { s.status = "canceled"; save(); toast("أُلغي الاشتراك"); render(); }
      return;
    }

    if (act === "payout") {
      if (DB.siteWallet < 50) { toast("الحد الأدنى للسحب 50$ — الرصيد الحالي " + money(DB.siteWallet)); return; }
      DB.txs.unshift({ id: uid("TX"), ts: nowISO(), kind: "out", label: "طلب سحب إلى بايونير (قيد المراجعة)", amount: DB.siteWallet, method: "payoneer" });
      DB.siteWallet = 0; save(); toast("سُجّل طلب السحب"); render();
      return;
    }

    if (act === "payout-payoneer") {
      const mail = ($("#po-mail") || {}).value || "";
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(mail.trim())) { toast("أدخل بريد بايونير صحيحًا"); return; }
      if (DB.siteWallet < 50) { toast("الحد الأدنى 50$ — الرصيد " + money(DB.siteWallet)); return; }
      DB.requests.unshift({ id: uid("PAY"), ts: nowISO(), kind: "payout", email: mail.trim(), amount: DB.siteWallet });
      DB.txs.unshift({ id: uid("TX"), ts: nowISO(), kind: "out", label: "سحب إلى " + mail.trim(), amount: DB.siteWallet, method: "payoneer" });
      DB.siteWallet = 0; save(); toast("طلب التحويل مسجَّل"); render();
      return;
    }

    if (act === "topup") {
      DB.clientCredit += 100;
      DB.txs.unshift({ id: uid("TX"), ts: nowISO(), kind: "in", label: "شحن رصيد تجريبي", amount: 100, method: "payoneer" });
      save(); toast("أُضيف 100$ إلى رصيدك"); render();
      return;
    }

    if (act === "reset") {
      DB = freshDB(); save(); toast("أُعيدت التجربة إلى الصفر"); render();
      return;
    }

    if (act === "confirm-tx") {
      const inv = DB.invoices.find(i => i.id === t.dataset.id);
      if (!inv || inv.status !== "بانتظار التأكيد") return;
      inv.status = "مدفوعة";
      inv.paidTs = nowISO();
      DB.siteWallet += inv.total;
      const o = DB.orders.find(x => x.invoiceId === inv.id);
      if (o) o.status = "قيد التنفيذ";
      const sub = DB.subs.find(s => s.invoiceId === inv.id);
      if (sub) sub.status = "active";
      DB.txs.unshift({ id: uid("TX"), ts: nowISO(), kind: "in", label: "تحويل مؤكَّد · " + (o ? o.serviceName : (sub ? sub.name : "طلب")), amount: inv.total, method: inv.method, invoiceId: inv.id, to: "site" });
      save();
      toast("تم تأكيد الوصول وتقييد المبلغ في المحفظة");
      render();
      return;
    }

    if (act === "save-keys") {
      const v = id => (($(id) || {}).value || "").trim();
      DB.providers.payoneer = { holder: v("#k-holder"), currency: v("#k-currency") || "USD", bank: v("#k-bank"), iban: v("#k-iban"), swift: v("#k-swift") };
      DB.providers.gateway = v("#k-gateway");
      save();
      const okPo = DB.providers.payoneer.holder && DB.providers.payoneer.iban;
      toast(okPo ? "حُفظت بيانات الاستقبال" : "ناقص: الاسم ورقم الحساب");
      render();
      const msg2 = $("#keysMsg");
      if (msg2) msg2.textContent = okPo ? "حُفظت بيانات الاستقبال، وستظهر في خطوة الدفع وفي الفواتير." : "أكمل الاسم ورقم الحساب ليظهرا للعميل.";
      return;
    }
  });

  /* burger + boot */
  document.addEventListener("DOMContentLoaded", () => {
    load();
    const burger = $("#burger");
    if (burger) burger.onclick = () => $("#navLinks").classList.toggle("open");
    $("#curSel") && ($("#curSel").innerHTML = CURRENCIES.map(c => `<option value="${c.code}" ${c.code === DB.currency ? "selected" : ""}>${c.code}</option>`).join(""));
    render();
  });
  window.addEventListener("hashchange", render);
})();
