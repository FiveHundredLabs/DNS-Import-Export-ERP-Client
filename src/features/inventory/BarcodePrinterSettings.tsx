import { useState } from 'react';
import { connectPrinter, stickerImage } from '../../services/barcodeBridge';
import { printerService } from '../../services/PrinterService';
import { Button } from '../../components/ui/button';

export default function BarcodePrinterSettings() {
  const [queues, setQueues] = useState<string[]>([]);
  const [queue, setQueue] = useState('');
  const [size, setSize] = useState('50x30');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function run(action: 'list' | 'test' | 'save' = 'list') {
    setBusy(true);
    try {
      const callPrinter = await connectPrinter(true);
      const [width,height] = size.split('x').map(Number);
      const profile = { queue,width,height };
      if (action === 'save') {
        await callPrinter('save',profile);
        setMessage('Printer and sticker size saved for this workstation.');
      } else if (action === 'test') {
        const result = await callPrinter('test', profile, await stickerImage(printerService.buildBarcodeStickerHtml([{ productName:'Printer test',sku:'TEST',unitBarcode:'TEST-123456' }])));
        if (!result.queued) throw Error('The driver did not acknowledge this job.');
        setMessage('Test label queued. Scan the printed label to confirm TEST-123456.');
      } else {
        const reply = await callPrinter('list');
        const found = reply.queues ?? [];
        if (reply.profile) setSize(reply.profile.width + 'x' + reply.profile.height);
        setQueues(found);
        setQueue(current => reply.profile?.queue && found.includes(reply.profile.queue) ? reply.profile.queue : found.includes(current) ? current : '');
        setMessage(found.length ? '' : 'Windows has no installed printer queues.');
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Printer operation failed.'); }
    finally { setBusy(false); }
  }
  return <main className="mx-auto max-w-2xl space-y-5 p-6">
    <header><p className="text-sm text-slate-500">Settings</p><h1 className="text-2xl font-semibold">Barcode Printer Configuration</h1></header>
    <section className="space-y-4 rounded-xl border bg-white p-5">
      <label className="block text-sm font-medium">Windows printer
        <select className="mt-2 block w-full rounded-md border p-2" value={queue} disabled={busy} onChange={e => setQueue(e.target.value)}>
          <option value="">Select a printer</option>{queues.map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
      <label className="block text-sm font-medium">Sticker size<select className="mt-2 block w-full rounded-md border p-2" value={size} disabled={busy} onChange={e => setSize(e.target.value)}>{['50x25','50x30','40x30','100x50'].map(value => <option key={value} value={value}>{value.replace('x',' × ')} mm</option>)}</select></label>
      <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => void run()}>Refresh printers</Button>
      <Button disabled={busy || !queue} onClick={() => void run('test')}>Print test label</Button><Button disabled={busy || !queue} onClick={() => void run('save')}>Save</Button></div>
      <p role="status" className="text-sm">{busy ? 'Contacting printer…' : message}</p>
    </section>
  </main>;
}