import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CustomerOnboardingPage } from '../features/customers/CustomerOnboardingPage';
import { Sidebar } from '../components/common/Sidebar';
import * as authHook from '../hooks/useAuth';

function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

// Mock Sonner toast
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

describe('Customer onboarding loyalty and credit terms', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Mock as SALES_MANAGER who can access Step 2 directly
    vi.spyOn(authHook, 'useAuth').mockReturnValue({
      currentUser: {
        id: 'usr-sm',
        name: 'Sales Manager User',
        role: 'SALES_MANAGER',
        email: 'salesmanager@dns.lk',
      },
      role: 'SALES_MANAGER',
      isAuthenticated: true,
      login: vi.fn(),
      logout: vi.fn(),
      hasPermission: vi.fn().mockReturnValue(true),
      canAccessRoute: vi.fn().mockReturnValue(true),
    } as any);
  });

  it('does NOT render Customer Classification dropdown anywhere in Step 2', async () => {
    renderWithProviders(<CustomerOnboardingPage />);

    // Switch to Step 2
    const step2Button = screen.getByRole('button', { name: /Step 2: Commercial & Routing/i });
    fireEvent.click(step2Button);

    // Assert "Customer Classification" is NOT in the document
    expect(screen.queryByText('Customer Classification')).not.toBeInTheDocument();
    expect(screen.queryByText('Authorized Dealer')).not.toBeInTheDocument();
    expect(screen.queryByText('Showroom Outlet')).not.toBeInTheDocument();

    // Loyalty Tier, Area Manager, and Assigned Sales Representative ARE rendered
    expect(screen.getByText('Loyalty Tier')).toBeInTheDocument();
    expect(screen.getByText('Area Manager')).toBeInTheDocument();
    expect(screen.getByText('Assigned Sales Representative')).toBeInTheDocument();

    // Verify discount fields are NOT in the document
    expect(screen.queryByText('Default Standard Discount (%)')).not.toBeInTheDocument();
    expect(screen.queryByText('Maximum Allowed Discount (%)')).not.toBeInTheDocument();

    // Verify descriptive sub-texts are NOT in the document
    expect(screen.queryByText(/Can be assigned later if pending territory confirmation/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Field rep responsible for routine orders and collections/i)).not.toBeInTheDocument();
  });

  function openCommercialStep() {
    renderWithProviders(<CustomerOnboardingPage />);
    fireEvent.click(screen.getByRole('button', { name: /Step 2: Commercial & Routing/i }));
    return screen.getByTestId('loyalty-tier-select');
  }

  it('keeps the entered credit days when Premium is selected', () => {
    const tier = openCommercialStep();
    const creditDays = screen.getByDisplayValue('30');
    fireEvent.change(creditDays, { target: { value: '37' } });
    fireEvent.change(tier, { target: { value: 'PREMIUM' } });
    expect(tier).toHaveValue('PREMIUM');
    expect(creditDays).toHaveValue(37);
  });

  it('keeps the entered credit limit and leaves approval routing to the server when selecting Platinum', () => {
    const tier = openCommercialStep();
    const creditLimit = screen.getByDisplayValue('500000');
    fireEvent.change(creditLimit, { target: { value: '615000' } });
    fireEvent.change(tier, { target: { value: 'PLATINUM' } });
    expect(tier).toHaveValue('PLATINUM');
    expect(creditLimit).toHaveValue(615000);
    expect(screen.getByText(/server checks the current credit policy/i)).toBeInTheDocument();
  });

  it('keeps the edited terms when switching back to New', () => {
    const tier = openCommercialStep();
    fireEvent.change(tier, { target: { value: 'PREMIUM' } });
    const creditDays = screen.getByDisplayValue('30');
    const creditLimit = screen.getByDisplayValue('500000');
    fireEvent.change(creditDays, { target: { value: '18' } });
    fireEvent.change(creditLimit, { target: { value: '200000' } });
    fireEvent.change(tier, { target: { value: 'NEW' } });
    expect(tier).toHaveValue('NEW');
    expect(creditDays).toHaveValue(18);
    expect(creditLimit).toHaveValue(200000);
  });

  it('requires an Area Manager before submitting commercial terms', () => {
    openCommercialStep();
    fireEvent.click(screen.getByRole('button', { name: 'Submit Commercial Terms' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Select an Area Manager');
  });

  it('highlights ONLY Customer Onboarding as active in the sidebar when on /customers/onboarding (Customer Master remains inactive)', () => {
    render(
      <MemoryRouter initialEntries={['/customers/onboarding']}>
        <Sidebar isOpen={true} onClose={() => {}} />
      </MemoryRouter>
    );

    const onboardingLink = screen.getByRole('link', { name: /Customer Onboarding/i });
    const masterLink = screen.getByRole('link', { name: /Customer Master/i });

    // The wrapper of Customer Onboarding has active styling (bg-slate-100)
    expect(onboardingLink.closest('.group')).toHaveClass('bg-slate-100');
    // The wrapper of Customer Master does NOT have active styling
    expect(masterLink.closest('.group')).not.toHaveClass('bg-slate-100');
  });
});
