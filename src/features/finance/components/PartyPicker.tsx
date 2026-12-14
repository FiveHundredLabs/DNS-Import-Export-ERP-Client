import { useId, useState, type KeyboardEvent } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { Input } from '../../../components/ui/input';
import { useCustomer, useCustomers } from '../../../api/customers/customers.hooks';
import { useSupplier, useSuppliers } from '../../../api/suppliers/suppliers.hooks';
import { useDebounce } from '../../../hooks/useDebounce';

type Party = { id: string; name: string; code?: string };

type PickerProps = {
  label: string;
  selected?: Party;
  search: string;
  onSearch: (value: string) => void;
  onSelect: (party: Party) => void;
  options: Party[];
  loading: boolean;
  failed: boolean;
  allowOutside?: boolean;
  placeholder?: string;
  emptyMessage?: string;
  errorMessage?: string;
};

export function PartyPicker({ label, selected, search, onSearch, onSelect, options, loading, failed, allowOutside, placeholder, emptyMessage = 'No matching records.', errorMessage }: PickerProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(-1);
  const text = selected?.name ?? search;
  const outside: Party | undefined = allowOutside && search.trim() && !options.some((party) => party.name.toLowerCase() === search.trim().toLowerCase())
    ? { id: '', name: search.trim() } : undefined;
  const results = [...(loading ? [] : options), ...(outside ? [outside] : [])];
  const active = open ? results[index] : undefined;

  function choose(party: Party) {
    onSelect(party);
    setOpen(false);
    setIndex(-1);
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'Escape' && open) {
      event.stopPropagation();
      setOpen(false);
      setIndex(-1);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const next = event.key === 'ArrowDown' ? index + 1 : index < 0 ? results.length - 1 : index - 1;
      const target = Math.min(Math.max(next, 0), results.length - 1);
      setIndex(target);
      requestAnimationFrame(() => document.getElementById(`${id}-option-${target}`)?.scrollIntoView?.({ block: 'nearest' }));
    } else if (event.key === 'Enter' && open) {
      event.preventDefault();
      if (active) choose(active);
    }
  }

  return (
    <div className="relative min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input id={id} role="combobox" aria-autocomplete="list" aria-expanded={open}
          aria-controls={open ? `${id}-list` : undefined}
          aria-activedescendant={active ? `${id}-option-${index}` : undefined}
          autoComplete="off" className="pl-9 pr-8" maxLength={150} value={text}
          placeholder={placeholder ?? (allowOutside ? 'Search or enter a name' : 'Search by name or code')}
          onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
          onBlur={() => { setOpen(false); setIndex(-1); }} onKeyDown={handleKey}
          onChange={(event) => { onSearch(event.target.value); setOpen(true); setIndex(-1); }} />
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      </div>
      {open && (
        <div className="absolute inset-x-0 top-full z-30 mt-1 rounded-lg border bg-white p-1 shadow-lg">
          {loading && <p className="px-2 py-2 text-xs text-muted-foreground" role="status">Searching…</p>}
          {!loading && failed && <p className="px-2 py-2 text-xs text-destructive" role="status">{errorMessage ?? (allowOutside ? 'Directory unavailable. You can still enter the name.' : 'Directory unavailable. Type to retry.')}</p>}
          {!loading && !failed && results.length === 0 && <p className="px-2 py-2 text-xs text-muted-foreground" role="status">{emptyMessage}</p>}
          <ul id={`${id}-list`} role="listbox" aria-label={label} className="max-h-56 overflow-auto">
            {results.map((party, i) => (
              <li id={`${id}-option-${i}`} key={party.id || 'outside'} role="option" aria-selected={i === index}
                className={`cursor-pointer rounded px-2 py-2 text-sm hover:bg-primary-light ${i === index ? 'bg-primary-light' : ''}`}
                onMouseDown={(event) => event.preventDefault()} onClick={() => choose(party)}>
                {party.id ? party.name : `Use “${party.name}”`}{party.code && <span className="ml-2 text-xs text-muted-foreground">{party.code}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

type DirectoryProps = {
  label: string;
  id?: string;
  onChange: (id: string, name: string) => void;
  allowOutside?: boolean;
};

export function SupplierPartyPicker(props: DirectoryProps) {
  const [search, setSearch] = useState('');
  const query = useDebounce(search.trim(), 220);
  const suppliers = useSuppliers({ search: query || undefined, status: 'ACTIVE', limit: 20 });
  const selected = useSupplier(props.id || undefined);
  return <PartyPicker {...props} search={search} selected={selected.data && { id: selected.data.id, name: selected.data.name }}
    loading={suppliers.isPending || query !== search.trim() || suppliers.isPlaceholderData} failed={suppliers.isError}
    options={(suppliers.data?.data ?? []).map((supplier) => ({ id: supplier.id, name: supplier.name, code: supplier.supplierCode ?? undefined }))}
    onSearch={(value) => { setSearch(value); props.onChange('', value); }}
    onSelect={(party) => { setSearch(party.name); props.onChange(party.id, party.name); }} />;
}

export function CustomerPartyPicker(props: DirectoryProps) {
  const [search, setSearch] = useState('');
  const query = useDebounce(search.trim(), 220);
  const customers = useCustomers({ pageSize: 20, search: query || undefined });
  const selected = useCustomer(props.id || '');
  return <PartyPicker {...props} search={search} selected={selected.data && { id: selected.data.id, name: selected.data.displayName || selected.data.companyName }}
    loading={customers.isPending || query !== search.trim() || customers.isPlaceholderData} failed={customers.isError}
    options={(customers.data?.data ?? []).map((customer) => ({ id: customer.id, name: customer.displayName || customer.companyName, code: customer.customerCode ?? undefined }))}
    onSearch={(value) => { setSearch(value); props.onChange('', value); }}
    onSelect={(party) => { setSearch(party.name); props.onChange(party.id, party.name); }} />;
}

export function VoucherPartyPicker({ label, onChange }: { label: string; onChange: (name: string) => void }) {
  const [search, setSearch] = useState('');
  const query = useDebounce(search.trim(), 220);
  const suppliers = useSuppliers({ search: query || undefined, status: 'ACTIVE', limit: 10 });
  const customers = useCustomers({ pageSize: 10, search: query || undefined });
  const options = [
    ...(customers.data?.data ?? []).map((customer) => ({
      id: `customer-${customer.id}`,
      name: customer.displayName || customer.companyName,
      code: ['Customer', customer.customerCode].filter(Boolean).join(' · '),
    })),
    ...(suppliers.data?.data ?? []).map((supplier) => ({
      id: `supplier-${supplier.id}`,
      name: supplier.name,
      code: ['Supplier', supplier.supplierCode].filter(Boolean).join(' · '),
    })),
  ];
  function setName(name: string) {
    setSearch(name);
    onChange(name);
  }
  return <PartyPicker label={label} search={search} allowOutside options={options}
    loading={query !== search.trim() || customers.isPending || suppliers.isPending ||
      customers.isPlaceholderData || suppliers.isPlaceholderData}
    failed={suppliers.isError && customers.isError}
    onSearch={setName} onSelect={(party) => setName(party.name)} />;
}
