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
  'Status',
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
    headerRange.setBackground('#000000');
    headerRange.setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  } else {
    // Ensure Status header exists on column 8 for previously created sheets
    const headerLastCol = sheet.getLastColumn();
    if (headerLastCol < HEADERS.length) {
      sheet.getRange(1, 8).setValue('Status').setFontWeight('bold');
    }
  }
  return sheet;
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ ok: false, error: 'Empty payload' });
    }

    const payload = JSON.parse(e.postData.contents);
    const action = String(payload.action || 'create').trim();
    const sheet = getOrCreateSheet_();

    if (action === 'updateStatus') {
      const rowNumber = Number(payload.rowNumber);
      const nextStatus = String(payload.status || '').trim();
      const allowed = ['Pending', 'Confirmed', 'Cancelled'];
      if (!rowNumber || rowNumber < 2 || rowNumber > sheet.getLastRow()) {
        return jsonResponse_({ ok: false, error: 'Invalid rowNumber' });
      }
      if (allowed.indexOf(nextStatus) === -1) {
        return jsonResponse_({ ok: false, error: 'Invalid status' });
      }
      sheet.getRange(rowNumber, 8).setValue(nextStatus);
      return jsonResponse_({
        ok: true,
        message: 'Status reservasi diperbarui di Google Sheets',
        rowNumber: rowNumber,
        status: nextStatus,
      });
    }

    const timestamp = payload.timestamp || new Date().toISOString();
    const nama = String(payload.nama || '').trim().slice(0, 80);
    const whatsapp = String(payload.whatsapp || '').trim().slice(0, 24);
    const tanggalReservasi = String(payload.tanggalReservasi || '').trim().slice(0, 32);
    const jamReservasi = String(payload.jamReservasi || '').trim().slice(0, 24);
    const layanan = String(payload.layanan || '').trim().slice(0, 80);
    const catatan = String(payload.catatan || '').trim().slice(0, 300);
    const status = 'Pending';

    if (!nama || !whatsapp || !tanggalReservasi || !jamReservasi || !layanan) {
      return jsonResponse_({ ok: false, error: 'Missing required fields' });
    }

    sheet.appendRow([
      timestamp,
      nama,
      "'" + whatsapp,
      tanggalReservasi,
      jamReservasi,
      layanan,
      catatan,
      status,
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

function doGet(e) {
  try {
    const action = e && e.parameter && e.parameter.action ? String(e.parameter.action) : '';
    if (action === 'list') {
      const sheet = getOrCreateSheet_();
      const lastRow = sheet.getLastRow();
      if (lastRow <= 1) {
        return jsonResponse_({ ok: true, reservations: [] });
      }
      const values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
      const reservations = values
        .map(function (row, index) {
          return {
            rowNumber: index + 2,
            timestamp: String(row[0] || ''),
            nama: String(row[1] || ''),
            whatsapp: String(row[2] || '').replace(/^'/, ''),
            tanggalReservasi: String(row[3] || ''),
            jamReservasi: String(row[4] || ''),
            layanan: String(row[5] || ''),
            catatan: String(row[6] || ''),
            status: String(row[7] || 'Pending') || 'Pending',
          };
        })
        .filter(function (item) {
          return item.nama !== '' || item.whatsapp !== '';
        });

      return jsonResponse_({ ok: true, reservations: reservations });
    }

    return jsonResponse_({
      ok: true,
      service: 'SAANBI Barber Reservation Sheets Webhook',
      columns: HEADERS,
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : 'Unexpected Apps Script error',
    });
  }
}

function jsonResponse_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(
    ContentService.MimeType.JSON
  );
}
