import { apiClient } from '../api/client';
export interface PrinterProfile { queue: string; width: number; height: number }
interface Reply { profile?: PrinterProfile; queues?: string[]; queued?: boolean; error?: string }
interface Runtime {
  sendMessage(id: string, request: object, callback: (reply?: Reply) => void): void;
  lastError?: { message?: string };
}

export async function connectPrinter(configuration: boolean) {
  const runtime = (window as Window & { chrome?: { runtime?: Runtime } }).chrome?.runtime;
  const configuredId = /Edg\//.test(navigator.userAgent) ? import.meta.env.VITE_BARCODE_EDGE_ID : import.meta.env.VITE_BARCODE_CHROME_ID;
  const id = configuredId || 'geehhggiefoholpnfahlfehejkkgdcgc';
  if (!runtime || !/^[a-p]{32}$/.test(id ?? '')) throw Error('Enable the ERP barcode extension in this browser and configure its extension ID.');
  const access = await apiClient.get('/inventory/barcode-printer/' + (configuration ? 'access' : 'print-access'));
  if (!access.data?.data?.allowed) throw Error('Printer configuration access denied.');
  const authorization = access.config.headers.Authorization;
  return (operation: 'list' | 'save' | 'print' | 'test', profile?: PrinterProfile, image?: string) => new Promise<Reply>((resolve, reject) => {
    runtime.sendMessage(id, { operation, ...profile, image, authorization }, reply => {
      const runtimeError = runtime.lastError?.message;
      const error = runtimeError?.includes('Receiving end does not exist')
        ? 'The DNS ERP barcode extension is not installed or enabled in this browser. Install/enable it, then refresh this page.'
        : runtimeError || reply?.error;
      if (error || !reply) reject(Error(error || 'The Windows print helper could not be reached.'));
      else resolve(reply);
    });
  });
}

export async function stickerImage(html: string) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;left:-10000px;width:240px;height:150px;border:0';
  const ready = new Promise<void>(resolve => { frame.onload = () => resolve(); });
  frame.srcdoc = html;
  document.body.append(frame);
  try {
    await ready;
    const label = frame.contentDocument?.querySelector<HTMLElement>('.sticker-label');
    if (!label) throw Error('Test sticker could not be rendered.');
    const { default: capture } = await import('html2canvas');
    return (await capture(label, { scale: 4, logging: false })).toDataURL('image/png').split(',')[1];
  } finally { frame.remove(); }
}
