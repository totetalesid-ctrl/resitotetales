import * as pdfjsLib from 'pdfjs-dist';
import { replaceResiDate } from './utils/editResiDate';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, FolderCheck, Layers, Package } from 'lucide-react';
import type {
  ActiveTab,
  AssetRole,
  CompletenessFilter,
  FolderSyncSummary,
  OrderRecord,
  SortOption,
  StoredFileRef,
} from './types/order';
import { filterAndSortOrders, isOrderComplete } from './utils/orderHelpers';
import { parseIndonesianDateToIso } from './utils/shopeeParser';
import {
  deleteFileBlob,
  deleteOrderById,
  getAllOrders,
  getMetaValue,
  saveFileBlob,
  saveOrder,
  setMetaValue,
  getFileBlob,
} from './services/indexedDbService';
import {
  exportAllToLocalFolder,
  exportOrderToLocalFolder,
  hasDirectoryPermission,
  pickLocalDirectory,
  rememberIgnoredFiles,
  syncFromDirectoryHandle,
  syncFromFileList,
} from './services/localFolderService';
import { blobToDataUrl, extractAndRenderPdf } from './services/pdfService';
import { createSampleOrders, seedInitialOrdersIfNeeded } from './services/seedData';
import { TopNav } from './components/TopNav';
import { OrderList } from './components/OrderList';
import { OrderInspector } from './components/OrderInspector';
import { PrintA4Studio } from './components/PrintA4Studio';
import { LocalFolderPanel } from './components/LocalFolderPanel';
import { UploadOrderModal, type NewOrderPayload } from './components/UploadOrderModal';
import { LightboxModal } from './components/LightboxModal';
import { PrintRenderLayer, type PrintJob } from './components/PrintRenderLayer';

type ResiBackup = { blob: Blob; batasKirim: string; batasKirimIso: string };

