import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSmartBack } from '../../hooks/useSmartBack';
import { useAuth } from '../../hooks/useAuth';
import { useDebounce } from '../../hooks/useDebounce';
import { authService } from '../../services/AuthService';
import { extractErrorMessage } from '../../api/axios';
import { PaginationControls } from '../../components/common/PaginationControls';
import { UserAvatar } from '../../components/common/UserAvatar';
import { formatDate, formatDateTime } from '../../utils/formatters';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Badge } from '../../components/ui/badge';
import { toast } from 'sonner';
import {
  User,
  Mail,
  Phone,
  Calendar,
  CreditCard,
  MapPin,
  ShieldCheck,
  Camera,
  Save,
  ArrowLeft,
  Activity,
  Search,
  ShoppingCart,
  FileSpreadsheet,
  CheckCircle2,
  Clock,
  RotateCcw,
  UploadCloud,
  Cake,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
  Trash2,
  Loader2,
} from 'lucide-react';

const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // Strictly smaller than 5 MB
const ALLOWED_JPEG_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/pjpeg']);

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeBirthDateInput(value?: string | null): string {
  if (!value) return '';
  const match = String(value).trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

function formatBirthDateLabel(dateOnly: string, includeYear: boolean): string {
  const match = dateOnly.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateOnly;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    ...(includeYear ? { year: 'numeric' } : {}),
  });
}

async function hasJpegSignature(file: File): Promise<boolean> {
  if (typeof file.slice !== 'function') return true;
  const slice = file.slice(0, 3);
  if (typeof slice.arrayBuffer === 'function') {
    const bytes = new Uint8Array(await slice.arrayBuffer());
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  return new Promise<boolean>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        const bytes = new Uint8Array(reader.result);
        resolve(bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff);
      } else {
        resolve(false);
      }
    };
    reader.onerror = () => resolve(false);
    reader.readAsArrayBuffer(slice);
  });
}

