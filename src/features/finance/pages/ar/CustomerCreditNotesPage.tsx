import { CustomerReceivablesWorkspace } from './CustomerReceivablesWorkspace';

export function CustomerCreditNotesPage({
  hideTopSwitcher = false,
}: { hideTopSwitcher?: boolean } = {}) {
  return (
    <CustomerReceivablesWorkspace mode="credit" embedded={hideTopSwitcher} />
  );
}
