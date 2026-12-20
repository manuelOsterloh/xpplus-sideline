import { exportReceipt, readReceipt, RECEIPT_KEY, type ExportReceipt } from "#shared/backup-receipt";

export function useBackupReceipt() {
  const last = shallowRef<ExportReceipt | null>(null);
  function refresh() {
    try { last.value = readReceipt(localStorage.getItem(RECEIPT_KEY)); } catch { /* Optional metadata. */ }
  }
  function storage(event: StorageEvent) {
    if (!event.key || event.key === RECEIPT_KEY) refresh();
  }
  onMounted(() => {
    refresh();
    window.addEventListener("storage", storage);
  });
  onBeforeUnmount(() => window.removeEventListener("storage", storage));

  let sequence = 0;
  async function remember(content: string, started: Date) {
    const current = ++sequence;
    const receipt = await exportReceipt(content, started.getTime());
    if (sequence !== current || (last.value && last.value.at > receipt.at)) return;
    last.value = receipt;
    try {
      localStorage.setItem(RECEIPT_KEY, JSON.stringify(receipt));
    } catch { /* A full device can still download the game. */ }
  }
  return { last, remember };
}
