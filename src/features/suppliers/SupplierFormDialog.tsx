import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/dialog';
import { Input } from '../../components/ui/input';
import { Button } from '../../components/ui/button';
import { submitFormOnCtrlEnter } from '../../hooks/useKeyboardShortcuts';
import type { CreateSupplierPayload, Supplier } from '../../api/suppliers/suppliers.types';
import { extractErrorMessage } from '../../api/client';
import {
  INTERNATIONAL_PHONE_ERROR_MESSAGE,
  isValidInternationalPhone,
} from '../../utils/phoneValidation';
import { cn } from '../../utils/cn';

const supplierFormSchema = z.object({
  supplierCode: z.string().trim().max(50, 'Supplier code must be 50 characters or fewer.'),
  name: z
    .string()
    .trim()
    .min(1, 'Supplier name is required.')
    .max(255, 'Supplier name must be 255 characters or fewer.'),
  contactPerson: z
    .string()
    .trim()
    .min(1, 'Contact person name is required.')
    .max(255, 'Contact person must be 255 characters or fewer.'),
  email: z
    .string()
    .trim()
    .max(255, 'Email must be 255 characters or fewer.')
    .refine(
      (value) => value === '' || z.string().email().safeParse(value).success,
      'Enter a valid email address.',
    ),
  phone: z
    .string()
    .trim()
    .min(1, 'Primary phone number is required.')
    .max(50, 'Primary phone must be 50 characters or fewer.')
    .refine((value) => isValidInternationalPhone(value), INTERNATIONAL_PHONE_ERROR_MESSAGE),
  whatsappNumber: z
    .string()
    .trim()
    .max(50, 'WhatsApp number must be 50 characters or fewer.')
    .refine(
      (value) => value === '' || isValidInternationalPhone(value),
      'Enter a valid international WhatsApp number (7 to 15 digits, e.g., +94 77 123 4567 or +44 7911 123456).',
    ),
  address: z
    .string()
    .trim()
    .min(1, 'Address is required.')
    .max(1000, 'Address must be 1,000 characters or fewer.'),
  city: z
    .string()
    .trim()
    .min(1, 'City is required.')
    .max(100, 'City must be 100 characters or fewer.'),
  country: z
    .string()
    .trim()
    .min(1, 'Country is required.')
    .max(100, 'Country must be 100 characters or fewer.'),
  taxNumber: z.string().trim().max(50, 'TIN must be 50 characters or fewer.'),
  vatNumber: z.string().trim().max(50, 'VAT number must be 50 characters or fewer.'),
  paymentTerms: z.string().trim().max(100, 'Payment terms must be 100 characters or fewer.'),
  bankName: z.string().trim().max(100, 'Bank name must be 100 characters or fewer.'),
  bankBranch: z.string().trim().max(100, 'Bank branch must be 100 characters or fewer.'),
  bankAccountNo: z.string().trim().max(50, 'Account number must be 50 characters or fewer.'),
  bankSwiftCode: z.string().trim().max(50, 'SWIFT/BIC code must be 50 characters or fewer.'),
  status: z.enum(['ACTIVE', 'INACTIVE']),
});

type SupplierFormValues = z.infer<typeof supplierFormSchema>;

interface SupplierFormDialogProps {
  open: boolean;
  supplier?: Supplier | null;
  onOpenChange: (open: boolean) => void;
  onSave: (payload: CreateSupplierPayload) => Promise<void>;
}

interface FieldProps {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
}

