/*! ไอคอนแชทสำหรับฝังในเว็บอื่น
 * ใช้งาน: <script src="https://เซิร์ฟเวอร์ของคุณ/widget.js" defer></script>
 * ตัวเลือก: data-title="ชื่อหัวแชท" data-color="#2952cc" data-greeting="ข้อความทักทาย" */
(() => {
  const script = document.currentScript;
  const API = new URL("/api/chat", script.src).href;
  const title = script.dataset.title || "สอบถามสินค้า";
  const color = script.dataset.color || "#2952cc";
  const greeting = script.dataset.greeting || "สวัสดีครับ/ค่ะ สนใจสินค้าตัวไหน ถามได้เลย";

  // เก็บประวัติแชทไว้ตามแท็บ เพื่อให้เปลี่ยนหน้าแล้วแชทไม่หาย
  const KEY = "gemini-chat-widget";
  let state = { id: null, msgs: [] };
  try { state = JSON.parse(sessionStorage.getItem(KEY)) || state; } catch {}
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch {} };

  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" }); // แยก CSS ไม่ให้ชนกับเว็บเจ้าของ
  root.innerHTML = `
  <style>
    :host { all: initial; }
    * { box-sizing: border-box; font-family: system-ui, "Noto Sans Thai", sans-serif; }
    .fab { position: fixed; right: 20px; bottom: 20px; width: 56px; height: 56px; border: 0; border-radius: 50%;
      background: ${color}; color: #fff; cursor: pointer; box-shadow: 0 4px 16px #0004; z-index: 2147483646; }
    .fab svg { width: 28px; height: 28px; fill: currentColor; }
    .panel { position: fixed; right: 20px; bottom: 88px; width: 360px; height: 520px; max-height: calc(100dvh - 108px);
      display: none; flex-direction: column; background: #fff; color: #17233a; border-radius: 14px;
      box-shadow: 0 8px 32px #0004; overflow: hidden; z-index: 2147483647; }
    .panel.open { display: flex; }
    header { padding: 12px 16px; background: ${color}; color: #fff; font-weight: 600; display: flex; justify-content: space-between; align-items: center; }
    header button { background: none; border: 0; color: #fff; font-size: 22px; line-height: 1; cursor: pointer; }
    .log { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 8px; background: #f3f5f9; }
    .m { max-width: 85%; padding: 8px 12px; border-radius: 12px; background: #fff; font-size: 15px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; align-self: flex-start; }
    .me { background: ${color}; color: #fff; align-self: flex-end; }
    form { display: flex; gap: 8px; padding: 10px; border-top: 1px solid #0002; background: #fff; }
    input { flex: 1; min-width: 0; padding: 9px 12px; font-size: 16px; border: 1px solid #0003; border-radius: 10px; color: #17233a; background: #fff; }
    .send { padding: 0 14px; border: 0; border-radius: 10px; background: ${color}; color: #fff; font-size: 15px; cursor: pointer; }
    .send:disabled { opacity: .5; }
    @media (max-width: 480px) { .panel { right: 0; bottom: 0; width: 100%; height: 100dvh; max-height: none; border-radius: 0; } }
  </style>
  <button class="fab" aria-label="เปิดแชท"><svg viewBox="0 0 24 24"><path d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 1-2z"/></svg></button>
  <section class="panel" role="dialog" aria-label="${title}">
    <header><span></span><button class="close" aria-label="ปิดแชท">×</button></header>
    <div class="log" aria-live="polite"></div>
    <form><input placeholder="พิมพ์ข้อความ…" maxlength="4000" autocomplete="off" required><button class="send">ส่ง</button></form>
  </section>`;
  const $ = (s) => root.querySelector(s);
  $("header span").textContent = title; // textContent กัน XSS จาก data-title
  const [fab, panel, log, form, input, sendBtn] = [".fab", ".panel", ".log", "form", "input", ".send"].map($);

  function add(text, cls = "") {
    const el = document.createElement("div");
    el.className = "m " + cls;
    el.textContent = text;
    log.append(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }

  if (!state.msgs.length) state.msgs.push({ role: "bot", text: greeting });
  state.msgs.forEach((m) => add(m.text, m.role === "me" ? "me" : ""));

  const toggle = (open) => { panel.classList.toggle("open", open); if (open) { log.scrollTop = log.scrollHeight; input.focus(); } };
  fab.onclick = () => toggle(!panel.classList.contains("open"));
  $(".close").onclick = () => toggle(false);

  form.onsubmit = async (e) => {
    e.preventDefault();
    const message = input.value.trim();
    if (!message || sendBtn.disabled) return;
    add(message, "me");
    state.msgs.push({ role: "me", text: message });
    input.value = "";
    sendBtn.disabled = true;
    const bubble = add("กำลังพิมพ์…");
    let reply = "";
    try {
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, previousId: state.id }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        const lines = (buffer + value).split("\n");
        buffer = lines.pop();
        for (const line of lines) {
          if (!line) continue;
          const d = JSON.parse(line);
          if (d.error) throw new Error(d.error);
          if (d.id) state.id = d.id;
          if (d.text) bubble.textContent = reply += d.text;
          log.scrollTop = log.scrollHeight;
        }
      }
    } catch (err) {
      reply = "ขออภัย " + (err.message || "ระบบขัดข้อง");
      bubble.textContent = reply;
    }
    state.msgs.push({ role: "bot", text: reply });
    save();
    sendBtn.disabled = false;
    input.focus();
  };

  document.body.append(host);
})();
