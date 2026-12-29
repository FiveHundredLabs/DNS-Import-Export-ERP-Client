import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSmartBack } from '../../hooks/useSmartBack';
import { useAuth } from '../../hooks/useAuth';
import { useAreas } from '../../hooks/useAreas';
import { useUsers } from '../../hooks/useUsers';
import { useCreditTermsConfig } from '../../api/credit-terms/credit-terms.hooks';
import {
  useCustomers,
  useCustomer,
  useCreateCustomerStep1,
  useCompleteCustomerStep2,
  useEvaluateOnboardingTerms,
  useRejectCustomer,
} from '../../api/customers/customers.hooks';
import { CreateCustomerStep1Payload, CompleteCustomerStep2Payload } from '../../api/customers/customers.types';
import { creditTermsConfigService } from '../../services/CreditTermsConfigService';
import { canApproveCustomerStage } from '../../rules/approvalRules';
import { Customer, CustomerType, CustomerLoyaltyLevel, CustomerApprovalStage } from '../../types/customer';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Select } from '../../components/ui/select';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { PageHeader } from '../../components/common/PageHeader';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../../components/ui/dialog';
import { Textarea } from '../../components/ui/textarea';
import { toast } from 'sonner';
import {
  UserPlus,
  Building2,
  MapPin,
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ChevronRight,
  ArrowLeft,
  Users,
  Phone,
  Mail,
  FileText,
  Info,
  ShieldAlert,
  Sparkles,
  RefreshCw,
  Check,
  X,
  XCircle,
  Lock,
  Search,
  SlidersHorizontal,
  Send,
  Building,
  Store,
  Layers,
  ArrowRight,
  ShieldCheck,
  Calendar,
} from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function generateCustomerCode(): string {
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let rand = '';
  for (let i = 0; i < 4; i++) {
    rand += chars[Math.floor(Math.random() * chars.length)];
  }
  return `CUST-${rand}`;
}

const SL_MOBILE_REGEX = /^(?:\+94|94|0)?7[0-9]{8}$/;
const SL_LANDLINE_REGEX =
  /^(?:\+94|94|0)(?:11|21|23|24|25|26|27|31|32|33|34|35|36|37|38|41|45|47|51|52|54|55|57|63|65|66|67|81|91)[0-9]{7}$/;

function sanitizePhone(v: string): string {
  return v.trim().replace(/[\s-]/g, '');
}

function isValidSriLankanMobile(v: string): boolean {
  return SL_MOBILE_REGEX.test(sanitizePhone(v));
}

function isValidSriLankanLandline(v: string): boolean {
  return SL_LANDLINE_REGEX.test(sanitizePhone(v));
}

function isValidSecondaryPhone(v: string): boolean {
  return isValidSriLankanMobile(v) || isValidSriLankanLandline(v);
}

const CREDIT_DAY_PRESETS = [14, 30, 45, 60];
const CREDIT_LIMIT_PRESETS = [250000, 500000, 1000000, 2000000];

const LOYALTY_LEVELS: { value: CustomerLoyaltyLevel; label: string }[] = [
  { value: 'NEW', label: 'New (Level 1)' },
  { value: 'PREMIUM', label: 'Premium (Level 2)' },
  { value: 'PLATINUM', label: 'Platinum (Level 3)' },
];

const LOYALTY_TIER_DETAILS: Record<
  CustomerLoyaltyLevel,
  {
    label: string;


    description: string;
  }
> = {
  NEW: {
    label: 'New (Level 1)',


    description: 'Eligible for Discount Level 1 on configured products',
  },
  PREMIUM: {
    label: 'Premium (Level 2)',


    description: 'Eligible for Discount Levels 1 & 2 on configured products',
  },
  PLATINUM: {
    label: 'Platinum (Level 3)',


    description: 'Eligible for Discount Levels 1, 2 & 3 on configured products',
  },
};

const CUSTOMER_TYPES: { value: CustomerType; label: string }[] = [
  { value: 'DEALER', label: 'Authorized Dealer' },
  { value: 'SHOWROOM', label: 'Showroom Outlet' },
  { value: 'DIRECT', label: 'Direct Corporate Account' },
];

function getStageBadge(stage: CustomerApprovalStage) {
  switch (stage) {
    case 'PENDING_SALES_REVIEW':
      return {
        label: 'Sales Review Pending',
        classes: 'bg-amber-50 text-amber-700 border-amber-200/80',
        dot: 'bg-amber-500',
      };
    case 'PENDING_MANAGER_APPROVAL':
      return {
        label: 'Manager Approval Pending',
        classes: 'bg-blue-50 text-blue-700 border-blue-200/80',
        dot: 'bg-blue-500',
      };
    case 'PENDING_DIRECTOR_APPROVAL':
      return {
        label: 'Special Approval Required',
        classes: 'bg-rose-50 text-rose-700 border-rose-200/80',
        dot: 'bg-rose-500',
      };
    case 'APPROVED':
      return {
        label: 'Active & Approved',
        classes: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
        dot: 'bg-emerald-500',
      };
    case 'REJECT':
      return {
        label: 'Rejected',
        classes: 'bg-red-50 text-red-700 border-red-200/80',
        dot: 'bg-red-500',
      };
    default:
      return {
        label: stage,
        classes: 'bg-slate-50 text-slate-700 border-slate-200',
        dot: 'bg-slate-400',
      };
  }
}

// ─── Main Component ──────────────────────────────────────────────────────────

