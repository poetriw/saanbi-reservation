export type AdminReservationStatus = 'Pending' | 'Confirmed' | 'Cancelled';

export interface SheetReservationItem {
  id: string;
  rowNumber: number | null;
  timestamp: string;
  fullName: string;
  whatsapp: string;
  date: string;
  time: string;
  serviceName: string;
  notes: string;
  status: AdminReservationStatus;
}

const VALID_STATUSES = new Set<AdminReservationStatus>(['Pending', 'Confirmed', 'Cancelled']);

const serverReservationLog: SheetReservationItem[] = [];
let nextLocalRowCounter = 1;

export function normalizeReservationStatus(raw: unknown): AdminReservationStatus {
  const str = typeof raw === 'string' ? raw.trim() : '';
  if (VALID_STATUSES.has(str as AdminReservationStatus)) {
    return str as AdminReservationStatus;
  }
  if (str.toLowerCase() === 'completed') {
    return 'Confirmed';
  }
  return 'Pending';
}

export function isValidAdminStatus(raw: unknown): raw is AdminReservationStatus {
  return typeof raw === 'string' && VALID_STATUSES.has(raw.trim() as AdminReservationStatus);
}

/**
 * SSRF Guard: Only allow official Google Apps Script HTTPS webhook endpoints.
 */
export function isSafeGoogleAppsScriptUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'script.google.com' || host === 'script.googleusercontent.com';
  } catch {
    return false;
  }
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 8000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function recordServerReservation(input: {
  timestamp: string;
  fullName: string;
  whatsapp: string;
  date: string;
  time: string;
  serviceName: string;
  notes: string;
  status?: AdminReservationStatus;
}): SheetReservationItem {
  const rowIdx = nextLocalRowCounter++;
  const item: SheetReservationItem = {
    id: `local-${rowIdx}-${Date.now()}`,
    rowNumber: null,
    timestamp: input.timestamp,
    fullName: input.fullName,
    whatsapp: input.whatsapp,
    date: input.date,
    time: input.time,
    serviceName: input.serviceName,
    notes: input.notes,
    status: input.status ?? 'Pending',
  };
  serverReservationLog.unshift(item);
  if (serverReservationLog.length > 300) {
    serverReservationLog.pop();
  }
  return item;
}

export function updateLocalReservationStatus(id: string, status: AdminReservationStatus): boolean {
  const found = serverReservationLog.find((item) => item.id === id);
  if (!found) return false;
  found.status = status;
  return true;
}

export async function fetchReservationsFromGoogleSheets(): Promise<{
  sheetsConfigured: boolean;
  source: 'google_sheets' | 'sheets_upgrade_needed' | 'server_session_store';
  reservations: SheetReservationItem[];
  warning?: string;
}> {
  const webhookUrl = (process.env.GOOGLE_SHEETS_WEBHOOK_URL || '').trim();
  if (!webhookUrl) {
    return {
      sheetsConfigured: false,
      source: 'server_session_store',
      reservations: [...serverReservationLog],
    };
  }

  if (!isSafeGoogleAppsScriptUrl(webhookUrl)) {
    return {
      sheetsConfigured: true,
      source: 'server_session_store',
      reservations: [...serverReservationLog],
      warning: 'GOOGLE_SHEETS_WEBHOOK_URL harus menggunakan domain HTTPS script.google.com.',
    };
  }

  try {
    const listUrl = new URL(webhookUrl);
    listUrl.searchParams.set('action', 'list');

    const response = await fetchWithTimeout(
      listUrl.toString(),
      { method: 'GET', redirect: 'follow' },
      8500
    );

    if (!response.ok) {
      return {
        sheetsConfigured: true,
        source: 'server_session_store',
        reservations: [...serverReservationLog],
        warning: `Google Apps Script merespons HTTP ${response.status}.`,
      };
    }

    const rawText = await response.text();
    let payload: {
      ok?: boolean;
      reservations?: Array<Record<string, unknown>>;
    } | null = null;

    try {
      payload = JSON.parse(rawText) as {
        ok?: boolean;
        reservations?: Array<Record<string, unknown>>;
      };
    } catch {
      payload = null;
    }

    if (!payload || !Array.isArray(payload.reservations)) {
      return {
        sheetsConfigured: true,
        source: 'sheets_upgrade_needed',
        reservations: [...serverReservationLog],
        warning:
          'Google Apps Script terhubung, namun belum mendukung pembacaan daftar (?action=list). Deploy ulang versi terbaru dari google-apps-script/Code.gs untuk sinkronisasi dua arah; sementara menampilkan data sesi server aktif.',
      };
    }

    const normalized: SheetReservationItem[] = payload.reservations
      .map((row, idx) => {
        const rowNumber =
          typeof row.rowNumber === 'number' && Number.isFinite(row.rowNumber)
            ? row.rowNumber
            : idx + 2;
        return {
          id: `sheet-row-${rowNumber}`,
          rowNumber,
          timestamp: String(row.timestamp ?? '').trim(),
          fullName: String(row.fullName ?? row.nama ?? '').trim(),
          whatsapp: String(row.whatsapp ?? '').replace(/^'/, '').trim(),
          date: String(row.date ?? row.tanggalReservasi ?? '').trim(),
          time: String(row.time ?? row.jamReservasi ?? '').trim(),
          serviceName: String(row.serviceName ?? row.layanan ?? '').trim(),
          notes: String(row.notes ?? row.catatan ?? '').trim(),
          status: normalizeReservationStatus(row.status),
        };
      })
      .filter((r) => r.fullName.length > 0 || r.whatsapp.length > 0)
      .reverse();

    return {
      sheetsConfigured: true,
      source: 'google_sheets',
      reservations: normalized,
    };
  } catch {
    return {
      sheetsConfigured: true,
      source: 'server_session_store',
      reservations: [...serverReservationLog],
      warning: 'Koneksi ke Google Sheets sedang bermasalah. Menampilkan data sesi server aktif.',
    };
  }
}

export async function updateReservationStatusInSheets(params: {
  id: string;
  rowNumber: number | null;
  status: AdminReservationStatus;
}): Promise<{
  ok: boolean;
  syncedToSheets: boolean;
  error?: string;
}> {
  const { id, rowNumber, status } = params;
  updateLocalReservationStatus(id, status);

  const webhookUrl = (process.env.GOOGLE_SHEETS_WEBHOOK_URL || '').trim();
  if (!webhookUrl || !isSafeGoogleAppsScriptUrl(webhookUrl) || !rowNumber || rowNumber < 2) {
    return { ok: true, syncedToSheets: false };
  }

  try {
    const res = await fetchWithTimeout(
      webhookUrl,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'updateStatus',
          rowNumber,
          status,
        }),
        redirect: 'follow',
      },
      8500
    );

    if (!res.ok) {
      return {
        ok: false,
        syncedToSheets: false,
        error: `Google Apps Script mengembalikan HTTP ${res.status}.`,
      };
    }

    const rawText = await res.text();
    let data: { ok?: boolean; error?: string } | null = null;
    try {
      data = JSON.parse(rawText) as { ok?: boolean; error?: string };
    } catch {
      data = null;
    }

    if (data && data.ok === false) {
      return {
        ok: false,
        syncedToSheets: false,
        error: data.error || 'Gagal memperbarui status di Google Sheets.',
      };
    }

    return { ok: true, syncedToSheets: Boolean(data?.ok) };
  } catch (err) {
    return {
      ok: false,
      syncedToSheets: false,
      error: err instanceof Error ? err.message : 'Koneksi ke Google Apps Script gagal.',
    };
  }
}