function Field({ id, label, required = false, hint, error, children }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-medium text-slate-700">
        {label}
        {required && (
          <span className="ml-0.5 font-semibold text-rose-600" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {hint && !error && <p className="text-[11px] text-slate-500">{hint}</p>}
      {error && (
        <p id={id + '-error'} className="text-xs font-medium text-rose-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

const emptyForm: SupplierFormValues = {
  supplierCode: '',
  name: '',
  contactPerson: '',
  email: '',
  phone: '',
  whatsappNumber: '',
  address: '',
  city: '',
  country: '',
  taxNumber: '',
  vatNumber: '',
  paymentTerms: '',
  bankName: '',
  bankBranch: '',
  bankAccountNo: '',
  bankSwiftCode: '',
  status: 'ACTIVE',
};

function optionalValue(value: string, editing: boolean): string | null | undefined {
  const normalized = value.trim();
  return normalized || (editing ? null : undefined);
}

export function SupplierFormDialog({
  open,
  supplier,
  onOpenChange,
  onSave,
}: SupplierFormDialogProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SupplierFormValues>({
    resolver: zodResolver(supplierFormSchema),
    defaultValues: emptyForm,
  });

  useEffect(() => {
    setServerError(null);
    reset(
      supplier
        ? {
            supplierCode: supplier.supplierCode ?? '',
            name: supplier.name,
            contactPerson: supplier.contactPerson ?? '',
            email: supplier.email ?? '',
            phone: supplier.phone ?? '',
            whatsappNumber: supplier.whatsappNumber ?? '',
            address: supplier.address ?? '',
            city: supplier.city ?? '',
            country: supplier.country ?? '',
            taxNumber: supplier.taxNumber ?? '',
            vatNumber: supplier.vatNumber ?? '',
            paymentTerms: supplier.paymentTerms ?? '',
            bankName: supplier.bankName ?? '',
            bankBranch: supplier.bankBranch ?? '',
            bankAccountNo: supplier.bankAccountNo ?? '',
            bankSwiftCode: supplier.bankSwiftCode ?? '',
            status: supplier.status,
          }
        : emptyForm,
    );
  }, [supplier, open, reset]);

  const submit = handleSubmit(async (values) => {
    setServerError(null);
    const editing = Boolean(supplier);
    const email = optionalValue(values.email, editing);
    const payload: CreateSupplierPayload = {
      supplierCode: optionalValue(values.supplierCode, editing),
      name: values.name.trim(),
      contactPerson: values.contactPerson.trim(),
      email: email === null ? null : email?.toLowerCase(),
      phone: values.phone.trim(),
      whatsappNumber: optionalValue(values.whatsappNumber, editing),
      address: values.address.trim(),
      city: values.city.trim(),
      country: values.country.trim(),
      taxNumber: optionalValue(values.taxNumber, editing),
      vatNumber: optionalValue(values.vatNumber, editing),
      paymentTerms: optionalValue(values.paymentTerms, editing),
      bankName: optionalValue(values.bankName, editing),
      bankBranch: optionalValue(values.bankBranch, editing),
      bankAccountNo: optionalValue(values.bankAccountNo, editing),
      bankSwiftCode: optionalValue(values.bankSwiftCode, editing),
      status: values.status,
    };

    try {
      await onSave(payload);
      onOpenChange(false);
    } catch (error) {
      setServerError(extractErrorMessage(error, 'Could not save supplier.'));
    }
  });

  const textInput = (
    id: string,
    fieldName: keyof SupplierFormValues,
    error?: string,
    options?: {
      type?: 'text' | 'tel' | 'email';
      placeholder?: string;
      required?: boolean;
    },
  ) => (
    <Input
      id={id}
      type={options?.type ?? 'text'}
      placeholder={options?.placeholder}
      {...register(fieldName)}
      className={error ? 'border-rose-500 focus-visible:ring-rose-500/20' : undefined}
      aria-required={options?.required || undefined}
      aria-invalid={Boolean(error)}
      aria-describedby={error ? id + '-error' : undefined}
    />
  );

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !isSubmitting && onOpenChange(nextOpen)} size="2xl">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{supplier ? 'Edit supplier' : 'Create supplier'}</DialogTitle>
          <DialogDescription>
            Maintain supplier contacts, address details, tax registrations, payment terms, and bank details.{' '}
            <span className="text-slate-600">
              Fields marked with <span className="font-semibold text-rose-600">*</span> are required.
            </span>
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} onKeyDown={submitFormOnCtrlEnter} noValidate className="space-y-5">
          {serverError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">
              {serverError}
            </div>
          )}

          <section aria-labelledby="supplier-general-heading" className="space-y-3">
            <h3 id="supplier-general-heading" className="text-sm font-semibold text-slate-900">
              Business &amp; contact details
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="supplier-name" label="Supplier name" required error={errors.name?.message}>
                {textInput('supplier-name', 'name', errors.name?.message, {
                  required: true,
                  placeholder: 'e.g., Apex Industrial Supplies',
                })}
              </Field>
              <Field id="supplier-code" label="Supplier code" error={errors.supplierCode?.message}>
                {textInput('supplier-code', 'supplierCode', errors.supplierCode?.message, {
                  placeholder: 'e.g., SUP-001',
                })}
              </Field>
              <Field
                id="supplier-contact"
                label="Contact person"
                required
                error={errors.contactPerson?.message}
              >
                {textInput('supplier-contact', 'contactPerson', errors.contactPerson?.message, {
                  required: true,
                  placeholder: 'e.g., Jane Doe',
                })}
              </Field>
              <Field
                id="supplier-phone"
                label="Primary phone"
                required
                error={errors.phone?.message}
              >
                {textInput('supplier-phone', 'phone', errors.phone?.message, {
                  type: 'tel',
                  required: true,
                  placeholder: '+94 11 234 5678 or +44 20 7946 0958',
                })}
              </Field>
              <Field
                id="supplier-whatsapp"
                label="WhatsApp number"
                hint="Include country code for international suppliers (used for Purchase Order sharing)."
                error={errors.whatsappNumber?.message}
              >
                {textInput('supplier-whatsapp', 'whatsappNumber', errors.whatsappNumber?.message, {
                  type: 'tel',
                  placeholder: '+94 77 123 4567 or +44 7911 123456',
                })}
              </Field>
              <Field id="supplier-email" label="Email address" error={errors.email?.message}>
                {textInput('supplier-email', 'email', errors.email?.message, {
                  type: 'email',
                  placeholder: 'orders@supplier.com',
                })}
              </Field>
              <Field id="supplier-payment-terms" label="Payment terms" error={errors.paymentTerms?.message}>
                {textInput('supplier-payment-terms', 'paymentTerms', errors.paymentTerms?.message, {
                  placeholder: 'e.g., Net 30',
                })}
              </Field>
              <Field id="supplier-tin" label="Tax identification number" error={errors.taxNumber?.message}>
                {textInput('supplier-tin', 'taxNumber', errors.taxNumber?.message)}
              </Field>
              <Field id="supplier-vat" label="VAT registration number" error={errors.vatNumber?.message}>
                {textInput('supplier-vat', 'vatNumber', errors.vatNumber?.message)}
              </Field>
              <Field id="supplier-status" label="Status">
                <select
                  id="supplier-status"
                  {...register('status')}
                  className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </Field>
            </div>
          </section>

          <section aria-labelledby="supplier-address-heading" className="space-y-3 border-t border-slate-100 pt-4">
            <h3 id="supplier-address-heading" className="text-sm font-semibold text-slate-900">
              Address details
            </h3>
            <Field
              id="supplier-address"
              label="Address"
              required
              error={errors.address?.message}
            >
              <textarea
                id="supplier-address"
                {...register('address')}
                rows={2}
                placeholder="Street address, building, industrial park, or postal line"
                aria-required="true"
                aria-invalid={Boolean(errors.address)}
                aria-describedby={errors.address ? 'supplier-address-error' : undefined}
                className={cn(
                  'w-full rounded-md border bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20',
                  errors.address ? 'border-rose-500 focus-visible:ring-rose-500/20' : 'border-slate-200',
                )}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="supplier-city" label="City" required error={errors.city?.message}>
                {textInput('supplier-city', 'city', errors.city?.message, {
                  required: true,
                  placeholder: 'e.g., Colombo or Shenzhen',
                })}
              </Field>
              <Field id="supplier-country" label="Country" required error={errors.country?.message}>
                {textInput('supplier-country', 'country', errors.country?.message, {
                  required: true,
                  placeholder: 'e.g., Sri Lanka or China',
                })}
              </Field>
            </div>
          </section>

          <section aria-labelledby="supplier-bank-heading" className="space-y-3 border-t border-slate-100 pt-4">
            <h3 id="supplier-bank-heading" className="text-sm font-semibold text-slate-900">
              Bank details
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="supplier-bank-name" label="Bank name" error={errors.bankName?.message}>
                {textInput('supplier-bank-name', 'bankName', errors.bankName?.message)}
              </Field>
              <Field id="supplier-bank-branch" label="Branch" error={errors.bankBranch?.message}>
                {textInput('supplier-bank-branch', 'bankBranch', errors.bankBranch?.message)}
              </Field>
              <Field id="supplier-bank-account" label="Account number" error={errors.bankAccountNo?.message}>
                {textInput('supplier-bank-account', 'bankAccountNo', errors.bankAccountNo?.message)}
              </Field>
              <Field id="supplier-bank-swift" label="SWIFT / BIC code" error={errors.bankSwiftCode?.message}>
                {textInput('supplier-bank-swift', 'bankSwiftCode', errors.bankSwiftCode?.message)}
              </Field>
            </div>
          </section>

          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              shortcut={['Ctrl', 'Enter']}
              shortcutLabel={supplier ? 'Save changes' : 'Create supplier'}
            >
              {isSubmitting ? 'Saving…' : supplier ? 'Save changes' : 'Create supplier'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
