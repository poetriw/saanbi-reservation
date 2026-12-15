/**
 * SAANBI BARBER RESERVATION — Google Apps Script Backend
 *
 * Cara Deploy:
 * 1. Buka Google Spreadsheet tujuan Anda, lalu klik menu: Ekstensi > Apps Script.
 * 2. Hapus kode bawaan dan tempel seluruh kode di bawah ini.
 * 3. Klik Simpan, lalu klik Deploy > New deployment > pilih tipe "Web app".
 * 4. Execute as: "Me", Who has access: "Anyone".
 * 5. Salin Web App URL (https://script.google.com/macros/s/.../exec) dan masukkan
 *    ke environment variable server: GOOGLE_SHEETS_WEBHOOK_URL.
 */

const SHEET_NAME = 'Reservasi SAANBI';
const HEADERS = [
  'Timestamp',
  'Nama',
  'WhatsApp',
  'Tanggal Reservasi',
  'Jam Reservasi',
  'Layanan',
  'Catatan',
];

function getOrCreateSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    const headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#09090B');
    headerRange.setFontColor('#D4AF37');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ ok: false, error: 'Empty payload' });
    }

    const payload = JSON.parse(e.postData.contents);
    const timestamp = payload.timestamp || new Date().toISOString();
    const nama = String(payload.nama || '').trim().slice(0, 80);
    const whatsapp = String(payload.whatsapp || '').trim().slice(0, 24);
    const tanggalReservasi = String(payload.tanggalReservasi || '').trim().slice(0, 32);
    const jamReservasi = String(payload.jamReservasi || '').trim().slice(0, 16);
    const layanan = String(payload.layanan || '').trim().slice(0, 80);
    const catatan = String(payload.catatan || '').trim().slice(0, 300);

    if (!nama || !whatsapp || !tanggalReservasi || !jamReservasi || !layanan) {
      return jsonResponse_({ ok: false, error: 'Missing required fields' });
    }

    const sheet = getOrCreateSheet_();
    sheet.appendRow([
      timestamp,
      nama,
      "'" + whatsapp,
      tanggalReservasi,
      jamReservasi,
      layanan,
      catatan,
    ]);

    return jsonResponse_({
      ok: true,
      message: 'Data berhasil disimpan ke Google Spreadsheet',
      row: sheet.getLastRow(),
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : 'Unexpected Apps Script error',
    });
  }
}

function doGet() {
  return jsonResponse_({
    ok: true,
    service: 'SAANBI Barber Reservation Sheets Webhook',
    columns: HEADERS,
  });
}

function jsonResponse_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(
    ContentService.MimeType.JSON
  );
}
