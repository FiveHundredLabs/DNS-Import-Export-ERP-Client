import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSmartBack } from '../../hooks/useSmartBack';
import { useAuth } from '../../hooks/useAuth';
import { useDebounce } from '../../hooks/useDebounce';
import { authService } from '../../services/AuthService';
import { PaginationControls } from '../../components/common/PaginationControls';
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
  ExternalLink,
  RotateCcw,
  Sparkles,
  UploadCloud,
  Cake,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
} from 'lucide-react';

const AVATAR_PRESETS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
];

export function ProfilePage() {
  const navigate = useNavigate();
  const goBack = useSmartBack('/');
  const { currentUser, role } = useAuth();

  // Profile Form State
  const [name, setName] = useState(currentUser?.name || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [birthDate, setBirthDate] = useState(currentUser?.birthDate || '');
  const [nationalId, setNationalId] = useState(currentUser?.nationalId || '');
  const [address, setAddress] = useState(currentUser?.address || '');
  const [avatarUrl, setAvatarUrl] = useState(currentUser?.avatarUrl || '');
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const [customAvatarInput, setCustomAvatarInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);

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

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Full name cannot be empty');
      return;
    }
    setIsSaving(true);
    try {
      await authService.updateProfile({
        fullName: name.trim(),
        displayName: name.trim(),
        birthday: birthDate || undefined,
        profileImage: avatarUrl.trim() || undefined,
      });
      toast.success('Profile details updated successfully!');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update profile');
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
    } catch (err: any) {
      toast.error(err.message || 'Failed to change password');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleReset = () => {
    setName(currentUser?.name || '');
    setEmail(currentUser?.email || '');
    setPhone(currentUser?.phone || '');
    setBirthDate(currentUser?.birthDate || '1992-06-15');
    setNationalId(currentUser?.nationalId || '199216702981');
    setAddress(currentUser?.address || 'No. 45, Temple Road, Colombo 03');
    setAvatarUrl(currentUser?.avatarUrl || '');
    toast.info('Form reset to saved profile');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be under 5MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (dataUrl) {
        setAvatarUrl(dataUrl);
        setShowAvatarPicker(false);
        toast.success('Profile photo selected! Click "Save / Update Profile" to persist.');
      }
    };
    reader.readAsDataURL(file);
  };

  const initials = (name || currentUser?.name || 'User')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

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
          {role.replace('_', ' ')}
        </Badge>
      </div>

      {/* 2. Profile Photo & Info Hero Card */}
      <div className="rounded-2xl sm:rounded-3xl border border-slate-200/90 bg-gradient-to-br from-primary/[0.04] via-white to-slate-50/50 p-4 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6 text-center sm:text-left">
          {/* Avatar with Camera Action */}
          <div className="relative group shrink-0">
            <div className="h-20 w-20 sm:h-24 sm:w-24 rounded-2xl overflow-hidden bg-primary text-primary-foreground font-extrabold text-2xl flex items-center justify-center shadow-sm border-2 border-white ring-2 ring-primary/20">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={name}
                  className="h-full w-full object-cover"
                  onError={() => setAvatarUrl('')}
                />
              ) : (
                <span>{initials}</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowAvatarPicker((prev) => !prev)}
              className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full bg-slate-900 text-white flex items-center justify-center shadow-md hover:bg-primary transition-colors cursor-pointer border border-white"
              title="Change Profile Photo"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex-1 min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 truncate">{name || 'Your Name'}</h2>
            <p className="text-xs text-slate-500 mt-0.5 flex items-center justify-center sm:justify-start gap-1.5 flex-wrap">
              <Mail className="h-3 w-3 text-slate-400" />
              <span>{email}</span>
              <span>•</span>
              <MapPin className="h-3 w-3 text-rose-500" />
              <span>{currentUser?.areaName || 'Kelaniya Territory'}</span>
            </p>
            <div className="flex items-center justify-center sm:justify-start gap-2 mt-2.5 flex-wrap">
              <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-md">
                Emp ID: {currentUser?.id || 'usr-106'}
              </span>
              {birthDate && (
                <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-md border border-amber-200 flex items-center gap-1">
                  <Cake className="h-3 w-3 text-amber-600" />
                  Birthday: {new Date(birthDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                </span>
              )}
              <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-md border border-emerald-200">
                Active DNS Account
              </span>
            </div>
          </div>
        </div>

        {/* Avatar Preset & Custom Picker */}
        {showAvatarPicker && (
          <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 block">Choose an Avatar Photo</span>
              <span className="text-[11px] text-slate-400">Upload your own or choose a preset</span>
            </div>

            {/* Direct Device / Mobile Camera Upload */}
            <div className="flex items-center gap-2.5 flex-wrap p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-primary/30 bg-white hover:bg-primary/5 text-primary text-xs font-bold cursor-pointer shadow-2xs transition-colors">
                <UploadCloud className="h-4 w-4 text-primary" />
                <span>Upload Photo from Device / Camera</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              <span className="text-[11px] text-slate-500">Take a photo or choose from gallery (JPG, PNG)</span>
            </div>

            <div className="flex items-center gap-3 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => {
                  setAvatarUrl('');
                  setShowAvatarPicker(false);
                }}
                className={`h-11 w-11 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold flex items-center justify-center border-2 transition-all ${
                  !avatarUrl ? 'border-primary ring-2 ring-primary/20' : 'border-slate-200'
                }`}
                title="Use Initials"
              >
                Initials
              </button>
              {AVATAR_PRESETS.map((pUrl, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setAvatarUrl(pUrl);
                    setShowAvatarPicker(false);
                  }}
                  className={`h-11 w-11 rounded-xl overflow-hidden border-2 transition-all shrink-0 ${
                    avatarUrl === pUrl ? 'border-primary ring-2 ring-primary/20 scale-105' : 'border-slate-200'
                  }`}
                >
                  <img src={pUrl} alt={`Preset ${idx + 1}`} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <Input
                placeholder="Or paste an image URL..."
                value={customAvatarInput}
                onChange={(e) => setCustomAvatarInput(e.target.value)}
                className="text-xs h-8"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  if (customAvatarInput.trim()) {
                    setAvatarUrl(customAvatarInput.trim());
                    setCustomAvatarInput('');
                    setShowAvatarPicker(false);
                  }
                }}
                className="text-xs h-8"
              >
                Apply URL
              </Button>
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Full Name */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Full Name *</label>
                <div className="relative">
                  <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Kasun Wickramasinghe"
                    className="pl-9 text-xs h-9"
                    required
                  />
                </div>
              </div>

              {/* Email Address */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="rep.colombo@dnserp.com"
                    className="pl-9 text-xs h-9"
                  />
                </div>
              </div>

              {/* Phone Number */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Phone Number</label>
                <div className="relative">
                  <Phone className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+94 77 678 9012"
                    className="pl-9 text-xs h-9"
                  />
                </div>
              </div>

              {/* Birthday / Date of Birth */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <Cake className="h-3.5 w-3.5 text-amber-500" />
                    <span>Birthday / Date of Birth</span>
                  </label>
                  {birthDate && (
                    <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.2 rounded-full border border-amber-200">
                      {new Date(birthDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Calendar className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="pl-9 text-xs h-9 font-medium"
                  />
                </div>
                <p className="text-[10px] text-slate-400">Used for company birthday greetings and HR milestone tracking.</p>
              </div>

              {/* National ID / NIC */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">National ID / NIC</label>
                <div className="relative">
                  <CreditCard className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    value={nationalId}
                    onChange={(e) => setNationalId(e.target.value)}
                    placeholder="199216702981"
                    className="pl-9 text-xs h-9 font-mono"
                  />
                </div>
              </div>

              {/* Territory / Area (Read-only) */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Assigned Territory / Area</label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    value={currentUser?.areaName || 'Kelaniya'}
                    readOnly
                    className="pl-9 text-xs h-9 bg-slate-50 text-slate-600 cursor-not-allowed"
                  />
                </div>
              </div>

              {/* Address (Full width) */}
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-semibold text-slate-700">Residential / Field Address</label>
                <Input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="No. 45, Temple Road, Colombo 03"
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

      {/* 4. Activity Log Section (Requirement 6) */}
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