export function ProfilePage() {
  const navigate = useNavigate();
  const goBack = useSmartBack('/');
  const { currentUser, role, refreshCurrentUser } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hasFetchedFreshProfile = useRef(false);

  // Profile Form State
  const [name, setName] = useState(currentUser?.fullName || currentUser?.name || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [birthDate, setBirthDate] = useState(() => normalizeBirthDateInput(currentUser?.birthDate));
  const [nationalId, setNationalId] = useState(currentUser?.nationalId || '');
  const [address, setAddress] = useState(currentUser?.address || '');
  const [showAvatarPanel, setShowAvatarPanel] = useState(false);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isRemovingAvatar, setIsRemovingAvatar] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Self Password Change State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Activity Log State (Server-side paginated, 1-month rolling window)
  const [activityPage, setActivityPage] = useState(1);
  const [activityPageSize, setActivityPageSize] = useState(10);
  const [activityCategory, setActivityCategory] = useState<'ALL' | 'ORDER' | 'PAYMENT' | 'QUOTATION' | 'ACCOUNT'>('ALL');
  const [activitySearch, setActivitySearch] = useState('');
  const debouncedActivitySearch = useDebounce(activitySearch, 300);

  // Fetch freshest profile details once when entering /profile
  useEffect(() => {
    if (!currentUser?.id || hasFetchedFreshProfile.current) return;
    hasFetchedFreshProfile.current = true;
    void refreshCurrentUser();
  }, [currentUser?.id, refreshCurrentUser]);

  // Keep form fields synchronized with persisted currentUser profile
  useEffect(() => {
    if (!currentUser) return;
    setName(currentUser.fullName || currentUser.name || '');
    setPhone(currentUser.phone || '');
    setBirthDate(normalizeBirthDateInput(currentUser.birthDate));
    setNationalId(currentUser.nationalId || '');
    setAddress(currentUser.address || '');
  }, [
    currentUser?.id,
    currentUser?.fullName,
    currentUser?.name,
    currentUser?.phone,
    currentUser?.birthDate,
    currentUser?.nationalId,
    currentUser?.address,
  ]);

  // Revoke any temporary optimistic preview URL on unmount/change
  useEffect(() => {
    return () => {
      if (localPreviewUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(localPreviewUrl);
      }
    };
  }, [localPreviewUrl]);

  const { data: activityResponse, isLoading: loadingActivities } = useQuery({
    queryKey: [
      'auth',
      'my-activity',
      currentUser?.id,
      activityPage,
      activityPageSize,
      activityCategory,
      debouncedActivitySearch,
    ],
    queryFn: ({ signal }) =>
      authService.getMyActivity(
        {
          page: activityPage,
          limit: activityPageSize,
          category: activityCategory,
          search: debouncedActivitySearch.trim() || undefined,
        },
        signal,
      ),
    enabled: Boolean(currentUser?.id),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const activities = activityResponse?.data ?? [];
  const activityTotal = activityResponse?.meta?.total ?? 0;
  const activityFromDate = activityResponse?.meta?.fromDate;
  const activityToDate = activityResponse?.meta?.toDate;
  const todayDate = getTodayDateString();
  const isAreaScopedRole = role === 'SALES_REP' || role === 'AREA_MANAGER';
  const displayedArea =
    currentUser?.areaName ||
    (isAreaScopedRole ? 'Unassigned Territory' : 'Head Office (All Territories)');

  const activeAvatarSrc = localPreviewUrl || currentUser?.avatarUrl || currentUser?.avatar || null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    const trimmedBirthDate = birthDate.trim();
    const trimmedNationalId = nationalId.trim().toUpperCase();
    const trimmedAddress = address.trim();

    if (trimmedName.length < 2) {
      const msg = 'Full name must be at least 2 characters.';
      setFormError(msg);
      toast.error(msg);
      return;
    }
    if (trimmedName.length > 255) {
      const msg = 'Full name cannot exceed 255 characters.';
      setFormError(msg);
      toast.error(msg);
      return;
    }
    if (trimmedPhone && !/^[+\d][\d\s\-()]{6,24}$/.test(trimmedPhone)) {
      const msg = 'Please enter a valid phone number (e.g. +94 77 678 9012).';
      setFormError(msg);
      toast.error(msg);
      return;
    }
    if (trimmedBirthDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedBirthDate)) {
        const msg = 'Birthday must be a valid date in YYYY-MM-DD format.';
        setFormError(msg);
        toast.error(msg);
        return;
      }
      if (trimmedBirthDate > todayDate) {
        const msg = 'Birthday cannot be in the future.';
        setFormError(msg);
        toast.error(msg);
        return;
      }
      if (Number(trimmedBirthDate.slice(0, 4)) < 1900) {
        const msg = 'Birthday year must be 1900 or later.';
        setFormError(msg);
        toast.error(msg);
        return;
      }
    }
    if (trimmedNationalId && !/^[A-Z0-9\-\s]{5,30}$/.test(trimmedNationalId)) {
      const msg = 'Please enter a valid National ID / NIC (5 to 30 alphanumeric characters).';
      setFormError(msg);
      toast.error(msg);
      return;
    }
    if (trimmedAddress.length > 500) {
      const msg = 'Address cannot exceed 500 characters.';
      setFormError(msg);
      toast.error(msg);
      return;
    }

    setIsSaving(true);
    try {
      await authService.updateProfile({
        fullName: trimmedName,
        displayName: trimmedName.slice(0, 100),
        birthday: trimmedBirthDate || null,
        phone: trimmedPhone || null,
        nationalId: trimmedNationalId || null,
        address: trimmedAddress || null,
      });
      toast.success('Profile details updated successfully!');
    } catch (err: unknown) {
      const msg = extractErrorMessage(err, 'Failed to update profile.');
      setFormError(msg);
      toast.error(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      toast.error('Please enter your current password');
      return;
    }
    if (newPassword.length < 8) {
      toast.error('New password must be at least 8 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirmation do not match');
      return;
    }
    if (newPassword === currentPassword) {
      toast.error('New password must be different from your current password');
      return;
    }

    setIsChangingPassword(true);
    try {
      await authService.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password changed successfully. Please sign in with your new password.');
      navigate('/login', { replace: true });
    } catch (err: unknown) {
      toast.error(extractErrorMessage(err, 'Failed to change password'));
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleReset = () => {
    setFormError(null);
    setName(currentUser?.fullName || currentUser?.name || '');
    setPhone(currentUser?.phone || '');
    setBirthDate(normalizeBirthDateInput(currentUser?.birthDate));
    setNationalId(currentUser?.nationalId || '');
    setAddress(currentUser?.address || '');
    toast.info('Form reset to saved profile');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset file input immediately so selecting the same file again re-triggers onChange
    e.target.value = '';
    if (!file) return;

    const lowerName = (file.name || '').toLowerCase();
    const hasValidExt = lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg');
    const mime = (file.type || '').toLowerCase();
    const hasValidMime = mime ? ALLOWED_JPEG_MIMES.has(mime) : hasValidExt;

    if (!hasValidExt || !hasValidMime) {
      toast.error('Only JPG/JPEG images are allowed.');
      return;
    }

    if (file.size === 0) {
      toast.error('Selected image file is empty.');
      return;
    }

    if (file.size >= MAX_AVATAR_BYTES) {
      toast.error('Profile picture must be smaller than 5 MB.');
      return;
    }

    const validJpegBytes = await hasJpegSignature(file);
    if (!validJpegBytes) {
      toast.error('Invalid image file. Only genuine JPG/JPEG images are allowed.');
      return;
    }

    const preview =
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(file)
        : null;
    if (preview) {
      setLocalPreviewUrl(preview);
    }

    setIsUploadingAvatar(true);
    try {
      await authService.uploadAvatar(file);
      setLocalPreviewUrl(null);
      setShowAvatarPanel(false);
      toast.success('Profile picture uploaded and optimized!');
    } catch (err: unknown) {
      setLocalPreviewUrl(null);
      toast.error(extractErrorMessage(err, 'Failed to upload profile picture.'));
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setIsRemovingAvatar(true);
    try {
      await authService.removeAvatar();
      setLocalPreviewUrl(null);
      setShowAvatarPanel(false);
      toast.success('Profile picture removed.');
    } catch (err: unknown) {
      toast.error(extractErrorMessage(err, 'Failed to remove profile picture.'));
    } finally {
      setIsRemovingAvatar(false);
    }
  };

  return (
    <div className="space-y-5 pb-28 sm:pb-8 max-w-4xl mx-auto px-1 sm:px-0">
      {/* 1. Header with Back Button */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={goBack}
            className="h-8 w-8 p-0 rounded-xl border-slate-200 shadow-2xs hover:bg-slate-100"
            title="Go Back"
          >
            <ArrowLeft className="h-4 w-4 text-slate-700" />
          </Button>
          <div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
              User Profile
            </h1>
            <p className="text-xs text-slate-500">
              Manage personal details, photo, and view your activity audit history.
            </p>
          </div>
        </div>
        <Badge variant="outline" className="text-xs font-semibold px-2.5 py-1 rounded-full border-primary/30 text-primary bg-primary-light/50">
          <ShieldCheck className="h-3.5 w-3.5 mr-1 text-primary" />
          {role.replace(/_/g, ' ')}
        </Badge>
      </div>

      {/* 2. Profile Photo & Info Hero Card */}
      <div className="rounded-2xl sm:rounded-3xl border border-slate-200/90 bg-gradient-to-br from-primary/[0.04] via-white to-slate-50/50 p-4 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6 text-center sm:text-left">
          {/* Avatar with Camera Action */}
          <div className="relative group shrink-0">
            <UserAvatar
              src={activeAvatarSrc}
              name={name || currentUser?.name}
              alt={name || currentUser?.name || 'User Profile'}
              className="h-20 w-20 sm:h-24 sm:w-24 rounded-2xl text-2xl font-extrabold shadow-sm border-2 border-white ring-2 ring-primary/20"
            />
            {isUploadingAvatar && (
              <div className="absolute inset-0 rounded-2xl bg-slate-900/50 flex items-center justify-center">
                <Loader2 className="h-6 w-6 text-white animate-spin" />
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowAvatarPanel((prev) => !prev)}
              disabled={isUploadingAvatar || isRemovingAvatar}
              className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full bg-slate-900 text-white flex items-center justify-center shadow-md hover:bg-primary transition-colors cursor-pointer border border-white disabled:opacity-50"
              title="Change Profile Photo"
              aria-label="Change Profile Photo"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex-1 min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 truncate">{name || 'Your Name'}</h2>
            <p className="text-xs text-slate-500 mt-0.5 flex items-center justify-center sm:justify-start gap-1.5 flex-wrap">
              <Mail className="h-3 w-3 text-slate-400" />
              <span>{currentUser?.email || ''}</span>
              <span>•</span>
              <MapPin className="h-3 w-3 text-rose-500" />
              <span>{displayedArea}</span>
            </p>
            <div className="flex items-center justify-center sm:justify-start gap-2 mt-2.5 flex-wrap">
              <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-md">
                Emp ID: {currentUser?.id || '—'}
              </span>
              {birthDate && (
                <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-md border border-amber-200 flex items-center gap-1">
                  <Cake className="h-3 w-3 text-amber-600" />
                  Birthday: {formatBirthDateLabel(birthDate, false)}
                </span>
              )}
              <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-md border border-emerald-200">
                Active DNS Account
              </span>
            </div>
          </div>
        </div>

        {/* Profile Photo Upload Panel (JPG/JPEG only, < 5 MB, server-side binary compression) */}
        {showAvatarPanel && (
          <div className="mt-4 pt-4 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-bold text-slate-700">Profile Picture</span>
              <span className="text-[11px] text-slate-500">
                JPG / JPEG only • Under 5 MB • Automatically compressed &amp; optimized
              </span>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap p-3 rounded-xl bg-slate-50 border border-slate-200">
              <label
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-primary/30 bg-white hover:bg-primary/5 text-primary text-xs font-bold shadow-2xs transition-colors ${
                  isUploadingAvatar || isRemovingAvatar ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
                }`}
              >
                {isUploadingAvatar ? (
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                ) : (
                  <UploadCloud className="h-4 w-4 text-primary" />
                )}
                <span>{isUploadingAvatar ? 'Uploading & Optimizing...' : 'Upload JPG / JPEG Photo'}</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,image/jpeg"
                  onChange={handleFileUpload}
                  disabled={isUploadingAvatar || isRemovingAvatar}
                  className="hidden"
                  aria-label="Upload JPG or JPEG profile photo"
                />
              </label>

              {activeAvatarSrc && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isUploadingAvatar || isRemovingAvatar}
                  onClick={handleRemoveAvatar}
                  className="h-8 text-xs text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700 gap-1.5"
                >
                  {isRemovingAvatar ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  Remove Photo
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3. Personal & Contact Information Form (View & Edit) */}
      <Card className="rounded-2xl sm:rounded-3xl border-slate-200/90 shadow-xs">
        <CardHeader className="pb-3 border-b border-slate-100">
          <CardTitle className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <User className="h-4 w-4 text-primary" />
            <span>Personal &amp; Contact Details</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 sm:p-6">
          <form onSubmit={handleSaveProfile} className="space-y-4">
            {formError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Full Name */}
              <div className="space-y-1">
                <label htmlFor="profile-full-name" className="text-xs font-semibold text-slate-700">
                  Full Name *
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="profile-full-name"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="Enter your full name"
                    maxLength={255}
                    className="pl-9 text-xs h-9"
                    required
                  />
                </div>
              </div>

              {/* Email Address (Read-only login identity) */}
              <div className="space-y-1">
                <label htmlFor="profile-email" className="text-xs font-semibold text-slate-700">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="profile-email"
                    type="email"
                    value={currentUser?.email || ''}
                    readOnly
                    className="pl-9 text-xs h-9 bg-slate-50 text-slate-600 cursor-not-allowed"
                  />
                </div>
                <p className="text-[10px] text-slate-400">
                  Sign-in email is managed by your administrator.
                </p>
              </div>

              {/* Phone Number */}
              <div className="space-y-1">
                <label htmlFor="profile-phone" className="text-xs font-semibold text-slate-700">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="profile-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="+94 77 678 9012"
                    maxLength={30}
                    className="pl-9 text-xs h-9"
                  />
                </div>
              </div>

              {/* Birthday / Date of Birth */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label htmlFor="profile-birthday" className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <Cake className="h-3.5 w-3.5 text-amber-500" />
                    <span>Birthday / Date of Birth</span>
                  </label>
                  {birthDate && (
                    <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.2 rounded-full border border-amber-200">
                      {formatBirthDateLabel(birthDate, true)}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Calendar className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="profile-birthday"
                    type="date"
                    max={todayDate}
                    min="1900-01-01"
                    value={birthDate}
                    onChange={(e) => {
                      setBirthDate(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    className="pl-9 text-xs h-9 font-medium"
                  />
                </div>
                <p className="text-[10px] text-slate-400">Used for company birthday greetings and HR milestone tracking.</p>
              </div>

              {/* National ID / NIC */}
              <div className="space-y-1">
                <label htmlFor="profile-national-id" className="text-xs font-semibold text-slate-700">
                  National ID / NIC
                </label>
                <div className="relative">
                  <CreditCard className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="profile-national-id"
                    value={nationalId}
                    onChange={(e) => {
                      setNationalId(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="199216702981"
                    maxLength={30}
                    className="pl-9 text-xs h-9 font-mono"
                  />
                </div>
              </div>

              {/* Territory / Area (Read-only) */}
              <div className="space-y-1">
                <label htmlFor="profile-area" className="text-xs font-semibold text-slate-700">
                  Assigned Territory / Area
                </label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="profile-area"
                    value={displayedArea}
                    readOnly
                    className="pl-9 text-xs h-9 bg-slate-50 text-slate-600 cursor-not-allowed"
                  />
                </div>
              </div>

              {/* Address (Full width) */}
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="profile-address" className="text-xs font-semibold text-slate-700">
                  Residential / Field Address
                </label>
                <Input
                  id="profile-address"
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="No. 45, Temple Road, Colombo 03"
                  maxLength={500}
                  className="text-xs h-9"
                />
              </div>
            </div>

            {/* Actions */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleReset}
                disabled={isSaving}
                className="text-xs gap-1.5 h-9 font-semibold"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSaving}
                className="bg-primary hover:bg-primary-hover text-white text-xs gap-1.5 h-9 font-semibold shadow-xs"
              >
                <Save className="h-3.5 w-3.5" />
                {isSaving ? 'Updating...' : 'Save / Update Profile'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* 3b. Change My Password (All Authenticated Users) */}
      <Card className="rounded-2xl sm:rounded-3xl border-slate-200/90 shadow-xs">
        <CardHeader className="pb-3 border-b border-slate-100">
          <CardTitle className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Lock className="h-4 w-4 text-primary" />
            <span>Change My Password</span>
          </CardTitle>
          <p className="text-xs text-slate-500 mt-0.5">
            Updating your password will sign out all active sessions and require signing in again.
          </p>
        </CardHeader>
        <CardContent className="p-4 sm:p-6">
          <form onSubmit={handleChangeOwnPassword} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label htmlFor="current-password" className="text-xs font-semibold text-slate-700">
                  Current Password *
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="current-password"
                    type={showCurrentPassword ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="pl-9 pr-9 text-xs h-9"
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPassword((prev) => !prev)}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                    aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'}
                  >
                    {showCurrentPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="new-password" className="text-xs font-semibold text-slate-700">
                  New Password *
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="pl-9 pr-9 text-xs h-9"
                    autoComplete="new-password"
                    minLength={8}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                    aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="confirm-new-password" className="text-xs font-semibold text-slate-700">
                  Confirm New Password *
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="confirm-new-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="pl-9 pr-9 text-xs h-9"
                    autoComplete="new-password"
                    minLength={8}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={isChangingPassword}
                className="bg-slate-900 hover:bg-slate-800 text-white text-xs gap-1.5 h-9 font-semibold shadow-xs"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {isChangingPassword ? 'Changing Password...' : 'Change Password'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* 4. Activity Log Section */}
      <Card className="rounded-2xl sm:rounded-3xl border-slate-200/90 shadow-xs">
        <CardHeader className="pb-3 border-b border-slate-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-semibold text-slate-900 flex items-center gap-2 flex-wrap">
                <Activity className="h-4 w-4 text-emerald-600" />
                <span>My Activity Log &amp; Audit Trail</span>
                <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                  {activityTotal}
                </span>
                {activityFromDate && activityToDate && (
                  <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    {formatDate(activityFromDate)} – {formatDate(activityToDate)}
                  </span>
                )}
              </CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                Showing your recent activity over the past 1 month.
              </p>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-6 space-y-4">
          {/* Activity Filter Chips & Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
              {(
                [
                  { label: 'All', value: 'ALL' },
                  { label: 'Orders', value: 'ORDER' },
                  { label: 'Payments', value: 'PAYMENT' },
                  { label: 'Quotations', value: 'QUOTATION' },
                  { label: 'Account', value: 'ACCOUNT' },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.value}
                  type="button"
                  onClick={() => {
                    setActivityCategory(chip.value);
                    setActivityPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap text-xs ${
                    activityCategory === chip.value
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                placeholder="Search activity records..."
                value={activitySearch}
                onChange={(e) => {
                  setActivitySearch(e.target.value);
                  setActivityPage(1);
                }}
                className="pl-8 text-xs h-8"
              />
            </div>
          </div>

          {/* Activity Cards List */}
          {loadingActivities ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading activity records...</div>
          ) : activities.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-slate-50 border border-slate-100">
              <Activity className="h-8 w-8 text-slate-300 mx-auto mb-2" />
              <div className="text-xs font-semibold text-slate-700">No activity records found</div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {activitySearch || activityCategory !== 'ALL'
                  ? 'Try adjusting your search query or filter.'
                  : 'No activities recorded in the last 1 month.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-2.5">
                {activities.map((act) => {
                  const link =
                    act.category === 'ORDER' && act.entityId ? `/orders/${act.entityId}` : undefined;
                  const getCategoryIcon = () => {
                    switch (act.category) {
                      case 'ORDER':
                        return <ShoppingCart className="h-4 w-4 text-primary" />;
                      case 'PAYMENT':
                        return <CreditCard className="h-4 w-4 text-blue-600" />;
                      case 'QUOTATION':
                        return <FileSpreadsheet className="h-4 w-4 text-amber-600" />;
                      default:
                        return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
                    }
                  };

                  const getCategoryBg = () => {
                    switch (act.category) {
                      case 'ORDER':
                        return 'bg-primary-light';
                      case 'PAYMENT':
                        return 'bg-blue-50';
                      case 'QUOTATION':
                        return 'bg-amber-50';
                      default:
                        return 'bg-emerald-50';
                    }
                  };

                  return (
                    <div
                      key={act.id}
                      onClick={() => link && navigate(link)}
                      className={`p-3 sm:p-3.5 rounded-2xl border border-slate-200/90 bg-white transition-all shadow-2xs flex items-start gap-3 ${
                        link ? 'hover:bg-slate-50/70 hover:shadow-xs cursor-pointer' : ''
                      }`}
                    >
                      <div className={`h-9 w-9 rounded-xl ${getCategoryBg()} flex items-center justify-center shrink-0 mt-0.5 shadow-2xs`}>
                        {getCategoryIcon()}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-xs font-bold text-slate-900">{act.title}</span>
                          <Badge variant="outline" className="text-[10px] px-2 py-0.5 rounded-full font-semibold text-slate-600">
                            {act.entityLabel}
                          </Badge>
                        </div>

                        <p className="text-xs text-slate-600 mt-1">{act.description}</p>

                        <div className="flex items-center gap-1 mt-2 pt-1.5 border-t border-slate-100 text-[11px] text-slate-400">
                          <Clock className="h-3 w-3" />
                          <span>{formatDateTime(act.createdAt)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <PaginationControls
                currentPage={activityPage}
                totalItems={activityTotal}
                pageSize={activityPageSize}
                onPageChange={setActivityPage}
                onPageSizeChange={(size) => {
                  setActivityPageSize(size);
                  setActivityPage(1);
                }}
              />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
