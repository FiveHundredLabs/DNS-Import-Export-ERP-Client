import { useState, useMemo, useEffect, useCallback, FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { isAxiosError } from 'axios';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  User as UserIcon,
  Mail,
  Shield,
  MapPin,
  Calendar,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  ShieldAlert,
  Map,
  KeyRound,
  Clock,
} from "lucide-react";

import { User, UserRole } from "../../types/auth";
import { useAuth } from "../../hooks/useAuth";
import { authService } from "../../services/AuthService";
import { useUsers } from "../../hooks/useUsers";
import { useAreas } from "../../hooks/useAreas";
import { rolesApi } from "../../api/roles/roles.api";
import { Role } from "../../api/roles/roles.types";
import { usersApi } from "../../api/users/users.api";
import { userQueryKeys } from "../../api/users/users.hooks";
import {
  CreateUserPayload,
  UpdateUserPayload,
} from "../../api/users/users.types";
import { ApiErrorResponse } from "../../api/axios";

import { PageHeader } from "../../components/common/PageHeader";
import { UserAvatar } from "../../components/common/UserAvatar";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Select } from "../../components/ui/select";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "../../components/ui/dialog";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "../../components/ui/table";
import { ConfirmButton } from "../../components/ui/confirm-button";

// Helper to determine if a role code requires area assignment
function isAreaApplicableRole(roleCode?: string): boolean {
  if (!roleCode) return false;
  const normalized = roleCode.toUpperCase().replace(/\s+/g, "_");
  return normalized === "SALES_REP" || normalized === "AREA_MANAGER";
}

function isCashierRole(roleCode?: string): boolean {
  const normalized = roleCode?.toUpperCase();
  return normalized === 'SHOWROOM_CASHIER' || normalized === 'CASHIER';
}

const DEFAULT_ASSIGNABLE_ROLES: Role[] = [
  { id: "role-sales-rep", name: "Sales Representative", code: "SALES_REP" },
  { id: "role-area-mgr", name: "Area Manager", code: "AREA_MANAGER" },
  { id: "role-sales-mgr", name: "Sales Manager", code: "SALES_MANAGER" },
  { id: "role-finance-mgr", name: "Finance Manager", code: "FINANCE_MANAGER" },
  { id: "role-finance-off", name: "Finance Officer", code: "FINANCE_OFFICER" },
  {
    id: "role-purch-mgr",
    name: "Purchasing Manager",
    code: "PURCHASING_MANAGER",
  },
  {
    id: "role-purch-off",
    name: "Purchasing Officer",
    code: "PURCHASING_OFFICER",
  },
  {
    id: "role-showroom-mgr",
    name: "Showroom Manager",
    code: "SHOWROOM_MANAGER",
  },
  {
    id: "role-showroom-cash",
    name: "Showroom Cashier",
    code: "SHOWROOM_CASHIER",
  },
  { id: "role-stock-mgr", name: "Stock Manager", code: "STOCK_MANAGER" },
  { id: "role-stock-keep", name: "Stock Keeper", code: "STOCK_KEEPER" },
];

// Color badges for the 13 defined roles
function getRoleBadgeClasses(roleCode?: string): string {
  switch (roleCode) {
    case "DIRECTOR":
      return "bg-purple-100 text-purple-800 border border-purple-200";
    case "MANAGER":
      return "bg-blue-100 text-blue-800 border border-blue-200";
    case "SALES_MANAGER":
      return "bg-indigo-100 text-indigo-800 border border-indigo-200";
    case "AREA_MANAGER":
      return "bg-amber-100 text-amber-800 border border-amber-200";
    case "SALES_REP":
      return "bg-emerald-100 text-emerald-800 border border-emerald-200";
    case "FINANCE_MANAGER":
      return "bg-rose-100 text-rose-800 border border-rose-200";
    case "FINANCE_OFFICER":
      return "bg-pink-100 text-pink-800 border border-pink-200";
    case "PURCHASING_MANAGER":
    case "PURCHASING_OFFICER":
      return "bg-teal-100 text-teal-800 border border-teal-200";
    case "SHOWROOM_MANAGER":
    case "SHOWROOM_CASHIER":
      return "bg-violet-100 text-violet-800 border border-violet-200";
    case "STOCK_MANAGER":
    case "STOCK_KEEPER":
      return "bg-orange-100 text-orange-800 border border-orange-200";
    default:
      return "bg-slate-100 text-slate-700 border border-slate-200";
  }
}

