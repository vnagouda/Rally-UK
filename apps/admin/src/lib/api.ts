import {
  StaffLoginInput,
  StaffAccountResponse,
  FacilityInput,
  SlotTemplateInput,
  PriceRuleInputContract,
  BookingRuleInput,
  CancellationPolicyInput,
  PlatformAllocationInput,
  ClubProfileInput,
  DaySheetResponseDto,
  DaySheetSlotDto,
  DaySheetCourtDto,
  BookingDetailResponseDto,
  CancelBookingResponseDto,
  CourtBlockDto,
  CourtBlockResponseDto,
  StripeStatusResponseDto,
  StripeConnectLinkResponseDto,
} from '@sportsapp/shared';

export interface ClubTransaction {
  id: string;
  clubId?: string;
  date: string;
  bookingId?: string;
  reference: string;
  playerName: string;
  type: 'charge' | 'joiner_payment' | 'booker_reimbursement' | 'refund';
  grossAmountPence: number;
  netAmountPence: number;
  status: 'succeeded' | 'pending' | 'failed' | 'refunded';
  stripePaymentIntentId?: string;
}

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/v1';

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
    public details?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function getClubToken(): string | null {
  return localStorage.getItem('club_token');
}

export function setClubSession(data: {
  token: string;
  clubId: string;
  staffAccount: {
    id: string;
    email: string;
    role: string;
    firstName?: string;
    lastName?: string;
  };
}) {
  localStorage.setItem('club_token', data.token);
  localStorage.setItem('club_id', data.clubId);
  localStorage.setItem('staff_account', JSON.stringify(data.staffAccount));
}

export function clearClubSession() {
  localStorage.removeItem('club_token');
  localStorage.removeItem('club_id');
  localStorage.removeItem('staff_account');
}

export function getCurrentStaff() {
  const raw = localStorage.getItem('staff_account');
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function getCurrentClubId(): string {
  return localStorage.getItem('club_id') || 'club_wrfc';
}

async function request<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getClubToken();
  const headers = new Headers(options.headers || {});

  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const url = `${API_BASE_URL}${endpoint}`;

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers,
    });
  } catch (err: any) {
    throw new ApiError(
      'NETWORK_ERROR',
      `Failed to connect to API server at ${url}: ${err.message}`,
      0
    );
  }

  if (res.status === 401) {
    clearClubSession();
    if (window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
  }

  let data: any = null;
  const contentType = res.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    try {
      data = await res.json();
    } catch {
      data = null;
    }
  } else {
    data = await res.text();
  }

  if (!res.ok) {
    const code = data?.error?.code || data?.statusCode || 'API_ERROR';
    const message = data?.error?.message || data?.message || res.statusText;
    const details = data?.error?.details || data?.details;
    throw new ApiError(code, message, res.status, details);
  }

  return data as T;
}

