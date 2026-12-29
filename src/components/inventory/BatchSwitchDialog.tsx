import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { productsApi } from '../../api/products/products.api';
import { extractErrorMessage } from '../../api/client';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';

interface BatchSwitchDialogProps {
  productId: string;
  fromBatchId: string;
  maxQuantity: number;
  description: string;
  onClose: () => void;
  onSwitch: (payload: { toBatchId: string; quantity: number; reason: string }) => Promise<unknown>;
}

export function BatchSwitchDialog({ productId, fromBatchId, maxQuantity, description, onClose, onSwitch }: BatchSwitchDialogProps) {
  const [toBatchId, setToBatchId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');
  const batches = useQuery({
    queryKey: ['batch-switch-choices', productId],
    queryFn: ({ signal }) => productsApi.getOrderableBatches(productId, signal),
    staleTime: 0,
  });
  const choices = batches.data?.batches.filter(batch => batch.id !== fromBatchId) ?? [];
  const selected = choices.find(batch => batch.id === toBatchId);
  const count = Number(quantity);
  const valid = selected && Number.isInteger(count) && count >= 1 &&
    count <= Math.min(maxQuantity, selected.availableQuantity) && reason.trim().length > 0;
  const change = useMutation({ mutationFn: onSwitch, onSuccess: onClose });

  return (
    <Dialog open onOpenChange={open => { if (!open && !change.isPending) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Switch reserved batch</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={event => {
          event.preventDefault();
          if (valid && !change.isPending) change.mutate({ toBatchId, quantity: count, reason: reason.trim() });
        }} className="space-y-4">
          <label className="block space-y-1 text-sm">
            <span>New batch</span>
            <select value={toBatchId} onChange={event => setToBatchId(event.target.value)} className="block w-full rounded-md border p-2">
              <option value="">{batches.isPending ? 'Loading batches…' : 'Select a batch'}</option>
              {choices.map(batch => <option key={batch.id} value={batch.id}>{batch.batchNumber} · {batch.availableQuantity} available</option>)}
            </select>
          </label>
          {batches.isError && <p role="alert">Could not load batches. <button type="button" className="underline" onClick={() => void batches.refetch()}>Retry</button></p>}
          {batches.isSuccess && choices.length === 0 && <p>No other active batch has available stock.</p>}
          {maxQuantity > 1 && <label className="block space-y-1 text-sm">
            <span>Quantity to switch</span>
            <Input type="number" min={1} max={Math.min(maxQuantity, selected?.availableQuantity ?? maxQuantity)} value={quantity} onChange={event => setQuantity(event.target.value)} />
          </label>}
          <label className="block space-y-1 text-sm">
            <span>Reason</span>
            <Textarea value={reason} maxLength={500} onChange={event => setReason(event.target.value)} />
          </label>
          {change.isError && <p className="text-sm text-rose-700" role="alert">{extractErrorMessage(change.error, 'Could not switch the reservation.')}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={change.isPending} onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!valid || change.isPending}>{change.isPending ? 'Switching…' : 'Switch batch'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