function generateRandomPassword(length = 12): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%&*";
  const all = upper + lower + digits + symbols;
  const safeLength = Math.min(14, Math.max(8, length));

  const randomIndex = (max: number) => {
    if (typeof crypto !== "undefined" && crypto.getRandomValues) {
      const arr = new Uint32Array(1);
      crypto.getRandomValues(arr);
      return arr[0] % max;
    }
    return Math.floor(Math.random() * max);
  };

  const chars = [
    upper[randomIndex(upper.length)],
    lower[randomIndex(lower.length)],
    digits[randomIndex(digits.length)],
    symbols[randomIndex(symbols.length)],
  ];
  while (chars.length < safeLength) {
    chars.push(all[randomIndex(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

function getEmailDeliveryBadge(user: User) {
  const status = user.emailDeliveryStatus || "NOT_SENT";
  const detail = user.lastEmailError || undefined;

  switch (status) {
    case "DELIVERED":
      return (
        <span
          title={
            user.lastEmailEventAt
              ? `Delivered at ${new Date(user.lastEmailEventAt).toLocaleString()}`
              : "Email delivered"
          }
          className="erp-badge-success"
        >
          <CheckCircle2 className="h-3 w-3 text-emerald-500" />
          Delivered
        </span>
      );
    case "BOUNCED":
      return (
        <div className="space-y-0.5">
          <span
            title={detail || "Email could not be delivered (bounced)"}
            className="erp-badge-danger"
          >
            <AlertTriangle className="h-3 w-3 text-rose-500" />
            Not Delivered
          </span>
          <p
            className="text-[11px] text-rose-600 max-w-[200px]"
            title={detail || "Invalid or unreachable email address"}
          >
            Invalid or unreachable email address
          </p>
        </div>
      );
    case "COMPLAINED":
      return (
        <div className="space-y-0.5">
          <span
            title={detail || "Recipient marked email as spam"}
            className="erp-badge-danger"
          >
            <ShieldAlert className="h-3 w-3 text-rose-500" />
            Not Delivered
          </span>
          <p className="text-[11px] text-rose-600 max-w-[200px]">
            Marked as spam by recipient
          </p>
        </div>
      );
    case "FAILED":
      return (
        <div className="space-y-0.5">
          <span
            title={detail || "Could not send email"}
            className="erp-badge-danger"
          >
            <XCircle className="h-3 w-3 text-rose-500" />
            Not Delivered
          </span>
          <p className="text-[11px] text-rose-600 max-w-[200px]" title={detail}>
            Could not send email
          </p>
        </div>
      );
    case "DELAYED":
      return (
        <span
          title={detail || "Delivery temporarily delayed"}
          className="erp-badge-warning"
        >
          <Clock className="h-3 w-3 text-amber-500" />
          Delayed
        </span>
      );
    case "SENT":
      return (
        <span
          title={
            user.lastEmailSentAt
              ? `Sent at ${new Date(user.lastEmailSentAt).toLocaleString()} — awaiting delivery confirmation`
              : "Sent — awaiting delivery confirmation"
          }
          className="erp-badge-info"
        >
          <Mail className="h-3 w-3 text-sky-500" />
          Sent
        </span>
      );
    default:
      return <span className="erp-badge-neutral">Not Sent</span>;
  }
}

export function TeamListPage() {
  const queryClient = useQueryClient();
  const { currentUser } = useAuth();
  const isDirector = currentUser?.role === "DIRECTOR";
  const {
    users,
    rawUsers,
    loading: usersLoading,
    error,
    refetch,
    createUser,
    updateUser,
    deleteUser,
    changeStatus,
    changeRole,
  } = useUsers();
  const { areas } = useAreas();

  // Assignable roles dynamically fetched & cached via TanStack Query
  const isAuthorized =
    !currentUser ||
    currentUser?.role === "DIRECTOR" ||
    currentUser?.role === "MANAGER";

  const { data: queriedRoles, isLoading: loadingRoles } = useQuery({
    queryKey: ["roles", "assignable", currentUser?.role],
    queryFn: async () => {
      try {
        return await rolesApi.getAssignableRoles();
      } catch {
        const all = await rolesApi.listRoles();
        return currentUser?.role === "MANAGER"
          ? all.filter((r) => r.code !== "DIRECTOR" && r.code !== "MANAGER")
          : all;
      }
    },
    enabled: isAuthorized,
    staleTime: 5 * 60_000,
    retry: false,
  });

  const assignableRoles = useMemo(
    () => queriedRoles ?? [],
    [queriedRoles],
  );

  // Filters state
  const [search, setSearch] = useState("");
  const [selectedRoleFilter, setSelectedRoleFilter] = useState("ALL");
  const [selectedAreaFilter, setSelectedAreaFilter] = useState("ALL");
  const [selectedStatusFilter, setSelectedStatusFilter] = useState("ALL");

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAreaModalOpen, setIsAreaModalOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isEmailSyncModalOpen, setIsEmailSyncModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  // Form states
  const [createForm, setCreateForm] = useState({
    fullName: "",
    displayName: "",
    email: "",
    tempPassword: "",
    roleId: "role-sales-rep",
    areaId: "",
    joinedDate: new Date().toISOString().split("T")[0],
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingCashierPrerequisite, setIsCheckingCashierPrerequisite] = useState(false);

  // Edit form state
  const [editForm, setEditForm] = useState({
    fullName: "",
    displayName: "",
    joinedDate: "",
    areaId: "",
    roleId: "",
  });

  // Area quick assignment state
  const [quickAreaId, setQuickAreaId] = useState("");

  // Director password change modal state
  const [passwordForm, setPasswordForm] = useState({
    newPassword: "",
    confirmPassword: "",
  });
  const [showTargetNewPassword, setShowTargetNewPassword] = useState(false);
  const [showTargetConfirmPassword, setShowTargetConfirmPassword] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [isSyncingEmailStatus, setIsSyncingEmailStatus] = useState(false);
  const [emailSyncResult, setEmailSyncResult] = useState<{
    checked: number;
    updated: number;
    syncedAt: string;
  } | null>(null);
  const [emailSyncError, setEmailSyncError] = useState<string | null>(null);
  const [emailSyncFilter, setEmailSyncFilter] = useState<
    "ALL" | "FAILED" | "DELIVERED" | "SENT" | "NOT_SENT"
  >("ALL");

  // Only active areas can be newly assigned; preserve currently assigned area for existing users
  const activeAreas = useMemo(() => {
    return areas.filter((a) => (a.status || "ACTIVE") === "ACTIVE");
  }, [areas]);

  const editSelectableAreas = useMemo(() => {
    return areas.filter(
      (a) => (a.status || "ACTIVE") === "ACTIVE" || a.id === editForm.areaId,
    );
  }, [areas, editForm.areaId]);

  const quickSelectableAreas = useMemo(() => {
    return areas.filter(
      (a) => (a.status || "ACTIVE") === "ACTIVE" || a.id === quickAreaId,
    );
  }, [areas, quickAreaId]);

  const verifyShowroomManagerExists = useCallback(async (): Promise<boolean> => {
    try {
      const response = await usersApi.listUsers({ roleCode: 'SHOWROOM_MANAGER', page: 1, pageSize: 1 });
      const existingCount = response.meta?.total ?? response.data?.length ?? 0;
      if (existingCount < 1) {
        toast.error('Create a Showroom Manager account before creating a Cashier account.');
        return false;
      }
      return true;
    } catch {
      toast.error('Could not verify whether a Showroom Manager exists. Refresh and try again before creating a Cashier account.');
      return false;
    }
  }, []);

  // Check which active user with role AREA_MANAGER is currently assigned to each area
  const getAreaManagerOccupant = useCallback(
    (areaId: string, excludeUserId?: string) => {
      return users.find(
        (u) =>
          u.areaId === areaId &&
          u.id !== excludeUserId &&
          u.isActive !== false &&
          ((typeof u.role === 'object' && u.role ? (u.role as any).code : u.role) === 'AREA_MANAGER' || (u as any).roleCode === 'AREA_MANAGER'),
      );
    },
    [users],
  );

  // Ensure createForm.roleId defaults to SALES_REP once roles load
  useEffect(() => {
    if (queriedRoles && queriedRoles.length > 0 && !createForm.roleId) {
      const salesRepRole =
        queriedRoles.find((r) => r.code === "SALES_REP") || queriedRoles[0];
      setCreateForm((prev) => ({ ...prev, roleId: salesRepRole.id }));
    }
  }, [queriedRoles, createForm.roleId]);

  // Selected role for Create Modal conditional logic
  const selectedCreateRole = useMemo(() => {
    return assignableRoles.find(
      (r) => r.id === createForm.roleId || r.code === createForm.roleId,
    );
  }, [assignableRoles, createForm.roleId]);

  const showAreaInCreate = isAreaApplicableRole(selectedCreateRole?.code);

  const bouncedUsers = useMemo(() => {
    if (!isDirector) return [];
    return users.filter(
      (u) =>
        u.emailDeliveryStatus === "BOUNCED" ||
        u.emailDeliveryStatus === "COMPLAINED" ||
        u.emailDeliveryStatus === "FAILED",
    );
  }, [isDirector, users]);

  // Filtered users
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      // Role filter
      if (selectedRoleFilter !== "ALL" && u.role !== selectedRoleFilter) {
        return false;
      }
      // Area filter
      if (selectedAreaFilter !== "ALL" && u.areaId !== selectedAreaFilter) {
        return false;
      }
      // Status filter
      if (selectedStatusFilter !== "ALL") {
        const userStatus = u.status || (u.isActive ? "ACTIVE" : "INACTIVE");
        if (userStatus !== selectedStatusFilter) return false;
      }
      // Search filter
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchesName = (u.fullName || u.name).toLowerCase().includes(q);
        const matchesDisplay = (u.displayName || "").toLowerCase().includes(q);
        const matchesEmail = u.email.toLowerCase().includes(q);
        const matchesArea = (u.areaName || "").toLowerCase().includes(q);
        const matchesRole = u.role.toLowerCase().includes(q);
        if (
          !matchesName &&
          !matchesDisplay &&
          !matchesEmail &&
          !matchesArea &&
          !matchesRole
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    users,
    selectedRoleFilter,
    selectedAreaFilter,
    selectedStatusFilter,
    search,
  ]);

  // Handlers
  const handleOpenCreateModal = () => {
    const defaultRoleId =
      assignableRoles.length > 0
        ? assignableRoles.find((r) => r.code === "SALES_REP")?.id ||
          assignableRoles[0].id
        : "role-sales-rep";
    setCreateForm({
      fullName: "",
      displayName: "",
      email: "",
      tempPassword: generateRandomPassword(12),
      roleId: defaultRoleId,
      areaId: "",
      joinedDate: new Date().toISOString().split("T")[0],
    });
    setShowPassword(false);
    setIsCheckingCashierPrerequisite(false);
    setIsCreateModalOpen(true);
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (
      !createForm.fullName.trim() ||
      !createForm.email.trim() ||
      !createForm.tempPassword
    ) {
      toast.error("Please fill in all required fields.");
      return;
    }
    if (createForm.tempPassword.length < 8) {
      toast.error("Temporary password must be at least 8 characters long.");
      return;
    }

    if (showAreaInCreate && createForm.areaId && selectedCreateRole?.code === 'AREA_MANAGER') {
      const occupant = getAreaManagerOccupant(createForm.areaId);
      if (occupant) {
        toast.error(`Area already has an assigned Area Manager (${occupant.name}). Each Area can have only ONE Area Manager.`);
        return;
      }
    }

    setIsSubmitting(true);
    try {
      if (isCashierRole(selectedCreateRole?.code) && !(await verifyShowroomManagerExists())) {
        return;
      }

      const payload: CreateUserPayload = {
        fullName: createForm.fullName.trim(),
        displayName:
          createForm.displayName.trim() || createForm.fullName.trim(),
        email: createForm.email.trim().toLowerCase(),
        tempPassword: createForm.tempPassword,
        roleId: createForm.roleId,
        areaId:
          showAreaInCreate && createForm.areaId ? createForm.areaId : null,
        joinedDate: createForm.joinedDate,
      };

      const createdUser = await createUser(payload);
      if (createdUser.welcomeEmailSent) {
        toast.success(
          `User "${payload.displayName}" created. Sign-in details were emailed to ${createdUser.email}.`,
        );
      } else {
        toast.warning(
          `User "${payload.displayName}" was created, but the welcome email was not sent. Check SMTP settings.`,
        );
      }
      setIsCreateModalOpen(false);
    } catch (err: unknown) {
      const msg = isAxiosError<ApiErrorResponse>(err)
        ? err.response?.data?.message || err.message
        : "Failed to create user.";
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenEditModal = (user: User) => {
    setSelectedUser(user);
    const rawUser = rawUsers.find((r) => r.id === user.id);
    const currentRoleId =
      (typeof rawUser?.role === "object" && rawUser.role ? rawUser.role.id : rawUser?.roleId) ||
      user.roleId ||
      "";
    setEditForm({
      fullName: user.fullName || user.name,
      displayName: user.displayName || user.name,
      joinedDate: user.joinedDate || "",
      areaId: user.areaId || "",
      roleId: currentRoleId,
    });
    setIsEditModalOpen(true);
  };

  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    const rawUser = rawUsers.find((r) => r.id === selectedUser.id);
    const originalRoleId =
      (typeof rawUser?.role === "object" && rawUser.role ? rawUser.role.id : rawUser?.roleId) ||
      selectedUser.roleId ||
      "";
    const selectedEditRole = assignableRoles.find((role) => role.id === editForm.roleId);
    if (editForm.roleId !== originalRoleId && isCashierRole(selectedEditRole?.code)) {
      setIsCheckingCashierPrerequisite(true);
      try {
        if (!(await verifyShowroomManagerExists())) return;
      } finally {
        setIsCheckingCashierPrerequisite(false);
      }
    }
    const isEditingAM = ((typeof selectedUser.role === 'object' && selectedUser.role ? (selectedUser.role as any).code : selectedUser.role) === 'AREA_MANAGER' || (selectedUser as any).roleCode === 'AREA_MANAGER');
    if (isEditingAM && editForm.areaId && editForm.areaId !== selectedUser.areaId) {
      const occupant = getAreaManagerOccupant(editForm.areaId, selectedUser.id);
      if (occupant) {
        toast.error(`Area already has an assigned Area Manager (${occupant.name}). Each Area can have only ONE Area Manager.`);
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const updatedAt =
        rawUser?.updatedAt ||
        selectedUser.updatedAt ||
        new Date().toISOString();

      const payload: UpdateUserPayload = {
        fullName: editForm.fullName.trim(),
        displayName: editForm.displayName.trim(),
        joinedDate: editForm.joinedDate || undefined,
        areaId: isAreaApplicableRole(selectedUser.role)
          ? editForm.areaId || null
          : undefined,
        updatedAt,
      };

      const updatedUser = await updateUser(selectedUser.id, payload);
      if (
        editForm.roleId &&
        editForm.roleId !== originalRoleId &&
        selectedUser.id !== currentUser?.id
      ) {
        await changeRole(
          selectedUser.id,
          editForm.roleId,
          updatedUser.updatedAt || updatedAt,
        );
      }
      toast.success(`User updated successfully.`);
      setIsEditModalOpen(false);
    } catch (err: unknown) {
      const msg = isAxiosError<ApiErrorResponse>(err)
        ? err.response?.data?.message || err.message
        : "Failed to update user.";
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenAreaModal = (user: User) => {
    setSelectedUser(user);
    setQuickAreaId(user.areaId || "");
    setIsAreaModalOpen(true);
  };

  const handleOpenPasswordModal = (user: User) => {
    setSelectedUser(user);
    setPasswordForm({ newPassword: "", confirmPassword: "" });
    setShowTargetNewPassword(false);
    setShowTargetConfirmPassword(false);
    setIsPasswordModalOpen(true);
  };

  const handleClosePasswordModal = () => {
    setIsPasswordModalOpen(false);
    setPasswordForm({ newPassword: "", confirmPassword: "" });
    setShowTargetNewPassword(false);
    setShowTargetConfirmPassword(false);
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;

    if (passwordForm.newPassword.length < 8) {
      toast.error("New password must be at least 8 characters long.");
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error("New password and confirmation do not match.");
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const result = await authService.adminChangeUserPassword(
        selectedUser.id,
        passwordForm.newPassword,
      );
      await queryClient.invalidateQueries({ queryKey: userQueryKeys.lists() });
      handleClosePasswordModal();
      toast.success(
        result.emailSent
          ? `Password updated for ${result.email}. An email notification was sent and active sessions were signed out.`
          : `Password updated for ${result.email}. Active sessions were signed out (email notification could not be sent).`,
      );
    } catch (err: unknown) {
      const msg = isAxiosError<ApiErrorResponse>(err)
        ? err.response?.data?.message || err.message
        : err instanceof Error
          ? err.message
          : "Failed to update user password.";
      toast.error(msg);
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleQuickAreaSubmit = async () => {
    if (!selectedUser) return;

    const isQuickAM = selectedUser && ((typeof selectedUser.role === 'object' && selectedUser.role ? (selectedUser.role as any).code : selectedUser.role) === 'AREA_MANAGER' || (selectedUser as any).roleCode === 'AREA_MANAGER');
    if (isQuickAM && quickAreaId && quickAreaId !== selectedUser.areaId) {
      const occupant = getAreaManagerOccupant(quickAreaId, selectedUser.id);
      if (occupant) {
        toast.error(`Area already has an assigned Area Manager (${occupant.name}). Each Area can have only ONE Area Manager.`);
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const rawUser = rawUsers.find((r) => r.id === selectedUser.id);
      const updatedAt =
        rawUser?.updatedAt ||
        selectedUser.updatedAt ||
        new Date().toISOString();

      await updateUser(selectedUser.id, {
        areaId: quickAreaId || null,
        updatedAt,
      });

      const assignedArea = areas.find((a) => a.id === quickAreaId);
      toast.success(
        quickAreaId
          ? `Assigned area "${assignedArea?.name || "Area"}" to ${selectedUser.name}.`
          : `Removed area assignment for ${selectedUser.name}.`,
      );
      setIsAreaModalOpen(false);
    } catch (err: unknown) {
      const msg = isAxiosError<ApiErrorResponse>(err)
        ? err.response?.data?.message || err.message
        : "Failed to update area assignment.";
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSyncEmailStatuses = async () => {
    setIsSyncingEmailStatus(true);
    setEmailSyncError(null);
    try {
      const result = await usersApi.syncAllEmailStatuses();
      await queryClient.invalidateQueries({ queryKey: userQueryKeys.lists() });
      setEmailSyncResult({
        checked: result.checked,
        updated: result.updated,
        syncedAt: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      });
    } catch (err: unknown) {
      const msg = isAxiosError<ApiErrorResponse>(err)
        ? err.response?.data?.message || err.message
        : err instanceof Error
          ? err.message
          : "Unable to sync email statuses right now.";
      setEmailSyncError(msg);
      toast.error(msg);
    } finally {
      setIsSyncingEmailStatus(false);
    }
  };

  const handleOpenEmailSyncModal = () => {
    setEmailSyncFilter(bouncedUsers.length > 0 ? "FAILED" : "ALL");
    setIsEmailSyncModalOpen(true);
    void handleSyncEmailStatuses();
  };

  const emailDeliveryStats = useMemo(() => {
    let delivered = 0;
    let sent = 0;
    let failed = 0;
    let notSent = 0;
    for (const user of users) {
      const status = user.emailDeliveryStatus || "NOT_SENT";
      if (status === "DELIVERED") delivered += 1;
      else if (status === "SENT" || status === "DELAYED") sent += 1;
      else if (
        status === "BOUNCED" ||
        status === "COMPLAINED" ||
        status === "FAILED"
      ) {
        failed += 1;
      } else {
        notSent += 1;
      }
    }
    return { delivered, sent, failed, notSent };
  }, [users]);

  const emailSyncModalUsers = useMemo(() => {
    const rank = (u: User) => {
      const st = u.emailDeliveryStatus || "NOT_SENT";
      if (st === "BOUNCED" || st === "COMPLAINED" || st === "FAILED") return 0;
      if (st === "DELAYED") return 1;
      if (st === "SENT") return 2;
      if (st === "DELIVERED") return 3;
      return 4;
    };
    return [...users]
      .filter((user) => {
        const st = user.emailDeliveryStatus || "NOT_SENT";
        if (emailSyncFilter === "FAILED") {
          return st === "BOUNCED" || st === "COMPLAINED" || st === "FAILED";
        }
        if (emailSyncFilter === "DELIVERED") return st === "DELIVERED";
        if (emailSyncFilter === "SENT") return st === "SENT" || st === "DELAYED";
        if (emailSyncFilter === "NOT_SENT") return st === "NOT_SENT";
        return true;
      })
      .sort((a, b) => rank(a) - rank(b));
  }, [users, emailSyncFilter]);

  const handleToggleStatus = async (user: User) => {
    try {
      const rawUser = rawUsers.find((r) => r.id === user.id);
      const updatedAt =
        rawUser?.updatedAt || user.updatedAt || new Date().toISOString();
      const nextStatus = user.isActive ? "INACTIVE" : "ACTIVE";

      await changeStatus(user.id, nextStatus, updatedAt);
      toast.success(`User "${user.name}" status changed to ${nextStatus}.`);
    } catch (err: unknown) {
      const msg = isAxiosError<ApiErrorResponse>(err)
        ? err.response?.data?.message || err.message
        : "Failed to change user status.";
      toast.error(msg);
    }
  };

  const handleDeleteUser = async (id: string, name: string) => {
    try {
      await deleteUser(id);
      toast.success(`User "${name}" deleted.`);
    } catch (err: unknown) {
      const msg = isAxiosError<ApiErrorResponse>(err)
        ? err.response?.data?.message || err.message
        : "Failed to delete user.";
      toast.error(msg);
    }
  };

  // If unauthorized, block access cleanly
  if (!isAuthorized) {
    return (
      <div className="w-full py-16 flex flex-col items-center justify-center text-center">
        <div className="h-16 w-16 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mb-4">
          <ShieldAlert className="h-8 w-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-800">Access Restricted</h2>
        <p className="mt-2 text-sm text-slate-500 max-w-md">
          Only users with Director or Manager roles are authorized to access
          User Management.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <PageHeader
        title="User Management"
        breadcrumbs={[
          { label: "Administration" },
          { label: "Team Management" },
        ]}
        actions={
          <div className="flex items-center gap-2">
            {isDirector && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleOpenEmailSyncModal}
                disabled={usersLoading}
                className="gap-1.5 border-purple-200 text-purple-700 hover:bg-purple-50 hover:text-purple-800"
              >
                <Mail className={`h-3.5 w-3.5 ${isSyncingEmailStatus ? "animate-pulse" : ""}`} />
                Sync Email Status
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={usersLoading}
              className="gap-1.5"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${usersLoading ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
            <Button
              onClick={handleOpenCreateModal}
              aria-label="Add Team Member"
              className="gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow-xs font-semibold"
            >
              <Plus className="h-4 w-4" /> Create User
            </Button>
          </div>
        }
      />

      {/* Top Filter Bar */}
      <div className="erp-filter-bar">
        {/* Search */}
        <div className="flex-1 min-w-[240px] max-w-sm">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="team-directory-search"
              name="team-directory-search"
              type="search"
              autoComplete="off"
              data-lpignore="true"
              data-1p-ignore="true"
              data-form-type="other"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search team by name, email, or area..."
              className="pl-9 h-9 text-sm"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Status Pills */}
          <div className="hidden sm:flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200 text-xs font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setSelectedStatusFilter("ALL")}
              className={`px-2.5 py-1 rounded-md transition ${selectedStatusFilter === "ALL" ? "bg-white text-slate-900 shadow-2xs font-semibold" : "hover:text-slate-900"}`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setSelectedStatusFilter("ACTIVE")}
              className={`px-2.5 py-1 rounded-md transition ${selectedStatusFilter === "ACTIVE" ? "bg-white text-emerald-700 shadow-2xs font-semibold" : "hover:text-slate-900"}`}
            >
              Active
            </button>
            <button
              type="button"
              onClick={() => setSelectedStatusFilter("INACTIVE")}
              className={`px-2.5 py-1 rounded-md transition ${selectedStatusFilter === "INACTIVE" ? "bg-white text-slate-700 shadow-2xs font-semibold" : "hover:text-slate-900"}`}
            >
              Inactive
            </button>
          </div>

          {/* Area Filter Combobox */}
          <div className="w-64">
            <Select
              value={selectedAreaFilter}
              onChange={(e) => setSelectedAreaFilter(e.target.value)}
              className="h-9 text-sm"
            >
              <option value="ALL">All Areas (Show All)</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.code})
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      {/* Users Table */}
      <div className="erp-table-container">
        <Table>
          <TableHeader>
            <TableRow className="erp-table-header-row">
              <TableHead className="font-semibold text-slate-700 py-3.5">
                User
              </TableHead>
              <TableHead className="font-semibold text-slate-700 py-3.5">
                Role
              </TableHead>
              <TableHead className="font-semibold text-slate-700 py-3.5">
                Area Assignment
              </TableHead>
              <TableHead className="font-semibold text-slate-700 py-3.5">
                Joined Date
              </TableHead>
              <TableHead className="font-semibold text-slate-700 py-3.5">
                Status
              </TableHead>
              <TableHead className="text-right font-semibold text-slate-700 py-3.5">
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {usersLoading ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="text-center py-16 text-slate-500"
                >
                  <div className="flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="h-6 w-6 animate-spin text-blue-600" />
                    <span className="text-sm font-medium">
                      Loading system users...
                    </span>
                  </div>
                </TableCell>
              </TableRow>
            ) : filteredUsers.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="text-center py-16 text-slate-500"
                >
                  <div className="flex flex-col items-center justify-center gap-1.5">
                    <UserIcon className="h-8 w-8 text-slate-300" />
                    <p className="font-semibold text-slate-700">
                      No users found
                    </p>
                    <p className="text-xs text-slate-400">
                      Try adjusting your search criteria or create a new user.
                    </p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              filteredUsers.map((user) => {
                const isSalesRepOrAreaMgr = isAreaApplicableRole(user.role);
                const isSeededDirectorAdmin = user.role === "DIRECTOR";
                const roleBadgeClass = getRoleBadgeClasses(user.role);
                const formattedRole = user.role.replace(/_/g, " ");

                return (
                  <TableRow
                    key={user.id}
                    className="group hover:bg-slate-50/60 transition-colors border-b border-slate-100"
                  >
                    {/* User Info */}
                    <TableCell className="py-3">
                      <div className="flex items-center gap-3">
                        <UserAvatar
                          src={user.avatarUrl || user.avatar}
                          name={user.name}
                          initialsCount={1}
                          className="h-9 w-9 bg-blue-50 text-blue-700 border border-blue-200/60 text-sm"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">
                            {user.name}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {user.email}
                          </p>
                        </div>
                      </div>
                    </TableCell>

                    {/* Role Badge */}
                    <TableCell className="py-3">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold uppercase tracking-wide ${roleBadgeClass}`}
                      >
                        {formattedRole}
                      </span>
                    </TableCell>

                    {/* Area: ONLY displayed for Sales Rep and Area Manager */}
                    <TableCell className="py-3">
                      {isSalesRepOrAreaMgr ? (
                        user.areaName ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-sky-50 text-sky-700 border border-sky-200">
                            <MapPin className="h-3 w-3 text-sky-500 shrink-0" />
                            {user.areaName}
                          </span>
                        ) : (
                          <span className="italic text-xs text-slate-400">
                            Unassigned
                          </span>
                        )
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </TableCell>

                    {/* Joined Date */}
                    <TableCell className="py-3 text-xs text-slate-600">
                      {user.joinedDate ? user.joinedDate.split("T")[0] : "—"}
                    </TableCell>

                    {/* Status */}
                    <TableCell className="py-3">
                      {user.isActive ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                          <XCircle className="h-3 w-3 text-slate-400" />
                          Inactive
                        </span>
                      )}
                    </TableCell>

                    {/* Actions */}
                    <TableCell className="text-right py-3">
                      <div className="flex items-center justify-end gap-1">
                        {/* Quick Area Assignment button for Sales Rep / Area Manager */}
                        {isSalesRepOrAreaMgr && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleOpenAreaModal(user)}
                            title="Assign or Change Area"
                            className="h-8 px-2 text-xs text-sky-600 hover:text-sky-700 hover:bg-sky-50 gap-1"
                          >
                            <Map className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Area</span>
                          </Button>
                        )}

                        {/* Edit User Details */}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleOpenEditModal(user)}
                          title="Edit User Details"
                          className="h-8 w-8 text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>

                        {!isSeededDirectorAdmin && (
                          <>
                            {/* Director: Change User Password */}
                            {currentUser?.role === "DIRECTOR" &&
                              user.id !== currentUser?.id && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleOpenPasswordModal(user)}
                                  title="Change User Password"
                                  aria-label={`Change password for ${user.name}`}
                                  className="h-8 w-8 text-slate-500 hover:text-purple-600 hover:bg-purple-50"
                                >
                                  <KeyRound className="h-3.5 w-3.5" />
                                </Button>
                              )}

                            {/* Toggle Status (Active / Inactive) */}
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleToggleStatus(user)}
                              title={
                                user.isActive
                                  ? "Deactivate Account"
                                  : "Activate Account"
                              }
                              className={`h-8 w-8 ${
                                user.isActive
                                  ? "text-slate-400 hover:text-amber-600 hover:bg-amber-50"
                                  : "text-slate-400 hover:text-emerald-600 hover:bg-emerald-50"
                              }`}
                            >
                              {user.isActive ? (
                                <XCircle className="h-3.5 w-3.5" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                            </Button>

                            {/* Soft Delete User */}
                            <ConfirmButton
                              variant="ghost"
                              size="icon"
                              confirmTitle="Delete User Account?"
                              confirmMessage={`Are you sure you want to deactivate and remove ${user.name}? This will revoke all active sessions.`}
                              confirmLabel="Delete User"
                              confirmVariant="destructive"
                              onConfirm={() => handleDeleteUser(user.id, user.name)}
                              className="h-8 w-8 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </ConfirmButton>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* ── CREATE USER MODAL ── */}
      <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
        <div className="sm:max-w-[540px]">
          <DialogHeader className="mb-4">
            <DialogTitle
              className="text-xl font-bold text-slate-800"
              aria-label="Add Team Member"
            >
              Create User{" "}
              <span className="text-sm font-normal text-slate-400">
                / Add Team Member
              </span>
            </DialogTitle>
            <p className="text-xs text-slate-500 mt-1">
              Provide account credentials and system role. Only permitted roles
              for your account are displayed.
            </p>
          </DialogHeader>

          <form onSubmit={(e) => e.preventDefault()} autoComplete="off" className="space-y-4">
            {/* Full Name & Display Name */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">
                  Full Name *
                </label>
                <Input
                  value={createForm.fullName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCreateForm((prev) => ({
                      ...prev,
                      fullName: val,
                      displayName: prev.displayName ? prev.displayName : val,
                    }));
                  }}
                  placeholder="e.g. Priyantha Jayasuriya"
                  required
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">
                  Display Name *
                </label>
                <Input
                  value={createForm.displayName}
                  onChange={(e) =>
                    setCreateForm({
                      ...createForm,
                      displayName: e.target.value,
                    })
                  }
                  placeholder="e.g. Priyantha"
                  required
                  className="h-9 text-sm"
                />
              </div>
            </div>

            {/* Email Address */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">
                Email Address *
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  name="create-user-email"
                  type="email"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  value={createForm.email}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, email: e.target.value })
                  }
                  placeholder="priyantha@dnserp.com"
                  required
                  className="pl-9 h-9 text-sm"
                />
              </div>
            </div>

            {/* Temporary Password */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  Temporary Password (min 8 characters) *
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setCreateForm((prev) => ({
                      ...prev,
                      tempPassword: generateRandomPassword(12),
                    }))
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700"
                >
                  <RefreshCw className="h-3 w-3" />
                  Generate Random
                </button>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  name="create-user-temp-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  value={createForm.tempPassword}
                  onChange={(e) =>
                    setCreateForm({
                      ...createForm,
                      tempPassword: e.target.value,
                    })
                  }
                  placeholder="Initial secure password"
                  required
                  minLength={8}
                  className="pl-9 pr-10 h-9 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  tabIndex={-1}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Role & Joined Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">
                  System Role *
                </label>
                <Select
                  aria-label="System Role"
                  value={createForm.roleId}
                  disabled={isCheckingCashierPrerequisite || isSubmitting}
                  onChange={async (e) => {
                    const newRoleId = e.target.value;
                    const r = assignableRoles.find(
                      (role) => role.id === newRoleId,
                    );
                    if (isCashierRole(r?.code)) {
                      setIsCheckingCashierPrerequisite(true);
                      try {
                        if (!(await verifyShowroomManagerExists())) return;
                      } finally {
                        setIsCheckingCashierPrerequisite(false);
                      }
                    }
                    const isArea = isAreaApplicableRole(r?.code);
                    setCreateForm((prev) => ({
                      ...prev,
                      roleId: newRoleId,
                      areaId: isArea ? prev.areaId : "",
                    }));
                  }}
                  className="h-9 text-sm"
                >
                  {assignableRoles.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
                </Select>
                {isCheckingCashierPrerequisite && (
                  <p className="text-[11px] text-slate-500" role="status">
                    Checking Showroom Manager availability…
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">
                  Date Joined *
                </label>
                <Input
                  type="date"
                  value={createForm.joinedDate}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, joinedDate: e.target.value })
                  }
                  required
                  className="h-9 text-sm"
                />
              </div>
            </div>

            {/* CONDITIONAL AREA ASSIGNMENT: Displayed ONLY for Sales Rep and Area Manager */}
            {showAreaInCreate && (
              <div className="p-3.5 bg-sky-50/70 border border-sky-200/80 rounded-xl space-y-1.5 transition-all">
                <label className="text-xs font-semibold text-sky-900 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-sky-600" />
                    Assign Operational Area
                  </span>
                  <span className="text-[11px] font-normal text-sky-600">
                    Mandatory for territory routing
                  </span>
                </label>
                <Select
                  value={createForm.areaId}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, areaId: e.target.value })
                  }
                  className="h-9 text-sm bg-white"
                >
                  <option value="">-- No Area Assigned (Optional) --</option>
                  {activeAreas.map((a) => {
                    const isAM = selectedCreateRole?.code === 'AREA_MANAGER';
                    const occupant = isAM ? getAreaManagerOccupant(a.id) : null;
                    return (
                      <option key={a.id} value={a.id} disabled={Boolean(occupant)}>
                        {a.name} ({a.code}){occupant ? ` — (Manager: ${occupant.name})` : ''}
                      </option>
                    );
                  })}
                </Select>
                <p className="text-[11px] text-sky-700">
                  Orders and customers mapped to this area will be linked to
                  this {selectedCreateRole?.name}.
                </p>
              </div>
            )}

            <DialogFooter className="pt-2 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateModalOpen(false)}
                disabled={isSubmitting || isCheckingCashierPrerequisite}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleCreateSubmit}
                disabled={isSubmitting || isCheckingCashierPrerequisite}
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold"
              >
                {isSubmitting ? "Creating User..." : "Create User"}
              </Button>
            </DialogFooter>
          </form>
        </div>
      </Dialog>

      {/* ── EDIT USER MODAL ── */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <div className="sm:max-w-[500px]">
          <DialogHeader className="mb-4">
            <DialogTitle className="text-xl font-bold text-slate-800">
              Edit User Profile
            </DialogTitle>
            <p className="text-xs text-slate-500 mt-1">
              Update personal details and area assignment for{" "}
              {selectedUser?.name}.
            </p>
          </DialogHeader>

          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">
                Full Name *
              </label>
              <Input
                value={editForm.fullName}
                onChange={(e) =>
                  setEditForm({ ...editForm, fullName: e.target.value })
                }
                required
                className="h-9 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">
                Display Name *
              </label>
              <Input
                value={editForm.displayName}
                onChange={(e) =>
                  setEditForm({ ...editForm, displayName: e.target.value })
                }
                required
                className="h-9 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">
                Date Joined
              </label>
              <Input
                type="date"
                value={editForm.joinedDate}
                onChange={(e) =>
                  setEditForm({ ...editForm, joinedDate: e.target.value })
                }
                className="h-9 text-sm"
              />
            </div>

            {selectedUser && selectedUser.id !== currentUser?.id && assignableRoles.length > 0 && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">
                  Role
                </label>
                <Select
                  aria-label="User role"
                  value={editForm.roleId}
                  disabled={isCheckingCashierPrerequisite || isSubmitting}
                  onChange={async (e) => {
                    const nextRoleId = e.target.value;
                    const nextRole = assignableRoles.find((role) => role.id === nextRoleId);
                    if (nextRoleId !== editForm.roleId && isCashierRole(nextRole?.code)) {
                      setIsCheckingCashierPrerequisite(true);
                      try {
                        if (!(await verifyShowroomManagerExists())) return;
                      } finally {
                        setIsCheckingCashierPrerequisite(false);
                      }
                    }
                    setEditForm((previous) => ({ ...previous, roleId: nextRoleId }));
                  }}
                  className="h-9 text-sm bg-white"
                >
                  {!assignableRoles.some((r) => r.id === editForm.roleId) && editForm.roleId && (
                    <option value={editForm.roleId}>Current Role (Protected)</option>
                  )}
                  {assignableRoles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.code})
                    </option>
                  ))}
                </Select>
                {isCheckingCashierPrerequisite && (
                  <p className="text-[11px] text-slate-500" role="status">
                    Checking Showroom Manager availability…
                  </p>
                )}
              </div>
            )}

            {/* Conditional Area Field in Edit */}
            {selectedUser && isAreaApplicableRole(selectedUser.role) && (
              <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl space-y-1">
                <label className="text-xs font-semibold text-sky-900 flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-sky-600" />
                  Assigned Area
                </label>
                <Select
                  value={editForm.areaId}
                  onChange={(e) =>
                    setEditForm({ ...editForm, areaId: e.target.value })
                  }
                  className="h-9 text-sm bg-white"
                >
                  <option value="">-- No Area Assigned (Unassigned) --</option>
                  {editSelectableAreas.map((a) => {
                    const isAM =
                      selectedUser &&
                      ((typeof selectedUser.role === 'object' && selectedUser.role
                        ? (selectedUser.role as any).code
                        : selectedUser.role) === 'AREA_MANAGER' ||
                        (selectedUser as any).roleCode === 'AREA_MANAGER');
                    const occupant = isAM ? getAreaManagerOccupant(a.id, selectedUser?.id) : null;
                    return (
                      <option key={a.id} value={a.id} disabled={Boolean(occupant)}>
                        {a.name} ({a.code}) {a.status === 'INACTIVE' ? '(Inactive)' : ''}
                        {occupant ? ` — (Manager: ${occupant.name})` : ''}
                      </option>
                    );
                  })}
                </Select>
              </div>
            )}

            <DialogFooter className="pt-2 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditModalOpen(false)}
                disabled={isSubmitting || isCheckingCashierPrerequisite}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || isCheckingCashierPrerequisite}
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold"
              >
                {isSubmitting ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </div>
      </Dialog>

      {/* ── QUICK ASSIGN AREA MODAL ── */}
      <Dialog open={isAreaModalOpen} onOpenChange={setIsAreaModalOpen}>
        <div className="sm:max-w-[420px]">
          <DialogHeader className="mb-4">
            <DialogTitle className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <MapPin className="h-5 w-5 text-sky-600" />
              Assign Area: {selectedUser?.name}
            </DialogTitle>
            <p className="text-xs text-slate-500 mt-1">
              Select an operational sales area for this{" "}
              {selectedUser?.role.replace(/_/g, " ")}.
            </p>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Select Area
              </label>
              <Select
                value={quickAreaId}
                onChange={(e) => setQuickAreaId(e.target.value)}
                className="h-9 text-sm"
              >
                <option value="">-- No Area Assigned (Unassigned) --</option>
                {quickSelectableAreas.map((a) => {
                  const isAM =
                    selectedUser &&
                    ((typeof selectedUser.role === 'object' && selectedUser.role
                      ? (selectedUser.role as any).code
                      : selectedUser.role) === 'AREA_MANAGER' ||
                      (selectedUser as any).roleCode === 'AREA_MANAGER');
                  const occupant = isAM ? getAreaManagerOccupant(a.id, selectedUser?.id) : null;
                  return (
                    <option key={a.id} value={a.id} disabled={Boolean(occupant)}>
                      {a.name} ({a.code}) {a.status === 'INACTIVE' ? '(Inactive)' : ''}
                      {occupant ? ` — (Manager: ${occupant.name})` : ''}
                    </option>
                  );
                })}
              </Select>
            </div>
          </div>

          <DialogFooter className="pt-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsAreaModalOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleQuickAreaSubmit}
              disabled={isSubmitting}
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold"
            >
              {isSubmitting ? "Updating..." : "Update Area"}
            </Button>
          </DialogFooter>
        </div>
      </Dialog>

      {/* ── CHANGE USER PASSWORD MODAL (DIRECTOR ONLY) ── */}
      <Dialog
        open={isPasswordModalOpen}
        onOpenChange={(open) => {
          if (!open) handleClosePasswordModal();
        }}
      >
        <div className="sm:max-w-[440px]">
          <DialogHeader className="mb-4">
            <DialogTitle className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-purple-600" />
              Change Password: {selectedUser?.name}
            </DialogTitle>
            <p className="text-xs text-slate-500 mt-1">
              Set a new password for {selectedUser?.email}. Active sessions will be signed out and an email notification will be sent.
            </p>
          </DialogHeader>

          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div className="space-y-1">
              <label
                htmlFor="team-new-password"
                className="text-xs font-semibold text-slate-700"
              >
                New Password (min 8 characters) *
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="team-new-password"
                  type={showTargetNewPassword ? "text" : "password"}
                  value={passwordForm.newPassword}
                  onChange={(e) =>
                    setPasswordForm((prev) => ({
                      ...prev,
                      newPassword: e.target.value,
                    }))
                  }
                  placeholder="Enter new password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="pl-9 pr-10 h-9 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowTargetNewPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label={
                    showTargetNewPassword
                      ? "Hide new password"
                      : "Show new password"
                  }
                  tabIndex={-1}
                >
                  {showTargetNewPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="team-confirm-password"
                className="text-xs font-semibold text-slate-700"
              >
                Confirm New Password *
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="team-confirm-password"
                  type={showTargetConfirmPassword ? "text" : "password"}
                  value={passwordForm.confirmPassword}
                  onChange={(e) =>
                    setPasswordForm((prev) => ({
                      ...prev,
                      confirmPassword: e.target.value,
                    }))
                  }
                  placeholder="Re-enter new password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="pl-9 pr-10 h-9 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowTargetConfirmPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label={
                    showTargetConfirmPassword
                      ? "Hide confirm password"
                      : "Show confirm password"
                  }
                  tabIndex={-1}
                >
                  {showTargetConfirmPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <DialogFooter className="pt-2 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleClosePasswordModal}
                disabled={isUpdatingPassword}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isUpdatingPassword}
                className="bg-purple-700 hover:bg-purple-800 text-white font-semibold gap-1.5"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {isUpdatingPassword ? "Updating..." : "Update Password"}
              </Button>
            </DialogFooter>
          </form>
        </div>
      </Dialog>

      {/* ── EMAIL SYNC STATUS MODAL (DIRECTOR ONLY) ── */}
      {isDirector && (
        <Dialog
          open={isEmailSyncModalOpen}
          onOpenChange={setIsEmailSyncModalOpen}
          className="max-w-2xl"
        >
          <div className="space-y-4">
            <DialogHeader className="mb-1">
              <div className="flex items-start justify-between gap-3 pr-6">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-700 border border-purple-200/70">
                    <Mail className="h-4 w-4" />
                  </span>
                  <div>
                    <DialogTitle className="text-base font-bold text-slate-900">
                      Email Sync Status
                    </DialogTitle>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isSyncingEmailStatus
                        ? "Checking latest email delivery statuses..."
                        : emailSyncResult
                          ? `Checked ${emailSyncResult.checked} account${emailSyncResult.checked === 1 ? "" : "s"} · Updated ${emailSyncResult.updated} · Synced at ${emailSyncResult.syncedAt}`
                          : "Overview of team account email delivery statuses."}
                    </p>
                  </div>
                </div>
              </div>
            </DialogHeader>

            {emailSyncError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
              >
                <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{emailSyncError}</span>
              </div>
            )}

            {/* Compact Delivery Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/50 px-3 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                  Delivered
                </p>
                <p className="mt-0.5 font-mono text-xl font-bold text-emerald-900 tabular-nums">
                  {emailDeliveryStats.delivered}
                </p>
              </div>
              <div className="rounded-xl border border-sky-200/70 bg-sky-50/50 px-3 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-700">
                  Sent
                </p>
                <p className="mt-0.5 font-mono text-xl font-bold text-sky-900 tabular-nums">
                  {emailDeliveryStats.sent}
                </p>
              </div>
              <div className="rounded-xl border border-rose-200/70 bg-rose-50/50 px-3 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-rose-700">
                  Not Delivered
                </p>
                <p className="mt-0.5 font-mono text-xl font-bold text-rose-900 tabular-nums">
                  {emailDeliveryStats.failed}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                  Not Sent
                </p>
                <p className="mt-0.5 font-mono text-xl font-bold text-slate-800 tabular-nums">
                  {emailDeliveryStats.notSent}
                </p>
              </div>
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Filter email sync results"
                className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 text-xs font-medium"
              >
                {(
                  [
                    { id: "ALL", label: `All (${users.length})` },
                    { id: "FAILED", label: `Not Delivered (${emailDeliveryStats.failed})` },
                    { id: "DELIVERED", label: `Delivered (${emailDeliveryStats.delivered})` },
                    { id: "SENT", label: `Sent (${emailDeliveryStats.sent})` },
                    { id: "NOT_SENT", label: `Not Sent (${emailDeliveryStats.notSent})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setEmailSyncFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                      emailSyncFilter === tab.id
                        ? "bg-white text-slate-900 shadow-2xs font-semibold"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Clean Accounts List */}
            <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 bg-white">
              {isSyncingEmailStatus && !emailSyncResult ? (
                <div className="py-10 flex flex-col items-center justify-center gap-2 text-slate-500">
                  <RefreshCw className="h-5 w-5 animate-spin text-purple-600" />
                  <span className="text-xs font-medium">
                    Synchronizing email statuses...
                  </span>
                </div>
              ) : emailSyncModalUsers.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  {emailSyncFilter === "FAILED"
                    ? "All sent emails were delivered without issues."
                    : "No accounts match this filter."}
                </div>
              ) : (
                emailSyncModalUsers.map((user) => (
                  <div
                    key={user.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {user.name}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {user.email}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      {getEmailDeliveryBadge(user)}
                    </div>
                  </div>
                ))
              )}
            </div>

            <DialogFooter className="gap-2 border-t border-slate-100 pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleSyncEmailStatuses()}
                disabled={isSyncingEmailStatus}
                className="gap-1.5 border-purple-200 text-purple-700 hover:bg-purple-50 hover:text-purple-800"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isSyncingEmailStatus ? "animate-spin" : ""}`}
                />
                {isSyncingEmailStatus ? "Refreshing..." : "Refresh"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setIsEmailSyncModalOpen(false)}
              >
                Close
              </Button>
            </DialogFooter>
          </div>
        </Dialog>
      )}
    </div>
  );
}
