import React, { useState } from 'react';
import { Check, Clock, Pencil, Plus, Scissors, Trash2, X } from 'lucide-react';
import type { BarberService, ServiceTier } from '../../data/catalog';
import type { ServiceMutationPayload } from '../../lib/reservationsApi';
import { formatRupiah } from '../../utils/bookingLogic';

interface AdminServicesPanelProps {
  services: BarberService[];
  mutating: boolean;
  onCreateService: (payload: ServiceMutationPayload) => Promise<void>;
  onUpdateService: (id: string, payload: ServiceMutationPayload) => Promise<void>;
  onDeleteService: (id: string) => Promise<void>;
}

interface FormState {
  name: string;
  subtitle: string;
  price: string;
  durationMinutes: string;
  description: string;
  includesText: string;
  tier: ServiceTier;
}

const EMPTY_FORM: FormState = {
  name: '',
  subtitle: '',
  price: '100000',
  durationMinutes: '60',
  description: '',
  includesText: '',
  tier: 'primary',
};

export const AdminServicesPanel: React.FC<AdminServicesPanelProps> = ({
  services,
  mutating,
  onCreateService,
  onUpdateService,
  onDeleteService,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openAddForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setShowForm(true);
  };

  const openEditForm = (svc: BarberService) => {
    setEditingId(svc.id);
    setForm({
      name: svc.name,
      subtitle: svc.subtitle ?? '',
      price: String(svc.price),
      durationMinutes: String(svc.durationMinutes),
      description: svc.description ?? '',
      includesText: (svc.includes ?? []).join('\n'),
      tier: svc.tier === 'combo' ? 'combo' : 'primary',
    });
    setFormError(null);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const name = form.name.trim();
    const priceNum = Number(form.price);
    const durationNum = Number(form.durationMinutes);

    if (name.length < 2) {
      setFormError('Nama layanan wajib diisi minimal 2 karakter.');
      return;
    }
    if (!Number.isInteger(priceNum) || priceNum < 0 || priceNum > 10_000_000) {
      setFormError('Harga harus berupa angka bulat valid (Rp 0 – Rp 10.000.000).');
      return;
    }
    if (!Number.isInteger(durationNum) || durationNum < 5 || durationNum > 480) {
      setFormError('Durasi harus antara 5 hingga 480 menit.');
      return;
    }

    const includes = form.includesText
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .slice(0, 8);

    const payload: ServiceMutationPayload = {
      name,
      subtitle: form.subtitle.trim(),
      price: priceNum,
      durationMinutes: durationNum,
      description: form.description.trim(),
      includes,
      tier: form.tier,
    };

    try {
      if (editingId) {
        await onUpdateService(editingId, payload);
      } else {
        await onCreateService(payload);
      }
      closeForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan layanan.');
    }
  };

  const handleConfirmDelete = async (id: string) => {
    setFormError(null);
    try {
      await onDeleteService(id);
      setConfirmDeleteId(null);
      if (editingId === id) {
        closeForm();
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menghapus layanan.');
    }
  };

  return (
    <div className="space-y-5" data-testid="admin-services-panel">
      {/* Header Bar */}
      <div className="luxury-card rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#05060A] dark:text-white">
            Daftar Layanan &amp; Harga
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-[#4F5565] dark:text-white/60">
            Perubahan layanan langsung tersinkronisasi ke halaman Pricing, Jadwal, dan Form Reservasi pelanggan.
          </p>
        </div>

        <button
          type="button"
          data-testid="add-service-btn"
          onClick={openAddForm}
          className="inline-flex items-center justify-center gap-2 self-start sm:self-auto rounded-full bg-[#1630E8] hover:bg-[#1127C7] px-5 py-2.5 text-xs font-semibold text-white transition-colors cobalt-glow-subtle whitespace-nowrap"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Tambah Layanan</span>
        </button>
      </div>

      {/* Add / Edit Inline Form */}
      {showForm && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          data-testid="service-editor-form"
          className="luxury-card rounded-3xl p-5 sm:p-7 space-y-5 border border-[#1630E8]/35"
        >
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-black/10 dark:border-white/10">
            <h3 className="font-display text-base sm:text-lg font-bold text-[#05060A] dark:text-white">
              {editingId ? 'Edit Layanan' : 'Tambah Layanan Baru'}
            </h3>
            <button
              type="button"
              aria-label="Tutup form layanan"
              onClick={closeForm}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-black/12 dark:border-white/15 text-[#4F5565] dark:text-white/70 hover:text-[#05060A] dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="svc-name" className="block text-xs font-semibold text-[#252832] dark:text-white/80 mb-1.5">
                Nama Layanan <span className="text-rose-500">*</span>
              </label>
              <input
                id="svc-name"
                type="text"
                required
                maxLength={80}
                placeholder="Contoh: Haircut + Wash"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full rounded-xl border border-black/14 dark:border-white/15 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3.5 py-2.5 text-sm text-[#05060A] dark:text-white focus:border-[#1630E8] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="svc-subtitle" className="block text-xs font-semibold text-[#252832] dark:text-white/80 mb-1.5">
                Subtitle Singkat
              </label>
              <input
                id="svc-subtitle"
                type="text"
                maxLength={80}
                placeholder="Contoh: Cut & Scalp Refresh"
                value={form.subtitle}
                onChange={(e) => setForm((p) => ({ ...p, subtitle: e.target.value }))}
                className="w-full rounded-xl border border-black/14 dark:border-white/15 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3.5 py-2.5 text-sm text-[#05060A] dark:text-white focus:border-[#1630E8] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="svc-price" className="block text-xs font-semibold text-[#252832] dark:text-white/80 mb-1.5">
                Harga (Rp) <span className="text-rose-500">*</span>
              </label>
              <input
                id="svc-price"
                type="number"
                required
                min={0}
                max={10000000}
                step={1000}
                value={form.price}
                onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))}
                className="w-full rounded-xl border border-black/14 dark:border-white/15 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3.5 py-2.5 font-mono text-sm text-[#05060A] dark:text-white focus:border-[#1630E8] focus:outline-none tabular-nums"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="svc-duration" className="block text-xs font-semibold text-[#252832] dark:text-white/80 mb-1.5">
                  Durasi (menit) <span className="text-rose-500">*</span>
                </label>
                <input
                  id="svc-duration"
                  type="number"
                  required
                  min={5}
                  max={480}
                  value={form.durationMinutes}
                  onChange={(e) => setForm((p) => ({ ...p, durationMinutes: e.target.value }))}
                  className="w-full rounded-xl border border-black/14 dark:border-white/15 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3.5 py-2.5 font-mono text-sm text-[#05060A] dark:text-white focus:border-[#1630E8] focus:outline-none tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="svc-tier" className="block text-xs font-semibold text-[#252832] dark:text-white/80 mb-1.5">
                  Kategori
                </label>
                <select
                  id="svc-tier"
                  value={form.tier}
                  onChange={(e) => setForm((p) => ({ ...p, tier: e.target.value === 'combo' ? 'combo' : 'primary' }))}
                  className="w-full rounded-xl border border-black/14 dark:border-white/15 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3 py-2.5 text-sm text-[#05060A] dark:text-white focus:border-[#1630E8] focus:outline-none"
                >
                  <option value="primary">Utama</option>
                  <option value="combo">Tambahan</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="svc-desc" className="block text-xs font-semibold text-[#252832] dark:text-white/80 mb-1.5">
              Deskripsi Singkat
            </label>
            <input
              id="svc-desc"
              type="text"
              maxLength={300}
              placeholder="Jelaskan singkat pengalaman atau hasil potongan layanan ini..."
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              className="w-full rounded-xl border border-black/14 dark:border-white/15 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3.5 py-2.5 text-sm text-[#05060A] dark:text-white focus:border-[#1630E8] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="svc-includes" className="block text-xs font-semibold text-[#252832] dark:text-white/80 mb-1.5">
              Fasilitas / Termasuk (1 baris = 1 poin, maks. 8)
            </label>
            <textarea
              id="svc-includes"
              rows={4}
              placeholder={'Konsultasi bentuk kepala\nPrecision haircut oleh @saannbi\nKeramas & pijat ringan'}
              value={form.includesText}
              onChange={(e) => setForm((p) => ({ ...p, includesText: e.target.value }))}
              className="w-full rounded-xl border border-black/14 dark:border-white/15 bg-[#F6F7F9] dark:bg-[#0B0C10] px-3.5 py-2.5 text-xs sm:text-sm text-[#05060A] dark:text-white focus:border-[#1630E8] focus:outline-none resize-y"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={closeForm}
              className="rounded-full border border-black/14 dark:border-white/15 px-5 py-2.5 text-xs font-semibold text-[#4F5565] dark:text-white/75 hover:text-[#05060A] dark:hover:text-white transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={mutating}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1630E8] hover:bg-[#1127C7] disabled:opacity-50 px-6 py-2.5 text-xs font-semibold text-white transition-colors"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{mutating ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Tambahkan Layanan'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Services List Grid */}
      {services.length === 0 ? (
        <div className="luxury-card rounded-3xl py-16 px-4 text-center">
          <Scissors className="mx-auto h-7 w-7 text-[#4F5565] dark:text-white/40" aria-hidden="true" />
          <p className="mt-3 font-display text-base font-bold text-[#05060A] dark:text-white">
            Belum ada layanan terdaftar
          </p>
          <p className="mt-1 text-xs sm:text-sm text-[#4F5565] dark:text-white/55">
            Klik &ldquo;Tambah Layanan&rdquo; untuk membuat paket cukur pertama.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {services.map((svc) => {
            const confirmingDelete = confirmDeleteId === svc.id;
            return (
              <article
                key={svc.id}
                data-testid={`admin-service-card-${svc.id}`}
                className="luxury-card rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base sm:text-lg font-bold text-[#05060A] dark:text-white">
                          {svc.name}
                        </h3>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#1630E8] dark:text-[#8EA0FF]">
                          {svc.tier === 'combo' ? 'Tambahan' : 'Utama'}
                        </span>
                      </div>
                      {svc.subtitle && (
                        <p className="text-xs text-[#4F5565] dark:text-white/55 mt-0.5">
                          {svc.subtitle}
                        </p>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-mono text-base sm:text-lg font-bold text-[#05060A] dark:text-white tabular-nums">
                        {formatRupiah(svc.price)}
                      </p>
                      <p className="inline-flex items-center gap-1 font-mono text-[11px] text-[#4F5565] dark:text-white/55 tabular-nums">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {svc.durationMinutes} mnt
                      </p>
                    </div>
                  </div>

                  {svc.description && (
                    <p className="mt-3 text-xs text-[#4F5565] dark:text-white/65 leading-relaxed">
                      {svc.description}
                    </p>
                  )}

                  {svc.includes && svc.includes.length > 0 && (
                    <ul className="mt-3 space-y-1">
                      {svc.includes.slice(0, 4).map((item, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2 text-xs text-[#252832] dark:text-white/80"
                        >
                          <Check className="h-3.5 w-3.5 text-[#1630E8] dark:text-[#8EA0FF] shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                      {svc.includes.length > 4 && (
                        <li className="text-[11px] text-[#4F5565] dark:text-white/50 pl-5">
                          +{svc.includes.length - 4} poin lainnya
                        </li>
                      )}
                    </ul>
                  )}
                </div>

                <div className="pt-3 border-t border-black/8 dark:border-white/8 flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] text-[#4F5565] dark:text-white/45 truncate">
                    ID: {svc.id}
                  </span>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {confirmingDelete ? (
                      <>
                        <button
                          type="button"
                          disabled={mutating}
                          onClick={() => void handleConfirmDelete(svc.id)}
                          className="rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 px-2.5 py-1.5 text-[11px] font-semibold text-white"
                        >
                          Ya, Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-black/12 dark:border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#4F5565] dark:text-white/75"
                        >
                          Batal
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={mutating}
                          aria-label={`Edit layanan ${svc.name}`}
                          onClick={() => openEditForm(svc)}
                          className="inline-flex items-center gap-1 rounded-lg border border-black/12 dark:border-white/15 bg-white dark:bg-[#0B0C10] px-2.5 py-1.5 text-[11px] font-semibold text-[#05060A] dark:text-white hover:border-[#1630E8] hover:text-[#1630E8] dark:hover:border-[#6E85FF] transition-colors"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={mutating}
                          aria-label={`Hapus layanan ${svc.name}`}
                          onClick={() => setConfirmDeleteId(svc.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/55 transition-colors"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>Hapus</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
