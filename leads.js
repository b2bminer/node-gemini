import { appendFile } from "node:fs/promises";

const { LEAD_WEBHOOK_URL, LEAD_WEBHOOK_TOKEN } = process.env;
export const leadsEnabled = Boolean(LEAD_WEBHOOK_URL && LEAD_WEBHOOK_TOKEN);

// ---------- ซ่อนบรรทัด [[LEAD|ชื่อ|เบอร์|สิ่งที่สนใจ]] ไม่ให้ลูกค้าเห็น ----------
export function createLeadFilter() {
  let held = "";      // ข้อความท้ายที่ยังไม่แน่ใจว่าเป็นต้นของ marker หรือไม่
  let marker = null;  // ข้อความตั้งแต่เจอ "[[" เป็นต้นไป

  return {
    push(chunk) {
      if (marker !== null) { marker += chunk; return ""; }
      held += chunk;
      const i = held.indexOf("[[");
      if (i !== -1) {
        marker = held.slice(i);
        const out = held.slice(0, i).trimEnd();
        held = "";
        return out;
      }
      const tail = held.match(/\s*\[?$/)[0]; // เก็บช่องว่าง/"[" ท้ายไว้ก่อน
      const out = held.slice(0, held.length - tail.length);
      held = tail;
      return out;
    },
    end() {
      const text = marker === null ? held.trimEnd() : "";
      const m = marker?.match(/\[\[LEAD\|([^|\]]*)\|([^|\]]*)(?:\|([^\]]*))?\]\]/);
      return { text, lead: m ? { name: m[1], phone: m[2], interest: m[3] ?? "" } : null };
    },
  };
}

// ---------- ตรวจและทำความสะอาดข้อมูล ----------
const clean = (s, max) =>
  String(s ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/^[\s=+\-@]+/, "") // กันสูตรใน Sheet (formula injection)
    .trim()
    .slice(0, max);

export function validateLead({ name, phone, interest }) {
  const digits = String(phone ?? "").replace(/[\s\-().]/g, "");
  if (!/^(?:\+?66|0)\d{8,9}$/.test(digits)) return null;
  const normalized = "0" + digits.replace(/^(?:\+?66|0)/, "");
  const cleanName = clean(name, 80);
  if (!cleanName) return null;
  return { name: cleanName, phone: normalized, interest: clean(interest, 200) };
}

// ---------- บันทึกลง Google Sheet ผ่าน Apps Script ----------
const seen = new Map(); // เบอร์ -> เวลาที่บันทึกล่าสุด กันบันทึกซ้ำ
const DAY = 24 * 60 * 60 * 1000;

export async function recordLead(raw) {
  if (!leadsEnabled) return;
  const lead = validateLead(raw);
  if (!lead) return console.warn("ข้อมูลลูกค้าไม่ผ่านการตรวจสอบ ไม่บันทึก");
  if (Date.now() - (seen.get(lead.phone) ?? 0) < DAY) return;

  try {
    const res = await fetch(LEAD_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: LEAD_WEBHOOK_TOKEN, ...lead }),
      redirect: "follow",
      signal: AbortSignal.timeout(15000),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.ok !== true) throw new Error(body.error || `HTTP ${res.status}`);
    seen.set(lead.phone, Date.now());
    console.log("บันทึกข้อมูลลูกค้าลง Sheet แล้ว");
  } catch (err) {
    console.error("บันทึกลง Sheet ไม่สำเร็จ:", err.message);
    // สำรองไว้ในไฟล์ จะได้ไม่เสียลูกค้า
    await appendFile("leads-failed.jsonl", JSON.stringify({ at: new Date().toISOString(), ...lead }) + "\n").catch(() => {});
  }
}
