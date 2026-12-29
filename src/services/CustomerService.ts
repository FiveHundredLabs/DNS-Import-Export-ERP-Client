import { customersApi } from '../api/customers/customers.api';
import { type Customer as ApiCustomer, UpdateCustomerPayload } from '../api/customers/customers.types';
import { Customer, CommercialTerms, CustomerApprovalStage, CustomerStatus } from '../types/customer';
import { PaginatedResult } from '../types/common';
import { CustomerFilters } from '../repositories/ICustomerRepository';
import { User } from '../types/auth';

export function mapBackendCustomer(c: ApiCustomer): Customer {
  return {
    ...c,
    id: c.id,
    code: c.customerCode || c.id.slice(0, 8).toUpperCase(),
    customerCode: c.customerCode,
    name: c.displayName,
    displayName: c.displayName,
    companyName: c.companyName || undefined,
    type: c.customerType || 'DEALER',
    customerType: c.customerType || 'DEALER',
    areaId: c.areaId || '',
    areaName: c.area?.areaName || '',
    assignedRepId: c.salesRepId || '',
    assignedRepName: c.salesRep?.fullName || '',
    salesRepId: c.salesRepId,
    areaManagerId: c.areaManagerId,
    contactPerson: c.contactPerson,
    phone: c.primaryContactNumber,
    primaryContactNumber: c.primaryContactNumber,
    whatsappNumber: c.whatsappNumber || undefined,
    secondaryPhone: c.secondaryContactNumber || undefined,
    email: c.email,
    address: c.registrationAddress,
    registrationAddress: c.registrationAddress,
    tinNumber: c.tinNumber || undefined,
    vatNumber: c.vatNumber || undefined,
    creditPeriod: c.creditPeriod ?? 30,
    creditLimit: c.creditLimit == null ? 500000 : Number(c.creditLimit),
    commercialTerms: {
      creditLimit: c.creditLimit == null ? 500000 : Number(c.creditLimit),
      creditDays: c.creditPeriod ?? 30,
      paymentTermNotes: c.paymentTermNotes || undefined,
    },
    financials: {
      totalOutstanding: 0,
      currentDue: 0,
      nearDue: 0,
      overdue: 0,
      availableCredit: c.creditLimit == null ? 500000 : Number(c.creditLimit),
    },
    approvalStage: c.approvalStage as CustomerApprovalStage,
    status: c.status as CustomerStatus,
    loyaltyLevel: c.loyaltyLevel,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

export class CustomerService {
  private repo?: any;

  constructor(repo?: any) {
    this.repo = repo;
  }

  async listCustomers(filters?: CustomerFilters): Promise<PaginatedResult<Customer>> {
    if (this.repo?.getAll) {
      return this.repo.getAll(filters);
    }
    if (this.repo?.list) {
      return this.repo.list(filters);
    }

    const res = await customersApi.listCustomers({
      page: filters?.page || 1,
      pageSize: filters?.pageSize ? Math.min(filters.pageSize, 100) : 20,
      search: filters?.search,
      areaId: filters?.areaId,
      salesRepId: filters?.salesRepId || filters?.assignedRepId,
      approvalStage: filters?.approvalStage as any,
      customerType: filters?.type as any,
    });

    return {
      data: res.data.map(mapBackendCustomer),
      total: res.meta.total,
      page: res.meta.page,
      pageSize: res.meta.pageSize,
      totalPages: res.meta.totalPages,
    };
  }

  async getCustomer(id: string): Promise<Customer | null> {
    if (this.repo?.getById) {
      return this.repo.getById(id);
    }
    if (this.repo?.findById) {
      return this.repo.findById(id);
    }

    try {
      const c = await customersApi.getCustomerById(id);
      return mapBackendCustomer(c);
    } catch {
      return null;
    }
  }

  async createCustomer(
    data: Omit<Customer, 'id' | 'createdAt' | 'updatedAt' | 'financials'>,
    user?: User
  ): Promise<Customer> {
    if (this.repo?.create) {
      return this.repo.create(data);
    }

    const created = await customersApi.createCustomerStep1({
      displayName: data.displayName || data.name,
      companyName: data.companyName || data.displayName || data.name,
      contactPerson: data.contactPerson || data.displayName || data.name,
      email: data.email,
      primaryContactNumber: data.primaryContactNumber || data.phone,
      whatsappNumber: data.whatsappNumber || data.primaryContactNumber || data.phone,
      secondaryContactNumber: data.secondaryContactNumber || data.secondaryPhone || undefined,
      registrationAddress: data.registrationAddress || data.address,
      areaId: data.areaId,
      tinNumber: data.tinNumber || data.taxNumber || undefined,
      vatNumber: data.vatNumber || undefined,
      customerType: data.customerType || data.type || 'DEALER',
    });

    return mapBackendCustomer(created);
  }

  async updateCustomer(id: string, updates: Partial<Customer>, _user?: User): Promise<Customer> {
    if (this.repo?.update) {
      return this.repo.update(id, updates);
    }

    if (updates.approvalStage === 'REJECT') {
      const rejected = await customersApi.rejectCustomer(id);
      return mapBackendCustomer(rejected);
    }

    const payload: UpdateCustomerPayload = {};
    if (updates.displayName || updates.name) payload.displayName = updates.displayName || updates.name;
    if (updates.companyName !== undefined) payload.companyName = updates.companyName;
    if (updates.contactPerson !== undefined) payload.contactPerson = updates.contactPerson;
    if (updates.email !== undefined && updates.email.trim()) payload.email = updates.email.trim();
    if (updates.primaryContactNumber || updates.phone) {
      payload.primaryContactNumber = updates.primaryContactNumber || updates.phone;
    }
    if (updates.whatsappNumber !== undefined && updates.whatsappNumber.trim()) {
      payload.whatsappNumber = updates.whatsappNumber.trim();
    }
    if (updates.secondaryContactNumber || updates.secondaryPhone) {
      payload.secondaryContactNumber = updates.secondaryContactNumber || updates.secondaryPhone;
    }
    if (updates.registrationAddress || updates.address) {
      payload.registrationAddress = updates.registrationAddress || updates.address;
    }
    if (updates.areaId) payload.areaId = updates.areaId;
    if (updates.assignedRepId || updates.salesRepId) {
      payload.salesRepId = updates.assignedRepId || updates.salesRepId || undefined;
    }
    if (updates.areaManagerId) payload.areaManagerId = updates.areaManagerId;
    if (updates.loyaltyLevel) payload.loyaltyLevel = updates.loyaltyLevel;
    if (updates.customerType || updates.type) {
      payload.customerType = (updates.customerType || updates.type) as any;
    }
    if (updates.tinNumber || updates.taxNumber) {
      payload.tinNumber = updates.tinNumber || updates.taxNumber;
    }
    if (updates.vatNumber !== undefined) payload.vatNumber = updates.vatNumber ?? undefined;
    if (updates.commercialTerms?.creditDays !== undefined) {
      payload.creditPeriod = updates.commercialTerms.creditDays;
    } else if (updates.creditPeriod !== undefined) {
      payload.creditPeriod = updates.creditPeriod ?? undefined;
    }
    if (updates.commercialTerms?.creditLimit !== undefined) {
      payload.creditLimit = updates.commercialTerms.creditLimit;
    } else if (updates.creditLimit !== undefined) {
      payload.creditLimit = updates.creditLimit == null ? undefined : Number(updates.creditLimit);
    }
    if (updates.commercialTerms?.paymentTermNotes !== undefined) {
      payload.paymentTermNotes = updates.commercialTerms.paymentTermNotes;
    }

    if (updates.approvalStage === 'APPROVED') {
      const approved = await customersApi.approveCustomer(
        id,
        Object.keys(payload).length > 0 ? { updates: payload } : undefined,
      );
      return mapBackendCustomer(approved);
    }

    const updated = await customersApi.updateCustomer(id, payload);
    return mapBackendCustomer(updated);
  }

  async setCommercialTerms(
    customerId: string,
    terms: CommercialTerms,
    user?: User
  ): Promise<{ customer: Customer; targetApprovalRole: string; isExceptional: boolean }> {
    if (user && !['SALES_MANAGER', 'MANAGER', 'DIRECTOR'].includes(user.role)) {
      throw new Error(`Role ${user.role} is not authorized to configure commercial terms`);
    }

    if ((this.repo?.getById || this.repo?.findById) && this.repo?.update) {
      const existing = this.repo.getById
        ? await this.repo.getById(customerId)
        : await this.repo.findById(customerId);
      if (!existing) throw new Error('Customer not found');
      const isExceptional = (terms.creditDays || 0) > 30 || (terms.creditLimit || 0) > 500000;
      const updated = await this.repo.update(customerId, { commercialTerms: terms });
      return {
        customer: updated,
        targetApprovalRole: isExceptional ? 'DIRECTOR' : 'MANAGER',
        isExceptional,
      };
    }

    const updated = await customersApi.updateCommercialTerms(customerId, {
      creditPeriod: terms.creditDays,
      creditLimit: terms.creditLimit,
      paymentTermNotes: terms.paymentTermNotes,
    });

    const isExceptional = (terms.creditDays || 0) > 30 || (terms.creditLimit || 0) > 500000;
    return {
      customer: mapBackendCustomer(updated),
      targetApprovalRole: isExceptional ? 'DIRECTOR' : 'MANAGER',
      isExceptional,
    };
  }

  async finalizeApproval(customerId: string, approved: boolean): Promise<Customer> {
    if (approved) {
      const res = await customersApi.approveCustomer(customerId);
      return mapBackendCustomer(res);
    } else {
      const res = await customersApi.rejectCustomer(customerId);
      return mapBackendCustomer(res);
    }
  }

  async deleteCustomer(id: string): Promise<void> {
    await customersApi.deleteCustomer(id);
  }
}

export const customerService = new CustomerService();