export default function App() {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('orders');

  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Search, sort, and filters
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('created_desc');
  const [completeness, setCompleteness] = useState<CompletenessFilter>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Local folder handle & sync state
  const [dirHandle, setDirHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [savedFolderName, setSavedFolderName] = useState<string | undefined>(undefined);
  const [lastSyncSummary, setLastSyncSummary] = useState<FolderSyncSummary | null>(null);

  // Modals & print job
  const [showAddModal, setShowAddModal] = useState(false);
  const [lightbox, setLightbox] = useState<{
    title: string;
    imageUrl: string;
    fileId: string;
  } | null>(null);
  const [printJob, setPrintJob] = useState<PrintJob | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Always-current copy of orders so background syncs never work from stale state
  const ordersRef = useRef<OrderRecord[]>([]);
  ordersRef.current = orders;
  const syncingRef = useRef(false);
  const lastAutoSyncRef = useRef(0);

  const notify = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3400);
  };

  const runBackgroundSync = useCallback(
    async (handle: FileSystemDirectoryHandle, base?: OrderRecord[]) => {
      if (syncingRef.current) return;
      syncingRef.current = true;
      try {
        const res = await syncFromDirectoryHandle(handle, base ?? ordersRef.current, false);
        setOrders(res.orders);
        setLastSyncSummary(res.summary);
        await setMetaValue('last_sync_summary', res.summary);
        lastAutoSyncRef.current = Date.now();
        const s = res.summary;
        if (s.matchedAssets > 0 || s.importedOrders > 0 || s.mergedOrders > 0) {
          notify(`Sinkron otomatis: ${s.matchedAssets} file baru/berubah, ${s.importedOrders} pesanan baru.`);
        }
      } catch {
        // Permission may have been revoked; the Folder Lokal tab lets the user reconnect
      } finally {
        syncingRef.current = false;
      }
    },
    []
  );

  // Re-sync when the user comes back to the tab (e.g. after dropping files into the folder)
  useEffect(() => {
    if (!dirHandle) return;
    const onFocus = async () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastAutoSyncRef.current < 8000) return;
      if (await hasDirectoryPermission(dirHandle)) await runBackgroundSync(dirHandle);
    };
    document.addEventListener('visibilitychange', onFocus);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', onFocus);
      window.removeEventListener('focus', onFocus);
    };
  }, [dirHandle, runBackgroundSync]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const seeded = await seedInitialOrdersIfNeeded();
        const savedHandle = await getMetaValue<FileSystemDirectoryHandle>('local_dir_handle');
        const savedSummary = await getMetaValue<FolderSyncSummary>('last_sync_summary');
        if (!mounted) return;
        setOrders(seeded);
        if (seeded.length > 0) {
          setActiveOrderId(seeded[0].id);
        }
        if (savedHandle) {
          setDirHandle(savedHandle);
          setSavedFolderName(savedHandle.name);
        }
        if (savedSummary) {
          setLastSyncSummary(savedSummary);
        }
        if (savedHandle && (await hasDirectoryPermission(savedHandle))) {
          // Folder permission survived the reload: sync silently so resi/desain files are current
          void runBackgroundSync(savedHandle, seeded);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const filteredOrders = useMemo(
    () =>
      filterAndSortOrders(orders, {
        searchQuery,
        sortBy,
        completeness,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      }),
    [orders, searchQuery, sortBy, completeness, dateFrom, dateTo]
  );

  // Keep activeOrderId synchronized when filter hides current item
  useEffect(() => {
    if (filteredOrders.length === 0) return;
    if (!activeOrderId || !filteredOrders.some((o) => o.id === activeOrderId)) {
      setActiveOrderId(filteredOrders[0].id);
    }
  }, [filteredOrders, activeOrderId]);

  const activeOrder = useMemo(
    () => orders.find((o) => o.id === activeOrderId) || null,
    [orders, activeOrderId]
  );

  const stats = useMemo(() => {
    const total = orders.length;
    const unprinted = orders.filter((o) => !o.printedResi).length;
    const complete = orders.filter((o) => isOrderComplete(o)).length;
    return { total, unprinted, complete };
  }, [orders]);

  const executePrint = (job: PrintJob) => {
    setPrintJob(job);
    requestAnimationFrame(() => {
      setTimeout(() => {
        window.print();
      }, 90);
    });
  };

  const handleToggleChecked = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectTopFour = () => {
    const top4 = filteredOrders.slice(0, 4).map((o) => o.id);
    setSelectedIds(new Set(top4));
  };

  const handleSelectUnprintedFour = () => {
    const unprinted = orders.filter((o) => !o.printedResi).slice(0, 4).map((o) => o.id);
    if (unprinted.length > 0) {
      setSelectedIds(new Set(unprinted));
    } else {
      handleSelectTopFour();
    }
  };

  const handleSelectAllFiltered = () => {
    setSelectedIds(new Set(filteredOrders.map((o) => o.id)));
  };

  const handleCreateOrder = async (payload: NewOrderPayload) => {
    const norm = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const clash = orders.find(
      (o) =>
        (payload.noPesanan && o.noPesanan && norm(o.noPesanan) === norm(payload.noPesanan)) ||
        (payload.noResi && o.noResi && norm(o.noResi) === norm(payload.noResi))
    );
    if (clash) {
      setActiveOrderId(clash.id);
      notify(`Pesanan ${clash.noPesanan || clash.noResi} sudah ada. Tambahkan file ke pesanan itu, bukan membuat yang baru.`);
      return;
    }
    const id = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();

    const storeRoleFile = async (
      role: AssetRole,
      item?: { file: File; previewDataUrl?: string }
    ): Promise<StoredFileRef | undefined> => {
      if (!item) return undefined;
      const fileId = `file_${id}_${role}`;
      await saveFileBlob({
        id: fileId,
        blob: item.file,
        name: item.file.name,
        mimeType: item.file.type || (item.file.name.endsWith('.pdf') ? 'application/pdf' : 'image/png'),
      });
      return {
        id: fileId,
        name: item.file.name,
        mimeType: item.file.type || (item.file.name.endsWith('.pdf') ? 'application/pdf' : 'image/png'),
        size: item.file.size,
        updatedAt: now,
        previewDataUrl: item.previewDataUrl,
        pendingWrite: true,
      };
    };

    const resiFile = await storeRoleFile('resi', payload.resiFile);
    const desainFile = await storeRoleFile('desain', payload.desainFile);
    const mockupFile = await storeRoleFile('mockup', payload.mockupFile);

    const newOrder: OrderRecord = {
      id,
      noPesanan: payload.noPesanan,
      noResi: payload.noResi,
      penerima: payload.penerima,
      pengirim: 'Totetales',
      kurir: payload.kurir,
      produk: payload.produk,
      variasi: payload.variasi,
      qty: payload.qty,
      berat: '',
      batasKirim: payload.batasKirim,
      batasKirimIso: payload.batasKirim ? parseIndonesianDateToIso(payload.batasKirim) : '',
      createdAt: now,
      updatedAt: now,
      printedResi: false,
      printedDesain: false,
      printedMockup: false,
      catatan: payload.catatan,
      resiFile,
      desainFile,
      mockupFile,
    };

    let savedOrder = newOrder;
    if (dirHandle) {
      try {
        savedOrder = await exportOrderToLocalFolder(dirHandle, newOrder, [newOrder, ...orders]);
      } catch {
        // Folder permission may need re-grant via Folder Lokal tab; files stay pendingWrite
      }
    }
    await saveOrder(savedOrder);
    setOrders([savedOrder, ...orders]);
    setActiveOrderId(savedOrder.id);

    notify(`Pesanan ${newOrder.noPesanan} berhasil disimpan.`);
  };

  const handleUploadAsset = async (orderId: string, role: AssetRole, file: File) => {
    const target = orders.find((o) => o.id === orderId);
    if (!target) return;

    let previewDataUrl: string | undefined;
    let parsedMeta: Awaited<ReturnType<typeof extractAndRenderPdf>>['parsed'] | null = null;

    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      try {
        const extracted = await extractAndRenderPdf(await file.arrayBuffer());
        previewDataUrl = extracted.previewDataUrl;
        parsedMeta = extracted.parsed;
      } catch {
        previewDataUrl = undefined;
      }
    } else {
      previewDataUrl = await blobToDataUrl(file);
    }

    const fileId = `file_${orderId}_${role}`;
    const now = new Date().toISOString();

    if (role === 'resi') await setMetaValue(`resi_asli_${orderId}`, null);

    await saveFileBlob({
      id: fileId,
      blob: file,
      name: file.name,
      mimeType: file.type || (file.name.endsWith('.pdf') ? 'application/pdf' : 'image/png'),
    });

    const oldRef =
      role === 'resi' ? target.resiFile : role === 'desain' ? target.desainFile : target.mockupFile;
    const ref: StoredFileRef = {
      id: fileId,
      name: file.name,
      mimeType: file.type || (file.name.endsWith('.pdf') ? 'application/pdf' : 'image/png'),
      size: file.size,
      updatedAt: now,
      previewDataUrl,
      // Replace the linked file in place (same path) so the folder never gets a second copy
      relativePath: oldRef?.relativePath,
      pendingWrite: true,
    };

    let updated: OrderRecord = {
      ...target,
      updatedAt: now,
      noPesanan: target.noPesanan || parsedMeta?.noPesanan || '',
      noResi: target.noResi || parsedMeta?.noResi || '',
      penerima: target.penerima === 'Pelanggan Shopee' && parsedMeta?.penerima ? parsedMeta.penerima : target.penerima,
      batasKirim: (role === 'resi' && parsedMeta?.batasKirim) || target.batasKirim,
      batasKirimIso: (role === 'resi' && parsedMeta?.batasKirimIso) || target.batasKirimIso,
      resiFile: role === 'resi' ? ref : target.resiFile,
      desainFile: role === 'desain' ? ref : target.desainFile,
      mockupFile: role === 'mockup' ? ref : target.mockupFile,
    };

    const nextOrders = orders.map((o) => (o.id === orderId ? updated : o));
    if (dirHandle) {
      try {
        updated = await exportOrderToLocalFolder(dirHandle, updated, nextOrders);
      } catch {
        // Ignore silent background sync if permission expired; the file stays pendingWrite
      }
    }
    await saveOrder(updated);
    setOrders(nextOrders.map((o) => (o.id === orderId ? updated : o)));
    notify(`File ${role} untuk ${updated.noPesanan || updated.noResi} diperbarui.`);
  };

  const handleDeleteAsset = async (orderId: string, role: AssetRole) => {
    const target = orders.find((o) => o.id === orderId);
    if (!target) return;
    const oldRef =
      role === 'resi' ? target.resiFile : role === 'desain' ? target.desainFile : target.mockupFile;
    if (oldRef) {
      await rememberIgnoredFiles([oldRef]);
      await deleteFileBlob(oldRef.id);
    }
    if (role === 'resi') await setMetaValue(`resi_asli_${orderId}`, null);

    const updated: OrderRecord = {
      ...target,
      updatedAt: new Date().toISOString(),
      resiFile: role === 'resi' ? undefined : target.resiFile,
      desainFile: role === 'desain' ? undefined : target.desainFile,
      mockupFile: role === 'mockup' ? undefined : target.mockupFile,
    };
    await saveOrder(updated);
    setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
    notify(`File ${role} dihapus.`);
  };

  const applyResiFile = async (target: OrderRecord, blob: Blob, batasKirim: string, batasKirimIso: string) => {
    const ref = target.resiFile!;
    await saveFileBlob({ id: ref.id, blob, name: ref.name, mimeType: 'application/pdf' });
    const { previewDataUrl } = await extractAndRenderPdf(await blob.arrayBuffer());
    const now = new Date().toISOString();
    let updated: OrderRecord = {
      ...target,
      batasKirim,
      batasKirimIso,
      updatedAt: now,
      resiFile: { ...ref, size: blob.size, updatedAt: now, previewDataUrl, pendingWrite: true },
    };
    const next = orders.map((o) => (o.id === updated.id ? updated : o));
    let inFolder = false;
    if (dirHandle) {
      try {
        updated = await exportOrderToLocalFolder(dirHandle, updated, next);
        inFolder = !updated.resiFile?.pendingWrite;
      } catch {
        // izin folder habis: tetap pendingWrite, ditulis saat sinkron berikutnya
      }
    }
    await saveOrder(updated);
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
    return inFolder ? 'file di folder ikut diperbarui' : 'folder belum diperbarui';
  };

  /** Menimpa resi dengan batas kirim baru; file asli dicadangkan sekali di aplikasi. */
  const handleEditBatasKirim = async (orderId: string, iso: string) => {
    const target = orders.find((o) => o.id === orderId);
    if (!target?.resiFile || !iso) return;
    try {
      const key = `resi_asli_${orderId}`;
      let backup = await getMetaValue<ResiBackup | null>(key);
      if (!backup) {
        const rec = await getFileBlob(target.resiFile.id);
        if (!rec || rec.mimeType !== 'application/pdf') throw new Error('Resi ini bukan file PDF.');
        backup = { blob: rec.blob, batasKirim: target.batasKirim, batasKirimIso: target.batasKirimIso };
      }
      const [y, m, d] = iso.split('-');
      const newDate = `${d}-${m}-${y}`;
      // tanggal yang dicari dibaca dari PDF asli, bukan dari data pesanan
      const { parsed } = await extractAndRenderPdf(await backup.blob.arrayBuffer());
      const bytes = await replaceResiDate(
        pdfjsLib,
        new Uint8Array(await backup.blob.arrayBuffer()),
        parsed.batasKirim,
        newDate
      );
      await setMetaValue(key, backup); // cadangan disimpan dulu, baru file ditimpa
      const where = await applyResiFile(target, new Blob([bytes as BlobPart], { type: 'application/pdf' }), newDate, iso);
      notify(`Batas kirim di resi diganti, ${where}.`);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Gagal mengedit resi.');
    }
  };

  const handleRestoreResi = async (orderId: string) => {
    const target = orders.find((o) => o.id === orderId);
    const key = `resi_asli_${orderId}`;
    const backup = await getMetaValue<ResiBackup | null>(key);
    if (!target?.resiFile || !backup) return;
    const where = await applyResiFile(target, backup.blob, backup.batasKirim, backup.batasKirimIso);
    await setMetaValue(key, null);
    notify(`Resi asli dikembalikan, ${where}.`);
  };

  const handleUpdateNotes = async (orderId: string, catatan: string) => {
    const target = orders.find((o) => o.id === orderId);
    if (!target) return;
    const updated: OrderRecord = { ...target, catatan, updatedAt: new Date().toISOString() };
    await saveOrder(updated);
    setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
    notify('Catatan pesanan disimpan.');
  };

  const handleDeleteOrder = async (orderId: string) => {
    const target = orders.find((o) => o.id === orderId);
    if (!target) return;
    await rememberIgnoredFiles([target.resiFile, target.desainFile, target.mockupFile]);
    if (target.resiFile) await deleteFileBlob(target.resiFile.id);
    if (target.desainFile) await deleteFileBlob(target.desainFile.id);
    if (target.mockupFile) await deleteFileBlob(target.mockupFile.id);
    await setMetaValue(`resi_asli_${orderId}`, null);
    await deleteOrderById(orderId);
    setOrders((prev) => prev.filter((o) => o.id !== orderId));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(orderId);
      return next;
    });
    notify(`Pesanan ${target.noPesanan} dihapus.`);
  };

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds);
    for (const id of ids) {
      const target = orders.find((o) => o.id === id);
      await rememberIgnoredFiles([target?.resiFile, target?.desainFile, target?.mockupFile]);
      if (target?.resiFile) await deleteFileBlob(target.resiFile.id);
      if (target?.desainFile) await deleteFileBlob(target.desainFile.id);
      if (target?.mockupFile) await deleteFileBlob(target.mockupFile.id);
      await deleteOrderById(id);
    }
    setOrders((prev) => prev.filter((o) => !selectedIds.has(o.id)));
    setSelectedIds(new Set());
    notify(`${ids.length} pesanan dihapus.`);
  };

  const handleBulkMarkPrinted = async () => {
    const now = new Date().toISOString();
    const nextOrders = orders.map((o) =>
      selectedIds.has(o.id) ? { ...o, printedResi: true, updatedAt: now } : o
    );
    for (const o of nextOrders) {
      if (selectedIds.has(o.id)) await saveOrder(o);
    }
    setOrders(nextOrders);
    notify(`${selectedIds.size} pesanan ditandai sudah diprint.`);
  };

  const handlePrintSingleAsset = async (order: OrderRecord, role: AssetRole) => {
    const ref = role === 'resi' ? order.resiFile : role === 'desain' ? order.desainFile : order.mockupFile;
    if (!ref?.previewDataUrl) {
      notify(`Preview file ${role} belum tersedia.`);
      return;
    }

    const updated: OrderRecord = {
      ...order,
      printedResi: role === 'resi' ? true : order.printedResi,
      printedDesain: role === 'desain' ? true : order.printedDesain,
      printedMockup: role === 'mockup' ? true : order.printedMockup,
      updatedAt: new Date().toISOString(),
    };
    await saveOrder(updated);
    setOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));

    executePrint({
      kind: 'single_asset',
      title: `${role.toUpperCase()} · ${order.penerima}`,
      subtitle: `${order.noPesanan} · ${order.noResi}`,
      imageUrl: ref.previewDataUrl,
    });
  };

  const handlePrintOrderBundle = async (order: OrderRecord) => {
    const hasAny =
      order.resiFile?.previewDataUrl ||
      order.desainFile?.previewDataUrl ||
      order.mockupFile?.previewDataUrl;
    if (!hasAny) {
      notify('Belum ada dokumen dengan preview untuk dicetak.');
      return;
    }

    const updated: OrderRecord = {
      ...order,
      printedResi: Boolean(order.resiFile),
      printedDesain: Boolean(order.desainFile),
      printedMockup: Boolean(order.mockupFile),
      updatedAt: new Date().toISOString(),
    };
    await saveOrder(updated);
    setOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));

    executePrint({ kind: 'order_bundle', order });
  };

  const handleTriggerPrintA4 = async (
    orderedList: OrderRecord[],
    options: { showCutLines: boolean; marginMm: number; gapMm: number }
  ) => {
    const printedIds = new Set(orderedList.map((o) => o.id));
    const now = new Date().toISOString();
    const nextOrders = orders.map((o) =>
      printedIds.has(o.id) ? { ...o, printedResi: true, updatedAt: now } : o
    );
    for (const o of nextOrders) {
      if (printedIds.has(o.id)) await saveOrder(o);
    }
    setOrders(nextOrders);

    executePrint({
      kind: 'a4_grid',
      orders: orderedList,
      ...options,
    });
  };

  const handleQuickLaunchPrintA4 = () => {
    if (selectedIds.size === 0) {
      handleSelectUnprintedFour();
    }
    setActiveTab('print_a4');
  };

  // Local folder actions
  const handlePickDirectory = async () => {
    const handle = await pickLocalDirectory();
    setDirHandle(handle);
    setSavedFolderName(handle.name);
    await setMetaValue('local_dir_handle', handle);
    const res = await syncFromDirectoryHandle(handle, ordersRef.current);
    setOrders(res.orders);
    setLastSyncSummary(res.summary);
    await setMetaValue('last_sync_summary', res.summary);
    lastAutoSyncRef.current = Date.now();
    notify(`Folder "${handle.name}" terhubung & disinkronkan.`);
  };

  const handleReconnectAndSync = async () => {
    if (!dirHandle) return;
    const res = await syncFromDirectoryHandle(dirHandle, ordersRef.current);
    setOrders(res.orders);
    setLastSyncSummary(res.summary);
    await setMetaValue('last_sync_summary', res.summary);
    lastAutoSyncRef.current = Date.now();
    notify(`Sinkronisasi folder "${dirHandle.name}" selesai.`);
  };

  const handleFallbackDirectoryInput = async (files: FileList) => {
    const res = await syncFromFileList(files, ordersRef.current);
    setOrders(res.orders);
    setSavedFolderName(res.summary.folderName);
    setLastSyncSummary(res.summary);
    await setMetaValue('last_sync_summary', res.summary);
    notify(`${res.summary.matchedAssets} berkas dibaca dari folder "${res.summary.folderName}".`);
  };

  const handleExportAllToConnectedFolder = async () => {
    if (!dirHandle) return;
    const res = await exportAllToLocalFolder(dirHandle, ordersRef.current);
    setOrders(res.orders);
    notify(
      res.written > 0
        ? `${res.written} file ditulis ke folder "${dirHandle.name}" (file yang sudah ada tidak digandakan).`
        : `Folder "${dirHandle.name}" sudah berisi semua file, tidak ada yang digandakan.`
    );
  };

  const handleReloadSamples = async () => {
    await setMetaValue('initial_seed_done', false);
    const existing = await getAllOrders();
    for (const o of existing) {
      await deleteOrderById(o.id);
    }
    const fresh = await createSampleOrders();
    setOrders(fresh);
    if (fresh.length > 0) setActiveOrderId(fresh[0].id);
    notify('4 pesanan contoh Totetales berhasil dimuat ulang.');
  };

  return (
    <>
      <div className="no-print min-h-screen bg-[#ECECF6] py-3 px-2 sm:py-5 sm:px-5">
        <div className="max-w-[1400px] mx-auto rounded-[26px] border-2 border-[#121316] bg-white shadow-sm overflow-hidden">
          <TopNav
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            onOpenAddModal={() => setShowAddModal(true)}
            selectedCount={selectedIds.size}
            connectedFolderName={savedFolderName}
          />

          <main className="p-5 sm:p-7 flex flex-col gap-6">
            {/* Greeting + 4 Soft Pastel Summary Cards matching visual reference */}
            <section className="flex flex-col xl:flex-row xl:items-center justify-between gap-5">
              <div className="max-w-xl">
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#121316]">
                  Halo, Totetales Studio
                </h1>
                <p className="text-sm text-zinc-500 mt-1">
                  Kelola resi Shopee, desain sablon, mockup totebag, dan cetak gabungan A4 4-in-1 langsung dari penyimpanan lokal Anda.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
                <div className="rounded-2xl bg-[#FDF4E7] border border-zinc-900/10 px-4 py-3 min-w-[130px]">
                  <div className="flex items-center justify-between gap-2 text-amber-800">
                    <span className="font-display text-xl font-extrabold text-zinc-900 tabular-nums">
                      {stats.total}
                    </span>
                    <Package className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </div>
                  <p className="text-xs text-zinc-600 mt-0.5">Total Pesanan</p>
                </div>

                <div className="rounded-2xl bg-[#F4F1FE] border border-zinc-900/10 px-4 py-3 min-w-[130px]">
                  <div className="flex items-center justify-between gap-2 text-[#5F4EE1]">
                    <span className="font-display text-xl font-extrabold text-zinc-900 tabular-nums">
                      {stats.unprinted}
                    </span>
                    <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </div>
                  <p className="text-xs text-zinc-600 mt-0.5">Siap Print Resi</p>
                </div>

                <div className="rounded-2xl bg-[#EEF8F1] border border-zinc-900/10 px-4 py-3 min-w-[130px]">
                  <div className="flex items-center justify-between gap-2 text-emerald-700">
                    <span className="font-display text-xl font-extrabold text-zinc-900 tabular-nums">
                      {stats.complete}
                    </span>
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </div>
                  <p className="text-xs text-zinc-600 mt-0.5">Berkas Lengkap</p>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('local_folder')}
                  className="rounded-2xl bg-[#F7FBD4] hover:bg-[#eff6ba] border border-zinc-900/10 px-4 py-3 min-w-[130px] text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-zinc-900">
                    <span className="font-display text-sm font-extrabold truncate max-w-[95px]">
                      {savedFolderName || 'IndexedDB'}
                    </span>
                    <FolderCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </div>
                  <p className="text-xs text-zinc-600 mt-1.5">Folder Lokal</p>
                </button>
              </div>
            </section>

            {/* Active Workspace View */}
            {loading ? (
              <div className="py-16 text-center text-sm text-zinc-500">
                Memuat data pesanan lokal...
              </div>
            ) : activeTab === 'orders' ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7">
                  <OrderList
                    orders={filteredOrders}
                    totalCount={orders.length}
                    activeOrderId={activeOrderId}
                    selectedIds={selectedIds}
                    searchQuery={searchQuery}
                    sortBy={sortBy}
                    completeness={completeness}
                    dateFrom={dateFrom}
                    dateTo={dateTo}
                    onSearchChange={setSearchQuery}
                    onSortChange={setSortBy}
                    onCompletenessChange={setCompleteness}
                    onDateFromChange={setDateFrom}
                    onDateToChange={setDateTo}
                    onSelectOrder={setActiveOrderId}
                    onToggleChecked={handleToggleChecked}
                    onSelectTopFour={handleSelectTopFour}
                    onSelectAllFiltered={handleSelectAllFiltered}
                    onClearSelection={() => setSelectedIds(new Set())}
                    onBulkPrintA4={() => setActiveTab('print_a4')}
                    onBulkMarkPrinted={handleBulkMarkPrinted}
                    onBulkDelete={handleBulkDelete}
                    onOpenAddModal={() => setShowAddModal(true)}
                  />
                </div>

                <div className="lg:col-span-5 lg:sticky lg:top-5">
                  <OrderInspector
                    order={activeOrder}
                    onUploadAsset={handleUploadAsset}
                    onDeleteAsset={handleDeleteAsset}
                    onPrintSingleAsset={handlePrintSingleAsset}
                    onPrintOrderBundle={handlePrintOrderBundle}
                    onOpenLightbox={(title, imageUrl, _mime, fileId) =>
                      setLightbox({ title, imageUrl, fileId })
                    }
                    onUpdateOrderNotes={handleUpdateNotes}
                    onEditBatasKirim={handleEditBatasKirim}
                    onRestoreResi={handleRestoreResi}
                    onDeleteOrder={handleDeleteOrder}
                    onQuickLaunchPrintA4={handleQuickLaunchPrintA4}
                  />
                </div>
              </div>
            ) : activeTab === 'print_a4' ? (
              <PrintA4Studio
                allOrders={orders}
                selectedIds={selectedIds}
                onToggleSelected={handleToggleChecked}
                onSelectFirstFour={handleSelectTopFour}
                onSelectUnprintedFour={handleSelectUnprintedFour}
                onClearSelection={() => setSelectedIds(new Set())}
                onTriggerPrintA4={handleTriggerPrintA4}
              />
            ) : (
              <LocalFolderPanel
                orders={orders}
                connectedFolderName={savedFolderName}
                hasSavedHandle={Boolean(dirHandle)}
                lastSyncSummary={lastSyncSummary}
                onPickDirectory={handlePickDirectory}
                onReconnectAndSync={handleReconnectAndSync}
                onFallbackDirectoryInput={handleFallbackDirectoryInput}
                onExportAllToConnectedFolder={handleExportAllToConnectedFolder}
                onReloadSamples={handleReloadSamples}
              />
            )}
          </main>
        </div>

        {/* Toast Notification */}
        {toastMsg && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-50 bg-[#121316] text-white text-xs font-medium px-4 py-3 rounded-xl shadow-lg border border-zinc-700"
          >
            {toastMsg}
          </div>
        )}
      </div>

      {showAddModal && (
        <UploadOrderModal
          onClose={() => setShowAddModal(false)}
          onCreateOrder={handleCreateOrder}
        />
      )}

      {lightbox && (
        <LightboxModal
          title={lightbox.title}
          imageUrl={lightbox.imageUrl}
          fileId={lightbox.fileId}
          onClose={() => setLightbox(null)}
        />
      )}

      <PrintRenderLayer job={printJob} />
    </>
  );
}
