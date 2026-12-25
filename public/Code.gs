// วางโค้ดนี้ใน Extensions > Apps Script ของ Google Sheet "ลูกค้า" (คนละไฟล์กับชีตสินค้า)
const TOKEN = "เปลี่ยนเป็นรหัสลับยาวๆ ของคุณเอง";
const SHEET_NAME = "ลูกค้า";

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const data = JSON.parse(e.postData.contents);
    if (data.token !== TOKEN) return reply({ ok: false, error: "unauthorized" });

    lock.waitLock(10000);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(SHEET_NAME);
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_NAME);
      sheet.appendRow(["เวลา", "ชื่อ", "เบอร์โทร", "สิ่งที่สนใจ"]);
    }
    const row = sheet.getLastRow() + 1;
    const time = Utilities.formatDate(new Date(), "Asia/Bangkok", "yyyy-MM-dd HH:mm:ss");
    // ตั้งเป็นข้อความ เพื่อไม่ให้เบอร์โทรเสียเลข 0 ข้างหน้า
    sheet.getRange(row, 1, 1, 4).setNumberFormat("@").setValues([[time, data.name, data.phone, data.interest || ""]]);
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