export const api = {
  // Auth
  async login(payload: StaffLoginInput): Promise<StaffAccountResponse> {
    return request<StaffAccountResponse>('/club/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Facilities (Courts)
  async getFacilities(clubId: string) {
    return request<any[]>(`/club/${clubId}/facilities`);
  },

  async createFacility(clubId: string, facility: FacilityInput) {
    return request<any>(`/club/${clubId}/facilities`, {
      method: 'POST',
      body: JSON.stringify(facility),
    });
  },

  async updateFacility(
    clubId: string,
    facilityId: string,
    updates: Partial<FacilityInput>
  ) {
    return request<any>(`/club/${clubId}/facilities/${facilityId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
  },

  async deleteFacility(clubId: string, facilityId: string) {
    return request<{ success: boolean }>(
      `/club/${clubId}/facilities/${facilityId}`,
      {
        method: 'DELETE',
      }
    );
  },

  // Slot Templates & Hours
  async getSlotTemplates(clubId: string) {
    return request<any[]>(`/club/${clubId}/slot-templates`);
  },

  async setSlotTemplates(clubId: string, templates: SlotTemplateInput[]) {
    return request<any[]>(`/club/${clubId}/slot-templates`, {
      method: 'PUT',
      body: JSON.stringify(templates),
    });
  },

  // Pricing Rules
  async getPriceRules(clubId: string) {
    return request<any[]>(`/club/${clubId}/price-rules`);
  },

  async setPriceRules(
    clubId: string,
    rules: PriceRuleInputContract[],
    operatingHours?: any
  ) {
    return request<any[]>(`/club/${clubId}/price-rules`, {
      method: 'PUT',
      body: JSON.stringify({ rules, operatingHours }),
    });
  },

  // Booking Rules
  async getBookingRules(clubId: string) {
    return request<any[]>(`/club/${clubId}/booking-rules`);
  },

  async setBookingRules(clubId: string, rules: BookingRuleInput[]) {
    return request<any[]>(`/club/${clubId}/booking-rules`, {
      method: 'PUT',
      body: JSON.stringify(rules),
    });
  },

  // Cancellation Policies
  async getCancellationPolicies(clubId: string) {
    return request<any[]>(`/club/${clubId}/cancellation-policies`);
  },

  async setCancellationPolicies(
    clubId: string,
    policies: CancellationPolicyInput[]
  ) {
    return request<any[]>(`/club/${clubId}/cancellation-policies`, {
      method: 'PUT',
      body: JSON.stringify(policies),
    });
  },

  // Platform Allocations
  async getPlatformAllocations(clubId: string) {
    return request<any[]>(`/club/${clubId}/platform-allocations`);
  },

  async createPlatformAllocation(
    clubId: string,
    data: PlatformAllocationInput
  ) {
    return request<any>(`/club/${clubId}/platform-allocations`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async deletePlatformAllocation(clubId: string, id: string) {
    return request<{ success: boolean }>(
      `/club/${clubId}/platform-allocations/${id}`,
      {
        method: 'DELETE',
      }
    );
  },

  // Club Profile & Settings
  async getProfile(clubId: string) {
    return request<any>(`/club/${clubId}/profile`);
  },

  async updateProfile(clubId: string, profile: Partial<ClubProfileInput>) {
    return request<any>(`/club/${clubId}/profile`, {
      method: 'PATCH',
      body: JSON.stringify(profile),
    });
  },

  async getSettings(clubId: string) {
    return request<any>(`/club/${clubId}/settings`);
  },

  async updateSettings(clubId: string, settings: any) {
    return request<any>(`/club/${clubId}/settings`, {
      method: 'PATCH',
      body: JSON.stringify(settings),
    });
  },

  // Day Sheet (Spec A03)
  async getDaySheet(clubId: string, date: string): Promise<DaySheetResponseDto> {
    return request<DaySheetResponseDto>(`/club/${clubId}/day-sheet?date=${encodeURIComponent(date)}`);
  },

  // Booking Detail & Operations (Spec A04)
  async getBookingDetail(clubId: string, bookingId: string): Promise<BookingDetailResponseDto> {
    return request<BookingDetailResponseDto>(`/club/${clubId}/bookings/${bookingId}`);
  },

  async cancelBookingByClub(
    clubId: string,
    bookingId: string,
    reason?: string
  ): Promise<CancelBookingResponseDto> {
    return request<CancelBookingResponseDto>(`/club/${clubId}/bookings/${bookingId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  async moveBookingCourt(
    clubId: string,
    bookingId: string,
    newFacilityId: string
  ): Promise<{ success: boolean; booking: BookingDetailResponseDto }> {
    return request<{ success: boolean; booking: BookingDetailResponseDto }>(
      `/club/${clubId}/bookings/${bookingId}/move`,
      {
        method: 'POST',
        body: JSON.stringify({ newFacilityId }),
      }
    );
  },

  async markAttendance(
    clubId: string,
    bookingId: string,
    status: 'attended' | 'no_show',
    notes?: string
  ): Promise<{ success: boolean; status: string }> {
    return request<{ success: boolean; status: string }>(
      `/club/${clubId}/bookings/${bookingId}/attendance`,
      {
        method: 'POST',
        body: JSON.stringify({ status, notes }),
      }
    );
  },

  // Court Blocks (Spec A05)
  async getBlocks(clubId: string, fromDate?: string, toDate?: string): Promise<CourtBlockDto[]> {
    const params = new URLSearchParams();
    if (fromDate) params.append('fromDate', fromDate);
    if (toDate) params.append('toDate', toDate);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return request<CourtBlockDto[]>(`/club/${clubId}/blocks${qs}`);
  },

  async createBlock(
    clubId: string,
    payload: {
      facilityId?: string;
      facilityIds?: string[];
      startsAt: string;
      endsAt: string;
      reason: string;
      note?: string;
      preview?: boolean;
      recurrenceRule?: string;
    }
  ): Promise<CourtBlockResponseDto> {
    return request<CourtBlockResponseDto>(`/club/${clubId}/blocks`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async previewBlock(
    clubId: string,
    payload: {
      facilityId?: string;
      facilityIds?: string[];
      startsAt: string;
      endsAt: string;
      reason: string;
      note?: string;
      recurrenceRule?: string;
    }
  ): Promise<CourtBlockResponseDto> {
    return request<CourtBlockResponseDto>(`/club/${clubId}/blocks?preview=true`, {
      method: 'POST',
      body: JSON.stringify({ ...payload, preview: true }),
    });
  },

  async deleteBlock(clubId: string, blockId: string): Promise<{ success: boolean }> {
    return request<{ success: boolean }>(`/club/${clubId}/blocks/${blockId}`, {
      method: 'DELETE',
    });
  },

  // Stripe Connect & Payments (Spec A12)
  async getStripeStatus(clubId: string): Promise<StripeStatusResponseDto> {
    return request<StripeStatusResponseDto>(`/club/${clubId}/stripe/status`);
  },

  async createStripeConnectLink(
    clubId: string,
    returnUrl?: string,
    refreshUrl?: string
  ): Promise<StripeConnectLinkResponseDto> {
    return request<StripeConnectLinkResponseDto>(`/club/${clubId}/stripe/connect-link`, {
      method: 'POST',
      body: JSON.stringify({ returnUrl, refreshUrl }),
    });
  },

  async getTransactions(clubId: string): Promise<ClubTransaction[]> {
    return request<ClubTransaction[]>(`/club/${clubId}/payments`);
  },

  // Platform Admin Endpoints (Spec A16, §8.5)
  async getAdminClubs(): Promise<{ clubs: any[] }> {
    return request<{ clubs: any[] }>('/admin/clubs');
  },

  async updateAdminClub(
    clubId: string,
    payload: {
      status?: 'pending' | 'active' | 'suspended';
      platformFeeBps?: number;
      platformFeeFixedPence?: number;
      reason?: string;
    }
  ): Promise<any> {
    return request<any>(`/admin/clubs/${clubId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async getAdminReports(status?: string): Promise<{ reports: any[] }> {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return request<{ reports: any[] }>(`/admin/reports${q}`);
  },

  async resolveAdminReport(
    reportId: string,
    payload: { status: 'in_review' | 'actioned' | 'dismissed'; resolutionNote?: string }
  ): Promise<any> {
    return request<any>(`/admin/reports/${reportId}/resolve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async sanctionUser(
    userId: string,
    payload: { action: 'warn' | 'suspend' | 'ban'; reason: string; durationDays?: number }
  ): Promise<any> {
    return request<any>(`/admin/users/${userId}/sanction`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async voidRating(ratingId: string, reason: string): Promise<any> {
    return request<any>(`/admin/ratings/${ratingId}/void`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  async getAuditLogs(): Promise<{ auditLogs: any[] }> {
    return request<{ auditLogs: any[] }>('/admin/audit-logs');
  },

  async getPlatformConfig(): Promise<{ config: Record<string, any> }> {
    return request<{ config: Record<string, any> }>('/admin/config');
  },

  async updatePlatformConfig(payload: Record<string, any>): Promise<{ config: Record<string, any> }> {
    return request<{ config: Record<string, any> }>('/admin/config', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  // Slice S5: Club Memberships, Reports & Staff (A11, A13, A14)
  async getClubMemberships(clubId: string): Promise<{ memberships: any[]; roster: any[] }> {
    return request<{ memberships: any[]; roster: any[] }>(`/club/${clubId}/memberships`);
  },

  async importClubMemberships(
    clubId: string,
    csvText: string
  ): Promise<{ importedCount: number; autoApprovedPending: number }> {
    return request<{ importedCount: number; autoApprovedPending: number }>(
      `/club/${clubId}/memberships/import`,
      {
        method: 'POST',
        body: JSON.stringify({ csvText }),
      }
    );
  },

  async reviewClubMembership(
    clubId: string,
    membershipId: string,
    decision: 'approve' | 'reject'
  ): Promise<any> {
    return request<any>(`/club/${clubId}/memberships/${membershipId}/${decision}`, {
      method: 'POST',
    });
  },

  async getClubReportSummary(clubId: string): Promise<any> {
    return request<any>(`/club/${clubId}/reports/summary`);
  },

  async getClubReportCsv(clubId: string): Promise<string> {
    const token = getClubToken();
    const res = await fetch(`${API_BASE_URL}/club/${clubId}/reports/csv`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    return await res.text();
  },

  async getClubStaff(clubId: string): Promise<{ staff: any[] }> {
    return request<{ staff: any[] }>(`/club/${clubId}/staff`);
  },

  async inviteClubStaff(
    clubId: string,
    payload: { email: string; firstName: string; lastName: string; role: 'club_staff' | 'club_manager' }
  ): Promise<any> {
    return request<any>(`/club/${clubId}/staff`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async removeClubStaff(clubId: string, staffId: string): Promise<any> {
    return request<any>(`/club/${clubId}/staff/${staffId}`, {
      method: 'DELETE',
    });
  },
};