export function CustomerOnboardingPage() {
  const { currentUser, role } = useAuth();
  const { areas } = useAreas();
  const { users } = useUsers();
  const navigate = useNavigate();
  const goBack = useSmartBack('/customers/onboarding');
  const { customerId } = useParams<{ customerId?: string }>();

  const isAreaManager = role === 'AREA_MANAGER';
  const canEditStep2 = ['SALES_MANAGER', 'MANAGER', 'DIRECTOR'].includes(role);
  const canDoStep2 = canEditStep2;

  // ── Pending Queue State (Single batched TanStack Query) ──────────────────
  const pendingStages = useMemo<CustomerApprovalStage[]>(
    () =>
      isAreaManager
        ? ['PENDING_SALES_REVIEW', 'PENDING_MANAGER_APPROVAL']
        : role === 'SALES_MANAGER'
        ? ['PENDING_SALES_REVIEW']
        : ['PENDING_SALES_REVIEW', 'PENDING_MANAGER_APPROVAL', 'PENDING_DIRECTOR_APPROVAL'],
    [isAreaManager, role],
  );

  const {
    data: pendingResponse,
    isLoading: pendingLoading,
    refetch: refetchPending,
  } = useCustomers(
    { approvalStages: pendingStages, page: 1, pageSize: 100 },
    { enabled: pendingStages.length > 0 },
  );

  const pendingCustomers = useMemo(
    () => (pendingResponse?.data as unknown as Customer[]) ?? [],
    [pendingResponse],
  );

  const loadPending = useCallback(async () => {
    await refetchPending();
  }, [refetchPending]);

  const [activeTab, setActiveTab] = useState<'normal' | 'special'>('normal');
  const [queueSearch, setQueueSearch] = useState('');

  // Tab Filtering
  const normalPending = useMemo(() => {
    return pendingCustomers.filter(
      (c) => c.approvalStage === 'PENDING_SALES_REVIEW'
    );
  }, [pendingCustomers]);

  const specialPending = useMemo(() => {
    return pendingCustomers.filter(
      (c) =>
        c.approvalStage === 'PENDING_MANAGER_APPROVAL' ||
        c.approvalStage === 'PENDING_DIRECTOR_APPROVAL'
    );
  }, [pendingCustomers]);

  const displayedQueue = useMemo(() => {
    const list = activeTab === 'normal' ? normalPending : specialPending;
    if (!queueSearch.trim()) return list;
    const q = queueSearch.toLowerCase();
    return list.filter(
      (c) =>
        (c.name || c.displayName || '').toLowerCase().includes(q) ||
        (c.customerCode || c.code || '').toLowerCase().includes(q) ||
        (c.areaName || c.area?.areaName || '').toLowerCase().includes(q) ||
        (c.companyName && c.companyName.toLowerCase().includes(q))
    );
  }, [activeTab, normalPending, specialPending, queueSearch]);

  // ── Form State ───────────────────────────────────────────────────────────
  const [step, setStep] = useState<1 | 2>(1);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [pendingDraftId, setPendingDraftId] = useState<string | null>(null);
  const [customerCode, setCustomerCode] = useState(generateCustomerCode);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Step 1: Business Identity & Contact Details
  const [displayName, setDisplayName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [primaryPhone, setPrimaryPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [secondaryPhone, setSecondaryPhone] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [taxNumber, setTaxNumber] = useState('');
  const [vatNumber, setVatNumber] = useState('');
  const [areaId, setAreaId] = useState(() => (isAreaManager && currentUser.areaId ? currentUser.areaId : ''));

  // Step 2: Assignment & Commercial Setup
  const [areaManagerId, setAreaManagerId] = useState('');
  const [salesRepId, setSalesRepId] = useState('');
  const [customerType, setCustomerType] = useState<CustomerType>('DEALER');
  const [loyaltyLevel, setLoyaltyLevel] = useState<CustomerLoyaltyLevel>('NEW');
  const [creditDays, setCreditDays] = useState(30);
  const [creditLimit, setCreditLimit] = useState(500000);
  const [defaultDiscount, setDefaultDiscount] = useState(5);
  const [maxDiscount, setMaxDiscount] = useState(10);
  const [paymentTermNotes, setPaymentTermNotes] = useState('');

  const isManagementRole = role === 'DIRECTOR' || role === 'MANAGER';
  const isSalesManager = role === 'SALES_MANAGER';
  const canViewCreditTermsConfig = isManagementRole;
  const { data: backendCreditConfig } = useCreditTermsConfig({ enabled: canViewCreditTermsConfig });
  const defaultCreditDays = Number(backendCreditConfig?.defaultCreditDays ?? 30);
  const defaultCreditLimit = Number(backendCreditConfig?.defaultCreditLimit ?? 500000);
  const defaultConfig = {
    defaultCreditDays,
    defaultCreditLimit,
    defaultDiscountPercentage: 5,
    maxDiscountPercentage: 10,
  };

  // Debounced server-side policy check for Sales Managers (evaluates against live CreditTermsConfig without exposing settings)
  const [debouncedTerms, setDebouncedTerms] = useState({
    creditDays,
    creditLimit,
    loyaltyLevel,
  });
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedTerms({ creditDays, creditLimit, loyaltyLevel });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [creditDays, creditLimit, loyaltyLevel]);

  const { data: salesManagerTermsEvaluation } = useEvaluateOnboardingTerms(
    {
      creditPeriod: Number.isFinite(debouncedTerms.creditDays) ? debouncedTerms.creditDays : 0,
      creditLimit: Number.isFinite(debouncedTerms.creditLimit) ? debouncedTerms.creditLimit : 0,
      loyaltyLevel: debouncedTerms.loyaltyLevel,
    },
    { enabled: isSalesManager && step === 2 },
  );

  const exceedsConfiguredCreditDays =
    Boolean(backendCreditConfig) && creditDays > defaultCreditDays;
  const exceedsConfiguredCreditLimit =
    Boolean(backendCreditConfig) && creditLimit > defaultCreditLimit;
  const isElevatedLoyalty = loyaltyLevel !== 'NEW';
  const salesManagerExceedsCreditDays =
    isSalesManager && Boolean(salesManagerTermsEvaluation?.exceedsCreditDays);
  const salesManagerExceedsCreditLimit =
    isSalesManager && Boolean(salesManagerTermsEvaluation?.exceedsCreditLimit);
  const salesManagerRequiresApproval =
    isSalesManager &&
    (isElevatedLoyalty ||
      salesManagerExceedsCreditDays ||
      salesManagerExceedsCreditLimit ||
      Boolean(salesManagerTermsEvaluation?.requiresManagementApproval));

  const salesManagerApprovalReasons = useMemo(() => {
    const reasons: string[] = [];
    if (salesManagerExceedsCreditDays) {
      reasons.push('requested credit days exceed the configured default limit');
    }
    if (salesManagerExceedsCreditLimit) {
      reasons.push('requested credit limit exceeds the configured default limit');
    }
    if (isElevatedLoyalty) {
      reasons.push(
        `loyalty level (${LOYALTY_TIER_DETAILS[loyaltyLevel].label}) is above New (Level 1)`,
      );
    }
    return reasons;
  }, [salesManagerExceedsCreditDays, salesManagerExceedsCreditLimit, isElevatedLoyalty, loyaltyLevel]);

  const managementExceedsStandardConfig =
    isManagementRole &&
    (exceedsConfiguredCreditDays || exceedsConfiguredCreditLimit || isElevatedLoyalty);
  const exceededStandardConfigReasons = useMemo(() => {
    const reasons: string[] = [];
    if (exceedsConfiguredCreditDays) {
      reasons.push(`credit days (${creditDays}d vs ${defaultCreditDays}d default)`);
    }
    if (exceedsConfiguredCreditLimit) {
      reasons.push(
        `credit limit (${formatCurrency(creditLimit)} vs ${formatCurrency(defaultCreditLimit)} default)`,
      );
    }
    if (isElevatedLoyalty) {
      reasons.push(`loyalty level (${LOYALTY_TIER_DETAILS[loyaltyLevel].label} vs New default)`);
    }
    return reasons;
  }, [
    exceedsConfiguredCreditDays,
    exceedsConfiguredCreditLimit,
    isElevatedLoyalty,
    creditDays,
    defaultCreditDays,
    creditLimit,
    defaultCreditLimit,
    loyaltyLevel,
  ]);

  const createStep1Mutation = useCreateCustomerStep1();
  const completeStep2Mutation = useCompleteCustomerStep2();
  const rejectCustomerMutation = useRejectCustomer();

  // Rejection modal state
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [isRejecting, setIsRejecting] = useState(false);

  const canReject = ['SALES_MANAGER', 'MANAGER', 'DIRECTOR'].includes(role);

  const handleOpenReject = (targetId: string) => {
    setRejectTargetId(targetId);
    setRejectReason('');
    setRejectModalOpen(true);
  };

  const handleConfirmReject = async () => {
    if (!rejectTargetId) return;
    if (!rejectReason.trim() || rejectReason.trim().length < 3) {
      toast.error('Please enter a rejection reason (at least 3 characters).');
      return;
    }
    setIsRejecting(true);
    try {
      await rejectCustomerMutation.mutateAsync({
        id: rejectTargetId,
        payload: { reason: rejectReason.trim() },
      });
      toast.success('Customer onboarding application rejected.');
      setRejectModalOpen(false);
      setRejectTargetId(null);
      setRejectReason('');
      if (selectedCustomer?.id === rejectTargetId) {
        handleReset();
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to reject customer application.');
    } finally {
      setIsRejecting(false);
    }
  };

  // Initialize defaults (only when creating a new customer so loaded customer terms are preserved)
  useEffect(() => {
    if (!selectedCustomer) {
      setCreditDays(defaultCreditDays);
      setCreditLimit(defaultCreditLimit);
      setDefaultDiscount(defaultConfig.defaultDiscountPercentage);
      setMaxDiscount(defaultConfig.maxDiscountPercentage);
    }
  }, [defaultCreditDays, defaultCreditLimit, selectedCustomer, defaultConfig.defaultDiscountPercentage, defaultConfig.maxDiscountPercentage]);

  const handleLoyaltyTierChange = (tier: CustomerLoyaltyLevel) => {
    setLoyaltyLevel(tier);
    const tierConfig = LOYALTY_TIER_DETAILS[tier];
    if (tierConfig) {
      toast.info(`${tierConfig.label} selected — ${tierConfig.description}.`);
    }
  };

  // When area changes, auto-suggest the Area Manager
  useEffect(() => {
    if (areaId) {
      const areaObj = areas.find((a) => a.id === areaId);
      if (areaObj?.areaManagerName) {
        const mgr = users.find((u) => u.name === areaObj.areaManagerName);
        if (mgr && !areaManagerId) {
          setAreaManagerId(mgr.id);
        }
      }
    }
  }, [areaId, areas, users, areaManagerId]);

  // Load customer if URL contains customerId (via TanStack Query with AbortSignal & caching)
  const { data: routeCustomer } = useCustomer(customerId ?? '');
  useEffect(() => {
    if (
      routeCustomer &&
      routeCustomer.status === 'DRAFT' &&
      selectedCustomer?.id !== routeCustomer.id
    ) {
      handleSelectCustomer(routeCustomer as unknown as Customer);
    }
  }, [routeCustomer, selectedCustomer?.id]);

  function handleSelectCustomer(c: Customer) {
    setSelectedCustomer(c);
    setPendingDraftId(null);
    setCustomerCode(c.customerCode || c.code || 'Generated upon final approval');
    setDisplayName(c.displayName || c.name || '');
    setCompanyName(c.companyName || '');
    setPrimaryPhone(c.primaryContactNumber || c.phone || '');
    setWhatsappNumber(c.whatsappNumber || '');
    setSecondaryPhone(c.secondaryContactNumber || c.secondaryPhone || '');
    setContactPerson(c.contactPerson || c.displayName || c.name || '');
    setEmail(c.email || '');
    setAddress(c.registrationAddress || c.address || '');
    setTaxNumber(c.tinNumber || c.taxNumber || '');
    setVatNumber(c.vatNumber || '');
    setAreaId(c.areaId || '');
    setCustomerType((c.customerType || c.type || 'DEALER') as CustomerType);
    setLoyaltyLevel((c.loyaltyLevel || 'NEW') as CustomerLoyaltyLevel);

    setCreditDays(c.creditPeriod ?? c.commercialTerms?.creditDays ?? defaultCreditDays);
    setCreditLimit(Number(c.creditLimit ?? c.commercialTerms?.creditLimit ?? defaultCreditLimit));
    setPaymentTermNotes(c.paymentTermNotes || c.commercialTerms?.paymentTermNotes || '');

    setSalesRepId(c.salesRepId || c.assignedRepId || '');
    setAreaManagerId(c.areaManagerId || '');

    // If customer has moved beyond DRAFT or is in review, allow view/edit of Step 2
    if (c.approvalStage !== 'DRAFT') {
      setStep(2);
    } else {
      setStep(1);
    }
    setErrors({});
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleReset() {
    setSelectedCustomer(null);
    setPendingDraftId(null);
    setCustomerCode(generateCustomerCode());
    setDisplayName('');
    setCompanyName('');
    setPrimaryPhone('');
    setWhatsappNumber('');
    setSecondaryPhone('');
    setContactPerson('');
    setEmail('');
    setAddress('');
    setTaxNumber('');
    setVatNumber('');
    setAreaId(isAreaManager && currentUser.areaId ? currentUser.areaId : '');
    setAreaManagerId('');
    setSalesRepId('');
    setCustomerType('DEALER');
    setLoyaltyLevel('NEW');
    setCreditDays(defaultConfig.defaultCreditDays);
    setCreditLimit(defaultConfig.defaultCreditLimit);
    setDefaultDiscount(defaultConfig.defaultDiscountPercentage);
    setMaxDiscount(defaultConfig.maxDiscountPercentage);
    setPaymentTermNotes('');
    setStep(1);
    setErrors({});
    if (customerId) {
      navigate('/customers/onboarding', { replace: true });
    }
  }

  const areaManagers = useMemo(() => users.filter((u) => u.role === 'AREA_MANAGER'), [users]);
  const salesRepsInArea = useMemo(
    () => users.filter((u) => u.role === 'SALES_REP' && (!areaId || u.areaId === areaId)),
    [users, areaId],
  );

  // ── Validation ───────────────────────────────────────────────────────────

  function validateStep1(): boolean {
    const errs: Record<string, string> = {};
    if (!displayName.trim() || displayName.trim().length < 3) {
      errs.displayName = 'Display name is required (minimum 3 characters).';
    }
    if (!primaryPhone.trim() || !isValidSriLankanMobile(primaryPhone)) {
      errs.primaryPhone =
        'Enter a valid Sri Lankan mobile number (e.g. 077 123 4567 or +94 77 123 4567).';
    }
    if (whatsappNumber.trim() && !isValidSriLankanMobile(whatsappNumber)) {
      errs.whatsappNumber =
        'Enter a valid Sri Lankan WhatsApp mobile number (e.g. 077 123 4567 or +94 77 123 4567).';
    }
    if (secondaryPhone.trim() && !isValidSecondaryPhone(secondaryPhone)) {
      errs.secondaryPhone =
        'Enter a valid Sri Lankan landline (e.g. 011 234 5678 or +94 11 234 5678) or mobile number.';
    }
    if (!areaId) {
      errs.areaId = 'Please select an area.';
    }
    if (!address.trim()) {
      errs.address = 'Registered address is required for invoicing.';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function validateStep2(): boolean {
    const errs: Record<string, string> = {};
    if (!areaManagerId) {
      errs.areaManagerId = 'Select an Area Manager to submit commercial terms.';
    }
    if (creditDays < 1 || creditDays > 365) {
      errs.creditDays = 'Credit days must be between 1 and 365.';
    }
    if (creditLimit < 0) {
      errs.creditLimit = 'Credit limit must be a positive number.';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  // ── Submit Handlers ──────────────────────────────────────────────────────

  async function handleSubmitStep1() {
    if (!validateStep1()) return;

    if (isAreaManager) {
      setSubmitting(true);
      try {
        const payload: CreateCustomerStep1Payload = {
          displayName: displayName.trim(),
          companyName: companyName.trim() || displayName.trim(),
          contactPerson: contactPerson.trim() || displayName.trim(),
          email: email.trim() || undefined,
          primaryContactNumber: primaryPhone.trim(),
          whatsappNumber: whatsappNumber.trim() || primaryPhone.trim(),
          secondaryContactNumber: secondaryPhone.trim() || undefined,
          registrationAddress: address.trim(),
          areaId,
          tinNumber: taxNumber.trim() || undefined,
          vatNumber: vatNumber.trim() || undefined,
          customerType: customerType || 'DEALER',
        };

        await createStep1Mutation.mutateAsync(payload);
        toast.success(`Customer draft "${displayName}" submitted for Sales Manager review!`);
        handleReset();
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : 'Failed to submit customer draft.');
      } finally {
        setSubmitting(false);
      }
    } else {
      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  async function handleSubmitStep2() {
    if (submitting) return;
    if (!validateStep2()) return;
    if (!canEditStep2) {
      toast.error('Only Sales Managers, Managers, and Directors can complete Step 2.');
      return;
    }
    if (selectedCustomer && selectedCustomer.status && selectedCustomer.status !== 'DRAFT') {
      toast.error('This customer onboarding request has already been processed.');
      return;
    }
    setSubmitting(true);
    try {
      let targetCustomerId = selectedCustomer?.id ?? pendingDraftId ?? undefined;

      if (!targetCustomerId) {
        const step1Payload: CreateCustomerStep1Payload = {
          displayName: displayName.trim(),
          companyName: companyName.trim() || displayName.trim(),
          contactPerson: contactPerson.trim() || displayName.trim(),
          email: email.trim() || undefined,
          primaryContactNumber: primaryPhone.trim(),
          whatsappNumber: whatsappNumber.trim() || primaryPhone.trim(),
          secondaryContactNumber: secondaryPhone.trim() || undefined,
          registrationAddress: address.trim(),
          areaId,
          tinNumber: taxNumber.trim() || undefined,
          vatNumber: vatNumber.trim() || undefined,
          customerType: customerType || 'DEALER',
        };
        const draft = await createStep1Mutation.mutateAsync(step1Payload);
        targetCustomerId = draft.id;
        setPendingDraftId(draft.id);
      }

      const trimmedPaymentTermNotes = paymentTermNotes.trim();
      const step2Payload: CompleteCustomerStep2Payload = {
        areaId,
        areaManagerId,
        salesRepId: salesRepId?.trim() ? salesRepId.trim() : undefined,
        loyaltyLevel,
        creditPeriod: creditDays,
        creditLimit,
        paymentTermNotes:
          trimmedPaymentTermNotes || (selectedCustomer?.paymentTermNotes ? '' : undefined),
        status: 'ACTIVE',
      };

      const completed = await completeStep2Mutation.mutateAsync({
        id: targetCustomerId,
        payload: step2Payload,
      });

      if (
        completed.status === 'DRAFT' &&
        (completed.approvalStage === 'PENDING_DIRECTOR_APPROVAL' ||
          completed.approvalStage === 'PENDING_MANAGER_APPROVAL')
      ) {
        toast.success(
          `Onboarding request for "${displayName}" submitted for Manager/Director approval (${creditDays} days, ${formatCurrency(creditLimit)}, ${LOYALTY_TIER_DETAILS[loyaltyLevel].label}). Customer has not been activated yet.`
        );
      } else if (completed.approvalStage === 'PENDING_SALES_REVIEW') {
        toast.success(`Customer "${displayName}" saved for Sales Manager review.`);
      } else {
        toast.success(
          `Customer "${displayName}" approved and created successfully! Generated code: ${completed.customerCode ?? 'pending'}`
        );
      }

      handleReset();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to finalize customer onboarding.');
    } finally {
      setSubmitting(false);
    }
  }

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="w-full space-y-6 pb-12">
      {/* Top Standardized ERP Page Header */}
      <PageHeader
        breadcrumbs={[
          { label: 'Commercial Operations' },
          { label: 'Customer Onboarding' },
        ]}
        title="Customer Onboarding & Intake Studio"
        subtitle={
          isAreaManager
            ? 'Area Manager Field Intake: Enter store identity and contact details to submit for Sales Review.'
            : 'Review incoming dealer applications, assign field representatives, and configure credit policy terms.'
        }
        badge={
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20">
            <UserPlus className="w-3.5 h-3.5" />
            <span>Onboarding Desk</span>
          </div>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={goBack}
              className="text-xs gap-1.5 border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </Button>
            {selectedCustomer && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleReset}
                className="text-xs gap-1.5 border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                <X className="w-3.5 h-3.5 text-slate-400" />
                Clear Selection
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={handleReset}
              className="text-xs gap-1.5 border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
              New Intake
            </Button>
          </div>
        }
      />

      {/* Overview Stat Strip for Management Awareness */}
      {!isAreaManager && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
              <span className="font-medium">Normal Review Queue</span>
              <Clock className="w-4 h-4 text-amber-500" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-slate-900">{normalPending.length}</span>
              <span className="text-[11px] text-amber-600 font-medium">Standard policy</span>
            </div>
          </div>

          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
              <span className="font-medium">Special Authorization</span>
              <ShieldAlert className="w-4 h-4 text-rose-500" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-rose-600">{specialPending.length}</span>
            </div>
          </div>

          {backendCreditConfig && <>
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
              <span className="font-medium">Default Credit Period</span>
              <Calendar className="w-4 h-4 text-blue-500" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-slate-900">{defaultConfig.defaultCreditDays}d</span>
              <span className="text-[11px] text-slate-400">System default</span>
            </div>
          </div>

          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
              <span className="font-medium">Default Credit Limit</span>
              <CreditCard className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-xl sm:text-2xl font-bold font-mono text-slate-900">
                {formatCurrency(defaultConfig.defaultCreditLimit)}
              </span>
            </div>
          </div>
          </>}
        </div>
      )}

      {/* Main Dual-Column Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* ── LEFT COLUMN: Approval Queue Desk (Hidden for Area Managers) ── */}
        {!isAreaManager && (
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden sticky top-4">
              
              {/* Queue Header & Filter Tabs */}
              <div className="p-4 border-b border-slate-100 bg-slate-50/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                        Pending Approvals
                      </h2>
                      <p className="text-[11px] text-slate-500">Awaiting commercial review</p>
                    </div>
                  </div>
                  <button
                    onClick={loadPending}
                    className="p-1.5 hover:bg-slate-200/60 rounded-lg text-slate-500 transition-colors"
                    title="Refresh Queue"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${pendingLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                {/* Search Bar */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                  <Input
                    placeholder="Search queue by dealer or area..."
                    value={queueSearch}
                    onChange={(e) => setQueueSearch(e.target.value)}
                    className="pl-8 text-xs h-8 bg-white border-slate-200 rounded-xl"
                  />
                  {queueSearch && (
                    <button
                      onClick={() => setQueueSearch('')}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Category Switcher Tabs */}
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setActiveTab('normal')}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-semibold transition-all ${
                      activeTab === 'normal'
                        ? 'bg-white text-slate-900 shadow-2xs font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>Normal</span>
                    {normalPending.length > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700">
                        {normalPending.length}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('special')}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-semibold transition-all ${
                      activeTab === 'special'
                        ? 'bg-white text-slate-900 shadow-2xs font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>Special</span>
                    {specialPending.length > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700">
                        {specialPending.length}
                      </span>
                    )}
                  </button>
                </div>
              </div>

              {/* Queue List Content */}
              <div className="p-3 space-y-2.5 max-h-[calc(100vh-340px)] overflow-y-auto">
                {pendingLoading ? (
                  <div className="flex flex-col items-center justify-center py-10 text-xs text-slate-400 gap-2">
                    <RefreshCw className="w-5 h-5 animate-spin text-primary" />
                    <span>Loading pending intake queue...</span>
                  </div>
                ) : displayedQueue.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center px-4">
                    <div className="w-10 h-10 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 mb-2">
                      <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    </div>
                    <div className="text-xs font-semibold text-slate-700">No requests in this queue</div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {activeTab === 'normal'
                        ? 'All standard onboarding requests have been reviewed.'
                        : 'No escalated credit or loyalty tier requests pending Manager/Director authorization.'}
                    </p>
                  </div>
                ) : (
                  displayedQueue.map((c) => {
                    const isSelected = selectedCustomer?.id === c.id;
                    const stageBadge = getStageBadge(c.approvalStage);
                    const isHighTerms = c.approvalStage === 'PENDING_MANAGER_APPROVAL' ||
                      c.approvalStage === 'PENDING_DIRECTOR_APPROVAL';
                    const itemDisplayName = c.displayName || c.name || c.companyName || 'Unnamed Customer';
                    const itemCreditDays = c.creditPeriod ?? c.commercialTerms?.creditDays;
                    const itemCreditLimit =
                      c.creditLimit !== null && c.creditLimit !== undefined
                        ? Number(c.creditLimit)
                        : c.commercialTerms?.creditLimit;
                    const hasTermsData = itemCreditDays != null || itemCreditLimit != null;

                    return (
                      <div
                        key={c.id}
                        onClick={() => handleSelectCustomer(c)}
                        className={`group relative p-3.5 rounded-xl border transition-all cursor-pointer select-none ${
                          isSelected
                            ? 'bg-primary/5 border-primary shadow-xs ring-1 ring-primary/20'
                            : 'bg-white border-slate-200/90 hover:border-slate-300 hover:shadow-2xs'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-xs text-slate-900 group-hover:text-primary transition-colors">
                                {itemDisplayName}
                              </span>
                              {isHighTerms && (
                                <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-700">
                                  Approval Required
                                </span>
                              )}
                              {c.loyaltyLevel && c.loyaltyLevel !== 'NEW' && (
                                <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-indigo-100 text-indigo-700">
                                  {c.loyaltyLevel}
                                </span>
                              )}
                            </div>
                            {c.companyName && c.companyName !== itemDisplayName && (
                              <div className="text-[11px] text-slate-500 truncate mt-0.5">{c.companyName}</div>
                            )}
                            <div className="font-mono text-[10.5px] text-slate-400 mt-1 flex items-center gap-2">
                              <span>{c.customerCode || c.code || 'Code Pending'}</span>
                              <span>•</span>
                              <span className="flex items-center gap-1 text-slate-500">
                                <MapPin className="w-3 h-3 text-slate-400" /> {c.area?.areaName || c.areaName || 'General'}
                              </span>
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${stageBadge.classes}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${stageBadge.dot}`} />
                              {stageBadge.label}
                            </span>
                          </div>
                        </div>

                        {/* Credit Terms & Actions Strip */}
                        <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
                          {hasTermsData ? (
                            <>
                              <span>
                                Terms: <strong className="font-mono">{itemCreditDays ?? 0}d</strong>
                              </span>
                              <span>
                                Limit: <strong className="font-mono">{formatCurrency(itemCreditLimit ?? 0)}</strong>
                              </span>
                            </>
                          ) : (
                            <span className="text-[10.5px] text-slate-400">Step 2 setup pending</span>
                          )}
                          <div className="flex items-center gap-2">
                            {canReject && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenReject(c.id);
                                }}
                                className="text-rose-600 hover:text-rose-800 p-1 hover:bg-rose-50 rounded text-[10px] font-semibold flex items-center gap-0.5"
                                title="Reject Application"
                              >
                                <XCircle className="w-3 h-3" />
                                <span>Reject</span>
                              </button>
                            )}
                            <span className="text-primary font-semibold flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform text-[10px]">
                              Review <ChevronRight className="w-3 h-3" />
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── RIGHT COLUMN: Interactive Onboarding & Approval Studio ── */}
        <div className={isAreaManager ? 'lg:col-span-12' : 'lg:col-span-8'}>
          <div className="space-y-6">

            {/* Currently Reviewing Banner (If Selected) */}
            {selectedCustomer && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-50/90 via-indigo-50/70 to-blue-50/90 border border-blue-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                        Reviewing Pending Intake
                      </span>
                      <span className="font-mono text-xs px-2 py-0.5 bg-blue-100/80 text-blue-800 rounded-md font-bold">
                        {selectedCustomer.customerCode || selectedCustomer.code || 'Code Pending'}
                      </span>
                    </div>
                    <div className="font-bold text-slate-900 text-sm truncate mt-0.5">
                      {selectedCustomer.displayName || selectedCustomer.name || selectedCustomer.companyName}
                      {selectedCustomer.companyName &&
                        selectedCustomer.companyName !== (selectedCustomer.displayName || selectedCustomer.name) && (
                        <span className="text-slate-500 font-normal ml-2">({selectedCustomer.companyName})</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                  {canReject && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenReject(selectedCustomer.id)}
                      className="text-xs text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700 h-8 gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject Intake
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleReset}
                    className="text-xs text-blue-700 hover:bg-blue-100/60 h-8"
                  >
                    <X className="w-3.5 h-3.5 mr-1" />
                    Exit Review
                  </Button>
                </div>
              </div>
            )}

            {/* Modern Stepper Indicator */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 relative">
                
                {/* Step 1 Pill */}
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className={`flex items-start gap-3 p-3 rounded-xl border text-left transition-all ${
                    step === 1
                      ? 'bg-primary/5 border-primary ring-1 ring-primary/20 shadow-2xs'
                      : 'border-slate-200/80 hover:bg-slate-50'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 transition-colors ${
                      step === 1
                        ? 'bg-primary text-white shadow-xs'
                        : step > 1
                        ? 'bg-emerald-500 text-white'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {step > 1 ? <Check className="w-4 h-4" /> : '1'}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-900">Step 1: Business Identity</span>
                      {step === 1 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Store identity, contact, area &amp; tax numbers
                    </p>
                  </div>
                </button>

                {/* Step 2 Pill */}
                <button
                  type="button"
                  onClick={() => (canEditStep2 || selectedCustomer) && setStep(2)}
                  disabled={!canEditStep2 && !selectedCustomer}
                  className={`flex items-start gap-3 p-3 rounded-xl border text-left transition-all ${
                    step === 2
                      ? 'bg-primary/5 border-primary ring-1 ring-primary/20 shadow-2xs'
                      : canEditStep2 || selectedCustomer
                      ? 'border-slate-200/80 hover:bg-slate-50'
                      : 'border-slate-100 bg-slate-50/60 opacity-60 cursor-not-allowed'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 transition-colors ${
                      step === 2
                        ? 'bg-primary text-white shadow-xs'
                        : canEditStep2 || selectedCustomer
                        ? 'bg-slate-100 text-slate-600'
                        : 'bg-slate-200/80 text-slate-400'
                    }`}
                  >
                    {!canEditStep2 ? <Lock className="w-3.5 h-3.5" /> : '2'}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-900">Step 2: Commercial &amp; Routing</span>
                      {!canEditStep2 && (
                        <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded font-medium">
                          View Only
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {!canEditStep2
                        ? 'View-only mode for Area Managers'
                        : 'Credit limits, days, discounts & sales rep assignment'}
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* ══════════════════════════════════════════════════════════════ */}
            {/* STEP 1: BUSINESS IDENTITY & TERRITORY DETAILS                   */}
            {/* ══════════════════════════════════════════════════════════════ */}
            {step === 1 && (
              <div className="space-y-5 animate-in fade-in-50 duration-200">
                
                {/* 1. Business Identity Card */}
                <Card className="border-slate-200/90 shadow-2xs overflow-hidden">
                  <CardHeader className="bg-slate-50/60 border-b border-slate-100 py-3.5 px-5 flex flex-row items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                        <Store className="w-4 h-4" />
                      </div>
                      <div>
                        <CardTitle className="text-sm font-bold text-slate-900">1. Business Identity</CardTitle>
                        <p className="text-[11px] text-slate-500">Official business registration details</p>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-400">Required Step</span>
                  </CardHeader>

                  <CardContent className="p-5 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Customer Code */}
                      <div>
                        <label className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
                          <span>Customer Code</span>
                          <span className="text-[10.5px] font-mono text-slate-400">Auto-Generated</span>
                        </label>
                        <div className="relative">
                          <Input
                            value={customerCode}
                            disabled
                            className="bg-slate-50 font-mono text-xs font-bold text-slate-600 pl-8 cursor-not-allowed border-slate-200"
                          />
                          <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                        </div>
                      </div>

                      {/* Area Selection */}
                      <div>
                        <label className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1">
                          <span>Operating Area</span>
                          <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <Select
                            value={areaId}
                            onChange={(e) => {
                              setAreaId(e.target.value);
                              setErrors((p) => ({ ...p, areaId: '' }));
                            }}
                            className={`text-xs pl-8 ${errors.areaId ? 'border-rose-400 ring-rose-200' : ''}`}
                          >
                            <option value="">Select Operational Area</option>
                            {areas.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name} ({a.areaManagerName ? `Mgr: ${a.areaManagerName}` : 'Unassigned'})
                              </option>
                            ))}
                          </Select>
                          <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                        </div>
                        {errors.areaId && <p className="text-[11px] text-rose-500 mt-1">{errors.areaId}</p>}
                      </div>

                      {/* Display Name */}
                      <div className="sm:col-span-2">
                        <label className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1">
                          <span>Display Name (Store / Shop Name)</span>
                          <span className="text-rose-500">*</span>
                        </label>
                        <Input
                          placeholder="e.g. Lanka Electrical & Hardware Superstore"
                          value={displayName}
                          onChange={(e) => {
                            setDisplayName(e.target.value);
                            setErrors((p) => ({ ...p, displayName: '' }));
                          }}
                          className={`text-xs ${errors.displayName ? 'border-rose-400' : ''}`}
                        />
                        {errors.displayName && <p className="text-[11px] text-rose-500 mt-1">{errors.displayName}</p>}
                      </div>

                      {/* Company Name (Optional) */}
                      <div className="sm:col-span-2">
                        <label className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
                          <span>Company Full Legal Name</span>
                          <span className="text-[10.5px] text-slate-400 font-normal">Optional</span>
                        </label>
                        <Input
                          placeholder="e.g. Lanka Electrical Holdings (Pvt) Ltd"
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          className="text-xs"
                        />
                      </div>
                    </div>

                    {/* Tax & Statutory Credentials Box */}
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                        <FileText className="w-3.5 h-3.5 text-slate-500" />
                        <span>Tax &amp; Statutory Compliance</span>
                        <span className="text-[10.5px] font-normal text-slate-400">(Optional for cash dealers)</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] font-medium text-slate-600 mb-1 block">TIN Number</label>
                          <Input
                            placeholder="e.g. 109847291"
                            value={taxNumber}
                            onChange={(e) => setTaxNumber(e.target.value)}
                            className="text-xs bg-white font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-slate-600 mb-1 block">VAT Registration Number</label>
                          <Input
                            placeholder="e.g. VAT-109847291-7000"
                            value={vatNumber}
                            onChange={(e) => setVatNumber(e.target.value)}
                            className="text-xs bg-white font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* 2. Contact & Territory Details Card */}
                <Card className="border-slate-200/90 shadow-2xs overflow-hidden">
                  <CardHeader className="bg-slate-50/60 border-b border-slate-100 py-3.5 px-5 flex flex-row items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                        <Phone className="w-4 h-4" />
                      </div>
                      <div>
                        <CardTitle className="text-sm font-bold text-slate-900">
                          2. Contact &amp; Physical Territory
                        </CardTitle>
                        <p className="text-[11px] text-slate-500">Field visit, invoicing &amp; dispatch routing</p>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="p-5 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Primary Phone */}
                      <div>
                        <label className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1">
                          <span>Primary Phone Number</span>
                          <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <Input
                            placeholder="e.g. +94 77 123 4567 or 0771234567"
                            value={primaryPhone}
                            onChange={(e) => {
                              setPrimaryPhone(e.target.value);
                              setErrors((p) => ({ ...p, primaryPhone: '' }));
                            }}
                            className={`text-xs pl-8 font-mono ${errors.primaryPhone ? 'border-rose-400' : ''}`}
                          />
                          <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                        </div>
                        {errors.primaryPhone && (
                          <p className="text-[11px] text-rose-500 mt-1">{errors.primaryPhone}</p>
                        )}
                      </div>

                      {/* WhatsApp Phone */}
                      <div>
                        <label className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
                          <span>WhatsApp Number</span>
                          <span className="text-[10.5px] text-emerald-600 font-medium">Receipts &amp; Invoices</span>
                        </label>
                        <Input
                          placeholder="e.g. +94 77 123 4567"
                          value={whatsappNumber}
                          onChange={(e) => {
                            setWhatsappNumber(e.target.value);
                            setErrors((p) => ({ ...p, whatsappNumber: '' }));
                          }}
                          className={`text-xs font-mono ${errors.whatsappNumber ? 'border-rose-400' : ''}`}
                        />
                        {errors.whatsappNumber && (
                          <p className="text-[11px] text-rose-500 mt-1">{errors.whatsappNumber}</p>
                        )}
                      </div>

                      {/* Secondary Phone / Landline */}
                      <div>
                        <label className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
                          <span>Secondary Phone / Landline</span>
                          <span className="text-[10.5px] text-slate-400 font-normal">Optional</span>
                        </label>
                        <Input
                          placeholder="e.g. 011 234 5678 or +94 11 234 5678"
                          value={secondaryPhone}
                          onChange={(e) => {
                            setSecondaryPhone(e.target.value);
                            setErrors((p) => ({ ...p, secondaryPhone: '' }));
                          }}
                          className={`text-xs font-mono ${errors.secondaryPhone ? 'border-rose-400' : ''}`}
                        />
                        {errors.secondaryPhone && (
                          <p className="text-[11px] text-rose-500 mt-1">{errors.secondaryPhone}</p>
                        )}
                      </div>

                      {/* Email Address */}
                      <div>
                        <label className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
                          <span>Email Address</span>
                          <span className="text-[10.5px] text-slate-400 font-normal">Optional</span>
                        </label>
                        <div className="relative">
                          <Input
                            type="email"
                            placeholder="dealer@company.lk"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="text-xs pl-8"
                          />
                          <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                        </div>
                      </div>

                      {/* Contact Person Name */}
                      <div className="sm:col-span-2">
                        <label className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
                          <span>Primary Contact Person / Proprietor</span>
                          <span className="text-[10.5px] text-slate-400 font-normal">Optional</span>
                        </label>
                        <Input
                          placeholder="e.g. Mr. Sunil Weerasinghe"
                          value={contactPerson}
                          onChange={(e) => setContactPerson(e.target.value)}
                          className="text-xs"
                        />
                      </div>

                      {/* Registered Physical Address */}
                      <div className="sm:col-span-2">
                        <label className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1">
                          <span>Registered Physical &amp; Delivery Address</span>
                          <span className="text-rose-500">*</span>
                        </label>
                        <Input
                          placeholder="e.g. 120 High Level Road, Kottawa"
                          value={address}
                          onChange={(e) => {
                            setAddress(e.target.value);
                            setErrors((p) => ({ ...p, address: '' }));
                          }}
                          className={`text-xs ${errors.address ? 'border-rose-400' : ''}`}
                        />
                        {errors.address && (
                          <p className="text-[11px] text-rose-500 mt-1">{errors.address}</p>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Step 1 Actions Footer */}
                <div className="flex items-center justify-between pt-2">
                  <Button variant="ghost" size="sm" onClick={handleReset} className="text-xs text-slate-500">
                    Reset Form
                  </Button>

                  <Button
                    onClick={handleSubmitStep1}
                    disabled={submitting}
                    size="sm"
                    className="gap-2 text-xs font-bold px-6 bg-primary text-white hover:bg-primary-hover shadow-xs h-9"
                  >
                    {isAreaManager ? (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        {submitting ? 'Submitting...' : 'Submit for Sales Review'}
                      </>
                    ) : (
                      <>
                        <span>Continue to Assignment &amp; Commercial Setup</span>
                        <ChevronRight className="w-4 h-4" />
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}

            {/* ══════════════════════════════════════════════════════════════ */}
            {/* STEP 2: ASSIGNMENT & COMMERCIAL SETUP                           */}
            {/* ══════════════════════════════════════════════════════════════ */}
            {step === 2 && (canEditStep2 || selectedCustomer) && (
              <div className="space-y-5 animate-in fade-in-50 duration-200">
                {!canEditStep2 && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center gap-2.5 text-xs font-medium shadow-2xs">
                    <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                    <div>
                      <span className="font-bold">Step 2 Read-Only Mode:</span> Area Managers have view-only access to commercial configuration. Only Sales Managers, Managers, and Directors are authorized to modify or complete Step 2.
                    </div>
                  </div>
                )}
                
                {isManagementRole ? (
                  managementExceedsStandardConfig ? (
                    <div
                      data-testid="management-standard-config-note"
                      className="px-3.5 py-2.5 rounded-xl bg-blue-50/70 border border-blue-200/80 text-blue-900 flex items-start gap-2 text-xs"
                    >
                      <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <p className="leading-relaxed">
                        <span className="font-semibold">Informational note:</span> The selected terms exceed the standard configuration ({exceededStandardConfigReasons.join(', ')}). You can proceed to approve and create this customer directly without additional approval.
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600">
                      You can authorize the entered credit terms and create this customer in a single step.
                    </p>
                  )
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-slate-600">
                      The server checks the current credit policy and loyalty level when you submit. Credit terms exceeding system defaults or any loyalty level other than New (Level 1) will require Manager or Director approval before activation.
                    </p>
                    {salesManagerRequiresApproval && (
                      <div
                        data-testid="sales-manager-approval-notice"
                        className="px-3.5 py-2.5 rounded-xl bg-amber-50/80 border border-amber-200 text-amber-900 flex items-start gap-2 text-xs"
                      >
                        <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <p className="leading-relaxed">
                          <span className="font-semibold">Director / Manager Approval Required:</span>{' '}
                          {salesManagerApprovalReasons.length > 0
                            ? `${salesManagerApprovalReasons.join('; ')}. `
                            : 'Entered commercial terms exceed the standard policy. '}
                          Submitting will route this onboarding request for Manager/Director approval without activating the customer yet.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Assigned Operating Territory Card */}
                {(() => {
                  const selectedArea = areas.find((a) => a.id === areaId);
                  return (
                    <Card className="border-slate-200/90 shadow-2xs overflow-hidden bg-slate-50/50">
                      <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                            <MapPin className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                              Assigned Operating Territory (Configured in Step 1)
                            </div>
                            <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                              <span>{selectedArea ? selectedArea.name : (areaId ? 'Area ID: ' + areaId : 'No Area Assigned')}</span>
                              {selectedArea?.code && (
                                <Badge variant="outline" className="font-mono text-[10px] py-0 px-1.5">
                                  {selectedArea.code}
                                </Badge>
                              )}
                            </div>
                            {selectedArea?.areaManagerName && (
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                Area Manager: <strong className="text-slate-700">{selectedArea.areaManagerName}</strong>
                              </div>
                            )}
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setStep(1)}
                          className="text-xs h-8 gap-1.5 self-start sm:self-auto border-slate-200 hover:bg-white"
                        >
                          <span>Change Area</span>
                          <ArrowRight className="w-3 h-3" />
                        </Button>
                      </CardContent>
                    </Card>
                  );
                })()}

                {/* 1. Territory & Commercial Tier Assignment */}
                <Card className="border-slate-200/90 shadow-2xs overflow-hidden">
                  <CardHeader className="bg-slate-50/60 border-b border-slate-100 py-3.5 px-5 flex flex-row items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center">
                        <Users className="w-4 h-4" />
                      </div>
                      <div>
                        <CardTitle className="text-sm font-bold text-slate-900">
                          1. Loyalty Tier &amp; Staff Assignment
                        </CardTitle>
                        <p className="text-[11px] text-slate-500">
                          Assign loyalty tier and territory field representatives for this customer
                        </p>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="p-5 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {/* Loyalty Tier */}
                      <div>
                        <label className="text-xs font-semibold text-slate-700 mb-1.5 block">Loyalty Tier</label>
                        <Select
                          data-testid="loyalty-tier-select"
                          disabled={!canEditStep2}
                          value={loyaltyLevel}
                          onChange={(e) => canEditStep2 && handleLoyaltyTierChange(e.target.value as CustomerLoyaltyLevel)}
                          className="text-xs"
                        >
                          {LOYALTY_LEVELS.map((l) => (
                            <option key={l.value} value={l.value}>
                              {l.label}
                            </option>
                          ))}
                        </Select>
                      </div>

                      {/* Area Manager Assignment */}
                      <div>
                        <label className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
                          <span>Area Manager</span>
                          <span className="text-[10.5px] text-slate-400 font-normal">Required</span>
                        </label>
                        <Select
                          disabled={!canEditStep2}
                          value={areaManagerId}
                          onChange={(e) => {
                            setAreaManagerId(e.target.value);
                            setErrors(previous => ({ ...previous, areaManagerId: '' }));
                          }}
                          className="text-xs"
                        >
                          <option value="">Select an Area Manager</option>
                          {areaManagers.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </Select>
                        {errors.areaManagerId && <p role="alert" className="text-[11px] text-rose-600">{errors.areaManagerId}</p>}
                      </div>

                      {/* Sales Representative Assignment */}
                      <div>
                        <label className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
                          <span>Assigned Sales Representative</span>
                          <span className="text-[10.5px] text-slate-400 font-normal">Optional</span>
                        </label>
                        <Select
                          disabled={!canEditStep2}
                          value={salesRepId}
                          onChange={(e) => canEditStep2 && setSalesRepId(e.target.value)}
                          className="text-xs"
                        >
                          <option value="">Select Sales Rep (or assign later)</option>
                          {salesRepsInArea.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </Select>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* 2. Commercial Terms & Credit Limits */}
                <Card className="border-slate-200/90 shadow-2xs overflow-hidden">
                  <CardHeader className="bg-slate-50/60 border-b border-slate-100 py-3.5 px-5 flex flex-row items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                        <CreditCard className="w-4 h-4" />
                      </div>
                      <div>
                        <CardTitle className="text-sm font-bold text-slate-900">
                          2. Commercial Terms &amp; Credit Policy
                        </CardTitle>
                        <p className="text-[11px] text-slate-500">
                          Credit period, exposure limits and invoice settlement rules
                        </p>
                      </div>
                    </div>

                    {canEditStep2 && backendCreditConfig && (
                      <button
                        type="button"
                        onClick={() => {
                          setCreditDays(defaultCreditDays);
                          setCreditLimit(defaultCreditLimit);
                          setDefaultDiscount(defaultConfig.defaultDiscountPercentage);
                          setMaxDiscount(defaultConfig.maxDiscountPercentage);
                        }}
                        className="text-xs text-primary hover:text-primary-hover flex items-center gap-1 font-semibold"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Reset to Policy Defaults</span>
                      </button>
                    )}
                  </CardHeader>

                  <CardContent className="p-5 space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      
                      {/* Allowed Credit Days */}
                      <div className="space-y-2">
                        <label className="text-xs font-semibold text-slate-700 flex items-center justify-between">
                          <span>Allowed Credit Days</span>
                          {backendCreditConfig && (<span className="text-[10.5px] text-slate-400 font-mono">
                            Policy Default: {defaultCreditDays}d
                          </span>)}
                        </label>
                        <Input
                          type="number"
                          min={1}
                          max={365}
                          disabled={!canEditStep2}
                          readOnly={!canEditStep2}
                          value={creditDays}
                          onChange={(e) => {
                            setCreditDays(Number(e.target.value));
                            setErrors((p) => ({ ...p, creditDays: '' }));
                          }}
                          className={`font-mono text-xs font-bold ${
                            salesManagerExceedsCreditDays
                              ? 'border-amber-400 bg-amber-50/30 text-amber-900'
                              : exceedsConfiguredCreditDays
                              ? 'border-blue-300 bg-blue-50/20'
                              : ''
                          } ${!canEditStep2 ? 'bg-slate-50 cursor-not-allowed' : ''}`}
                        />
                        {errors.creditDays && <p className="text-[11px] text-rose-500">{errors.creditDays}</p>}

                        {/* Presets */}
                        <div className="flex items-center gap-1.5 pt-1">
                          <span className="text-[10px] text-slate-400 uppercase font-semibold mr-1">Presets:</span>
                          {CREDIT_DAY_PRESETS.map((p) => (
                            <button
                              key={p}
                              type="button"
                              disabled={!canEditStep2}
                              onClick={() => canEditStep2 && setCreditDays(p)}
                              className={`text-[11px] px-2.5 py-0.5 rounded-lg border font-semibold transition-all ${
                                creditDays === p
                                  ? 'bg-primary text-white border-primary shadow-2xs'
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300'
                              }`}
                            >
                              {p}d
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Credit Limit (LKR) */}
                      <div className="space-y-2">
                        <label className="text-xs font-semibold text-slate-700 flex items-center justify-between">
                          <span>Credit Exposure Limit (LKR)</span>
                          {backendCreditConfig && (<span className="text-[10.5px] text-slate-400 font-mono">
                            Max Std: {formatCurrency(defaultCreditLimit)}
                          </span>)}
                        </label>
                        <Input
                          type="number"
                          min={0}
                          step={50000}
                          disabled={!canEditStep2}
                          readOnly={!canEditStep2}
                          value={creditLimit}
                          onChange={(e) => {
                            setCreditLimit(Number(e.target.value));
                            setErrors((p) => ({ ...p, creditLimit: '' }));
                          }}
                          className={`font-mono text-xs font-bold ${
                            salesManagerExceedsCreditLimit
                              ? 'border-amber-400 bg-amber-50/30 text-amber-900'
                              : exceedsConfiguredCreditLimit
                              ? 'border-blue-300 bg-blue-50/20'
                              : ''
                          } ${!canEditStep2 ? 'bg-slate-50 cursor-not-allowed' : ''}`}
                        />
                        {errors.creditLimit && <p className="text-[11px] text-rose-500">{errors.creditLimit}</p>}

                        {/* Presets */}
                        <div className="flex items-center gap-1.5 pt-1">
                          <span className="text-[10px] text-slate-400 uppercase font-semibold mr-1">Presets:</span>
                          {CREDIT_LIMIT_PRESETS.map((p) => (
                            <button
                              key={p}
                              type="button"
                              disabled={!canEditStep2}
                              onClick={() => canEditStep2 && setCreditLimit(p)}
                              className={`text-[11px] px-2.5 py-0.5 rounded-lg border font-semibold transition-all ${
                                creditLimit === p
                                  ? 'bg-primary text-white border-primary shadow-2xs'
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300'
                              }`}
                            >
                              {p >= 1000000 ? `${p / 1000000}M` : `${p / 1000}k`}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Payment Terms Notes */}
                      <div className="sm:col-span-2">
                        <label className="text-xs font-semibold text-slate-700 mb-1.5 block">
                          Payment Notes / Agreed Commercial Terms
                        </label>
                        <Input
                          placeholder="e.g. Net 30 days. Cheque realization within 7 days. Monthly statement dispatch."
                          disabled={!canEditStep2}
                          readOnly={!canEditStep2}
                          value={paymentTermNotes}
                          onChange={(e) => setPaymentTermNotes(e.target.value)}
                          className={`text-xs ${!canEditStep2 ? 'bg-slate-50 cursor-not-allowed' : ''}`}
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Step 2 Actions Footer */}
                <div className="flex items-center justify-between pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setStep(1);
                      setErrors({});
                    }}
                    className="text-xs gap-1.5 border-slate-200 text-slate-700 hover:bg-slate-50 h-9"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Step 1</span>
                  </Button>

                  {canEditStep2 ? (
                    <div className="flex items-center gap-2">
                      {selectedCustomer && canReject && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenReject(selectedCustomer.id)}
                          className="text-xs gap-1.5 h-9 text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject Application</span>
                        </Button>
                      )}

                      {selectedCustomer && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={handleReset}
                          className="text-xs text-slate-500 h-9"
                        >
                          Discard
                        </Button>
                      )}

                      <Button
                        type="button"
                        onClick={handleSubmitStep2}
                        disabled={submitting}
                        size="sm"
                        className={`gap-2 text-xs font-bold px-6 h-9 shadow-xs text-white ${
                          salesManagerRequiresApproval
                            ? 'bg-amber-600 hover:bg-amber-700'
                            : 'bg-emerald-600 hover:bg-emerald-700'
                        }`}
                      >
                        {salesManagerRequiresApproval ? (
                          <Send className="w-3.5 h-3.5" />
                        ) : (
                          <Check className="w-4 h-4" />
                        )}
                        {submitting
                          ? 'Processing...'
                          : isManagementRole
                          ? 'Approve & Create'
                          : salesManagerRequiresApproval
                          ? 'Submit for Approval'
                          : 'Submit Commercial Terms'}
                      </Button>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400 italic font-medium">
                      View-only mode (Area Manager)
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Rejection Confirmation Modal Dialog */}
      <Dialog open={rejectModalOpen} onOpenChange={setRejectModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-600">
              <XCircle className="w-5 h-5" />
              Reject Customer Application
            </DialogTitle>
            <DialogDescription>
              Please provide a clear reason for rejecting this customer intake application. This will transition the status to REJECT and record the action in the audit log.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs font-semibold text-slate-700 mb-1.5 block">
                Rejection Reason / Notes <span className="text-rose-500">*</span>
              </label>
              <Textarea
                placeholder="Specify reason for rejection (e.g., Incomplete documentation, territory overlap, unverified credit history)..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                rows={4}
                className="text-xs"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setRejectModalOpen(false);
                setRejectTargetId(null);
                setRejectReason('');
              }}
              disabled={isRejecting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleConfirmReject}
              disabled={isRejecting || !rejectReason.trim()}
              className="gap-1.5 bg-rose-600 hover:bg-rose-700 text-white"
            >
              {isRejecting ? 'Rejecting...' : 'Confirm Rejection'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
