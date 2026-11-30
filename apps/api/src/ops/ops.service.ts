import { Injectable, HttpStatus, Inject, Optional } from '@nestjs/common';
import crypto from 'node:crypto';
import { ApiException } from '../common/api-exception.js';
import { Clock, CLOCK_SERVICE } from '../common/clock.service.js';
import { LocalStatePersistenceService } from '../common/persistence/local-state-persistence.service.js';
import {
  EMAIL_PORT,
  PUSH_PORT,
  SMS_PORT,
  type EmailPort,
  type PushPort,
  type SmsPort,
} from '../ports/ports.interface.js';
import { AuthService } from '../auth/auth.service.js';
import { ClubAuthService } from '../club/auth/club-auth.service.js';
import { ClubConfigService } from '../club/config/club-config.service.js';
import {
  BookAndPayService,
  type S2BookingEntity,
} from '../bookings/book-and-pay.service.js';
import { MatchmakingService } from '../games/matchmaking.service.js';
import { TrustService } from '../trust/trust.service.js';
import { filterContactInfo } from '@sportsapp/shared';

export interface ClubMembershipEntity {
  id: string;
  clubId: string;
  userId: string;
  membershipNumber: string;
  surname: string;
  status: 'pending' | 'active' | 'rejected' | 'expired';
  expiresAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ImportedRosterRow {
  clubId: string;
  membershipNumber: string;
  surname: string;
  email?: string;
  expiresAt?: string;
}

export interface NotificationInboxItem {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  critical: boolean;
  data?: Record<string, any>;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationOutboxItem {
  id: string;
  userId: string;
  type: string;
  channel: 'push' | 'sms' | 'email';
  status: 'sent' | 'deferred_quiet_hours' | 'pruned_token' | 'failed';
  deferredUntil?: string;
  createdAt: string;
}

export interface UserNotificationPreferences {
  userId: string;
  pushEnabled: boolean;
  smsFallbackEnabled: boolean;
  emailReceiptsEnabled: boolean;
  marketingEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
}

export interface GameMessageEntity {
  id: string;
  gameId: string;
  senderUserId: string;
  senderDisplayName: string;
  body: string;
  createdAt: string;
}

export interface SupportTicketEntity {
  id: string;
  userId: string;
  subject: string;
  body: string;
  bookingId?: string;
  gameId?: string;
  bookingSnapshot?: Record<string, any>;
  status: 'open' | 'in_progress' | 'resolved';
  slaDueAt: string;
  createdAt: string;
}

export interface AccountDeletionRecord {
  userId: string;
  status: 'deleted' | 'erased';
  deletedAt: string;
  erasureDueAt: string;
  phoneHash: string;
}

function getUkLocalHour(date: Date): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      hour: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const hr = parts.find((p) => p.type === 'hour')?.value;
    return Number(hr ?? date.getUTCHours());
  } catch {
    return date.getUTCHours();
  }
}

@Injectable()
export class OpsService {
  public memberships = new Map<string, ClubMembershipEntity>();
  public importedRoster = new Map<string, ImportedRosterRow>(); // `${clubId}:${membershipNumber.toLowerCase()}`
  public userPreferences = new Map<string, UserNotificationPreferences>();
  public deviceTokens = new Map<string, string[]>(); // userId -> expoPushTokens
  public inbox = new Map<string, NotificationInboxItem[]>();
  public outbox: NotificationOutboxItem[] = [];
  public gameMessages = new Map<string, GameMessageEntity[]>();
  public supportTickets = new Map<string, SupportTicketEntity>();
  public deletedAccounts = new Map<string, AccountDeletionRecord>();

  constructor(
    private readonly authService: AuthService,
    private readonly clubAuthService: ClubAuthService,
    private readonly clubConfigService: ClubConfigService,
    private readonly bookAndPayService: BookAndPayService,
    private readonly matchmakingService: MatchmakingService,
    private readonly trustService: TrustService,
    @Inject(CLOCK_SERVICE) private readonly clock: Clock,
    @Inject(PUSH_PORT) private readonly pushPort: PushPort,
    @Inject(SMS_PORT) private readonly smsPort: SmsPort,
    @Inject(EMAIL_PORT) private readonly emailPort: EmailPort,
    @Optional() private readonly persistence?: LocalStatePersistenceService,
  ) {
    this.hydrateFromPersistence();
    this.persistence?.registerHydrationHook(() => this.hydrateFromPersistence());
    this.bookAndPayService.notificationHandler = (params) => {
      void this.enqueueNotification(params);
    };
    this.matchmakingService.notificationHandler = (params) => {
      void this.enqueueNotification(params);
    };
  }

  public hydrateFromPersistence(): void {
    const data = this.persistence?.loadNamespace<{
      memberships?: Array<[string, ClubMembershipEntity]>;
      importedRoster?: Array<[string, ImportedRosterRow]>;
      userPreferences?: Array<[string, UserNotificationPreferences]>;
      deviceTokens?: Array<[string, string[]]>;
      inbox?: Array<[string, NotificationInboxItem[]]>;
      outbox?: NotificationOutboxItem[];
      gameMessages?: Array<[string, GameMessageEntity[]]>;
      supportTickets?: Array<[string, SupportTicketEntity]>;
      deletedAccounts?: Array<[string, AccountDeletionRecord]>;
    }>('ops');
    if (!data) return;

    if (Array.isArray(data.memberships)) {
      this.memberships.clear();
      for (const [k, v] of data.memberships) this.memberships.set(k, v);
    }
    if (Array.isArray(data.importedRoster)) {
      this.importedRoster.clear();
      for (const [k, v] of data.importedRoster) this.importedRoster.set(k, v);
    }
    if (Array.isArray(data.userPreferences)) {
      this.userPreferences.clear();
      for (const [k, v] of data.userPreferences) this.userPreferences.set(k, v);
    }
    if (Array.isArray(data.deviceTokens)) {
      this.deviceTokens.clear();
      for (const [k, v] of data.deviceTokens) this.deviceTokens.set(k, v);
    }
    if (Array.isArray(data.inbox)) {
      this.inbox.clear();
      for (const [k, v] of data.inbox) this.inbox.set(k, v);
    }
    if (Array.isArray(data.outbox)) {
      this.outbox = data.outbox;
    }
    if (Array.isArray(data.gameMessages)) {
      this.gameMessages.clear();
      for (const [k, v] of data.gameMessages) this.gameMessages.set(k, v);
    }
    if (Array.isArray(data.supportTickets)) {
      this.supportTickets.clear();
      for (const [k, v] of data.supportTickets) this.supportTickets.set(k, v);
    }
    if (Array.isArray(data.deletedAccounts)) {
      this.deletedAccounts.clear();
      for (const [k, v] of data.deletedAccounts) this.deletedAccounts.set(k, v);
    }
  }

  public persistState(): void {
    if (!this.persistence) return;
    this.persistence.saveNamespace('ops', {
      memberships: Array.from(this.memberships.entries()),
      importedRoster: Array.from(this.importedRoster.entries()),
      userPreferences: Array.from(this.userPreferences.entries()),
      deviceTokens: Array.from(this.deviceTokens.entries()),
      inbox: Array.from(this.inbox.entries()),
      outbox: this.outbox,
      gameMessages: Array.from(this.gameMessages.entries()),
      supportTickets: Array.from(this.supportTickets.entries()),
      deletedAccounts: Array.from(this.deletedAccounts.entries()),
    });
  }

  public seedDevDemoData() {
    this.importClubMembershipsCsv('club_wrfc', {
      rows: [
        { membershipNumber: 'WRFC-1001', surname: 'Smith', email: 'david@example.co.uk' },
        { membershipNumber: 'WRFC-1002', surname: 'Jones', email: 'alice@example.co.uk' },
        { membershipNumber: 'WRFC-1003', surname: 'Taylor', email: 'marcus@example.co.uk' },
      ],
    });

    // Seed initial welcome messages on seeded dev games
    if (this.matchmakingService.games.has('gm_wrfc_open_1') && !this.gameMessages.has('gm_wrfc_open_1')) {
      this.gameMessages.set('gm_wrfc_open_1', [
        {
          id: 'msg_seed_1',
          gameId: 'gm_wrfc_open_1',
          senderUserId: 'usr_player_1',
          senderDisplayName: 'David S.',
          body: 'Welcome everyone! Bringing a fresh tube of Yonex AS-30 feathers for Court 1.',
          createdAt: this.clock.toISOString(),
        },
      ]);
    }
    if (this.matchmakingService.games.has('gm_wrfc_open_3') && !this.gameMessages.has('gm_wrfc_open_3')) {
      this.gameMessages.set('gm_wrfc_open_3', [
        {
          id: 'msg_seed_2',
          gameId: 'gm_wrfc_open_3',
          senderUserId: 'usr_player_2',
          senderDisplayName: 'Alice J.',
          body: 'We will rotate winners stay on (max 2 games) so all 6 players get plenty of court time!',
          createdAt: this.clock.toISOString(),
        },
      ]);
    }
  }

  public resetState() {
    this.memberships.clear();
    this.importedRoster.clear();
    this.userPreferences.clear();
    this.deviceTokens.clear();
    this.inbox.clear();
    this.outbox = [];
    this.gameMessages.clear();
    this.supportTickets.clear();
    this.deletedAccounts.clear();
  }

  // =========================================================================
  // S5.1: Club Memberships (F22, G-10)
  // =========================================================================

  linkMembership(
    userId: string,
    body: { clubId?: string; membershipNumber?: string; surname?: string },
  ): ClubMembershipEntity {
    const clubId = body?.clubId || 'club_wrfc';
    const membershipNumber = String(body?.membershipNumber || '').trim();
    const surname = String(body?.surname || '').trim();

    if (!membershipNumber || !surname) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'membershipNumber and surname are required',
        HttpStatus.BAD_REQUEST,
      );
    }

    const rosterKey = `${clubId}:${membershipNumber.toLowerCase()}`;
    const rosterEntry = this.importedRoster.get(rosterKey);
    const isDevDemoCode =
      process.env.NODE_ENV !== 'test' &&
      membershipNumber.toUpperCase() === 'WRFC-DEMO';
    const autoVerified =
      isDevDemoCode ||
      (Boolean(rosterEntry) &&
        rosterEntry!.surname.toLowerCase().trim() === surname.toLowerCase());

    const nowIso = this.clock.toISOString();
    const defaultExpiry = new Date(
      this.clock.timestamp() + 365 * 24 * 60 * 60 * 1000,
    ).toISOString();

    const id = `mem_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const entity: ClubMembershipEntity = {
      id,
      clubId,
      userId,
      membershipNumber,
      surname,
      status: autoVerified ? 'active' : 'pending',
      expiresAt: rosterEntry?.expiresAt || defaultExpiry,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.memberships.set(id, entity);
    this.persistState();
    return entity;
  }

  getMyMemberships(userId: string) {
    const list: ClubMembershipEntity[] = [];
    for (const m of this.memberships.values()) {
      if (m.userId === userId) list.push(m);
    }
    return { memberships: list };
  }

  importClubMembershipsCsv(
    clubId: string,
    body: {
      rows?: Array<{
        membershipNumber: string;
        surname: string;
        email?: string;
        expiresAt?: string;
      }>;
      csvText?: string;
    },
  ) {
    const parsedRows: ImportedRosterRow[] = [];

    if (Array.isArray(body?.rows)) {
      for (const r of body.rows) {
        if (r?.membershipNumber && r?.surname) {
          parsedRows.push({
            clubId,
            membershipNumber: String(r.membershipNumber).trim(),
            surname: String(r.surname).trim(),
            email: r.email,
            expiresAt: r.expiresAt,
          });
        }
      }
    } else if (body?.csvText) {
      const lines = String(body.csvText)
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      for (const line of lines) {
        if (line.toLowerCase().startsWith('membership')) continue;
        const parts = line.split(',').map((p) => p.trim());
        if (parts.length >= 2 && parts[0] && parts[1]) {
          parsedRows.push({
            clubId,
            membershipNumber: parts[0],
            surname: parts[1],
            email: parts[2],
            expiresAt: parts[3],
          });
        }
      }
    }

    let autoApprovedPending = 0;
    for (const row of parsedRows) {
      const key = `${clubId}:${row.membershipNumber.toLowerCase()}`;
      this.importedRoster.set(key, row);

      for (const mem of this.memberships.values()) {
        if (
          mem.clubId === clubId &&
          mem.status === 'pending' &&
          mem.membershipNumber.toLowerCase() === row.membershipNumber.toLowerCase() &&
          mem.surname.toLowerCase() === row.surname.toLowerCase()
        ) {
          mem.status = 'active';
          if (row.expiresAt) mem.expiresAt = row.expiresAt;
          mem.updatedAt = this.clock.toISOString();
          autoApprovedPending++;
        }
      }
    }

    this.persistState();
    return { importedCount: parsedRows.length, autoApprovedPending };
  }

  getClubMemberships(clubId: string) {
    const memberships = Array.from(this.memberships.values()).filter(
      (m) => m.clubId === clubId,
    );
    const roster = Array.from(this.importedRoster.values()).filter(
      (r) => r.clubId === clubId,
    );
    return { memberships, roster };
  }

  reviewClubMembership(
    clubId: string,
    membershipId: string,
    decision: 'approve' | 'reject',
  ): ClubMembershipEntity {
    const mem = this.memberships.get(membershipId);
    if (!mem || mem.clubId !== clubId) {
      throw new ApiException(
        'NOT_FOUND',
        'Membership request not found',
        HttpStatus.NOT_FOUND,
      );
    }
    mem.status = decision === 'approve' ? 'active' : 'rejected';
    mem.updatedAt = this.clock.toISOString();
    this.persistState();
    return mem;
  }

  sweepExpiredMemberships(): { expiredCount: number } {
    const now = this.clock.timestamp();
    let expiredCount = 0;
    for (const mem of this.memberships.values()) {
      if (
        mem.status === 'active' &&
        mem.expiresAt &&
        new Date(mem.expiresAt).getTime() <= now
      ) {
        mem.status = 'expired';
        mem.updatedAt = this.clock.toISOString();
        expiredCount++;
      }
    }
    if (expiredCount > 0) this.persistState();
    return { expiredCount };
  }

  // =========================================================================
  // S5.2: Notifications Pipeline, Quiet Hours & Preferences (R-NOT-1..3)
  // =========================================================================

  getPreferences(userId: string): UserNotificationPreferences {
    let prefs = this.userPreferences.get(userId);
    if (!prefs) {
      prefs = {
        userId,
        pushEnabled: true,
        smsFallbackEnabled: true,
        emailReceiptsEnabled: true,
        marketingEnabled: false,
        quietHoursStart: '22:00',
        quietHoursEnd: '07:00',
      };
      this.userPreferences.set(userId, prefs);
    }
    return prefs;
  }

  updatePreferences(
    userId: string,
    body: Partial<UserNotificationPreferences>,
  ): UserNotificationPreferences {
    const prefs = this.getPreferences(userId);
    if (body.pushEnabled !== undefined) prefs.pushEnabled = Boolean(body.pushEnabled);
    if (body.smsFallbackEnabled !== undefined) {
      prefs.smsFallbackEnabled = Boolean(body.smsFallbackEnabled);
    }
    if (body.emailReceiptsEnabled !== undefined) {
      prefs.emailReceiptsEnabled = Boolean(body.emailReceiptsEnabled);
    }
    if (body.marketingEnabled !== undefined) {
      prefs.marketingEnabled = Boolean(body.marketingEnabled);
    }
    this.persistState();
    return prefs;
  }

  async enqueueNotification(params: {
    userId: string;
    type: string;
    title: string;
    body: string;
    critical?: boolean;
    phoneE164?: string;
    email?: string;
    simulatePushFailure?: boolean;
    receiptDeviceNotRegistered?: boolean;
    data?: Record<string, any>;
  }) {
    const now = this.clock.now();
    const nowIso = now.toISOString();
    const critical = Boolean(params.critical);
    const prefs = this.getPreferences(params.userId);

    const inboxItem: NotificationInboxItem = {
      id: `not_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      userId: params.userId,
      type: params.type,
      title: params.title,
      body: params.body,
      critical,
      data: params.data,
      readAt: null,
      createdAt: nowIso,
    };
    const userInbox = this.inbox.get(params.userId) ?? [];
    userInbox.unshift(inboxItem);
    this.inbox.set(params.userId, userInbox);
    this.persistState();

    // R-NOT-3: Quiet hours 22:00-07:00 Europe/London for non-critical messages
    const ukHour = getUkLocalHour(now);
    const inQuietHours = ukHour >= 22 || ukHour < 7;
    if (!critical && inQuietHours) {
      const outboxItem: NotificationOutboxItem = {
        id: `out_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        userId: params.userId,
        type: params.type,
        channel: 'push',
        status: 'deferred_quiet_hours',
        createdAt: nowIso,
      };
      this.outbox.push(outboxItem);
      return { inboxItem, outboxItem };
    }

    // Handle DeviceNotRegistered receipt pruning (S5.2)
    if (params.receiptDeviceNotRegistered) {
      this.deviceTokens.delete(params.userId);
      const outboxItem: NotificationOutboxItem = {
        id: `out_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        userId: params.userId,
        type: params.type,
        channel: 'push',
        status: 'pruned_token',
        createdAt: nowIso,
      };
      this.outbox.push(outboxItem);
      return { inboxItem, outboxItem };
    }

    // Push attempt & R-NOT-2 SMS fallback on critical or push failure
    if (prefs.pushEnabled && !params.simulatePushFailure) {
      await this.pushPort.sendPush({
        to: `ExponentPushToken[${params.userId}]`,
        title: params.title,
        body: params.body,
        data: params.data,
      });
      const outboxItem: NotificationOutboxItem = {
        id: `out_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        userId: params.userId,
        type: params.type,
        channel: 'push',
        status: 'sent',
        createdAt: nowIso,
      };
      this.outbox.push(outboxItem);

      if (critical && prefs.smsFallbackEnabled && params.phoneE164) {
        await this.smsPort.sendSms(params.phoneE164, `${params.title}: ${params.body}`);
      }
      return { inboxItem, outboxItem };
    }

    if (prefs.smsFallbackEnabled && (critical || params.simulatePushFailure)) {
      await this.smsPort.sendSms(
        params.phoneE164 || `+447700900${params.userId.slice(-3)}`,
        `${params.title}: ${params.body}`,
      );
      const outboxItem: NotificationOutboxItem = {
        id: `out_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        userId: params.userId,
        type: params.type,
        channel: 'sms',
        status: 'sent',
        createdAt: nowIso,
      };
      this.outbox.push(outboxItem);
      return { inboxItem, outboxItem };
    }

    const fallbackItem: NotificationOutboxItem = {
      id: `out_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      userId: params.userId,
      type: params.type,
      channel: 'email',
      status: 'sent',
      createdAt: nowIso,
    };
    if (prefs.emailReceiptsEnabled && params.email) {
      await this.emailPort.sendEmail(params.email, params.title, `<p>${params.body}</p>`);
    }
    this.outbox.push(fallbackItem);
    return { inboxItem, outboxItem: fallbackItem };
  }

  getMyNotifications(userId: string) {
    const items = this.inbox.get(userId) ?? [];
    const unreadCount = items.filter((i) => !i.readAt).length;
    return { notifications: items, unreadCount };
  }

  markNotificationRead(userId: string, notificationId: string) {
    const items = this.inbox.get(userId) ?? [];
    const item = items.find((i) => i.id === notificationId);
    if (!item) {
      throw new ApiException('NOT_FOUND', 'Notification not found', HttpStatus.NOT_FOUND);
    }
    if (!item.readAt) {
      item.readAt = this.clock.toISOString();
      this.persistState();
    }
    return item;
  }

  markAllNotificationsRead(userId: string) {
    const items = this.inbox.get(userId) ?? [];
    const nowIso = this.clock.toISOString();
    let updated = 0;
    for (const item of items) {
      if (!item.readAt) {
        item.readAt = nowIso;
        updated++;
      }
    }
    if (updated > 0) this.persistState();
    return { updated };
  }

  // =========================================================================
  // S5.3: Game Message Board (P31, F25, R-SAF-4) & Support Tickets (F26)
  // =========================================================================

  getGameMessages(userId: string, gameId: string) {
    const game = this.matchmakingService.getGameByIdOrShortCode(gameId, userId);
    const isParticipant = game.participants.some(
      (p) => p.userId === userId && (p.status === 'confirmed' || p.role === 'host'),
    );
    if (!isParticipant) {
      throw new ApiException(
        'FORBIDDEN',
        'Only confirmed participants may view this game chat',
        HttpStatus.FORBIDDEN,
      );
    }
    const closesAtMs = new Date(game.endsAt).getTime() + 24 * 60 * 60 * 1000;
    const isClosed = this.clock.timestamp() > closesAtMs;
    return {
      gameId: game.id,
      isClosed,
      closesAt: new Date(closesAtMs).toISOString(),
      messages: this.gameMessages.get(game.id) ?? [],
    };
  }

  postGameMessage(userId: string, gameId: string, bodyText: string): GameMessageEntity {
    const game = this.matchmakingService.getGameByIdOrShortCode(gameId, userId);
    const isParticipant = game.participants.some(
      (p) => p.userId === userId && (p.status === 'confirmed' || p.role === 'host'),
    );
    if (!isParticipant) {
      throw new ApiException(
        'FORBIDDEN',
        'Only confirmed participants may post to this game chat',
        HttpStatus.FORBIDDEN,
      );
    }

    const closesAtMs = new Date(game.endsAt).getTime() + 24 * 60 * 60 * 1000;
    if (this.clock.timestamp() > closesAtMs) {
      throw new ApiException(
        'CHAT_CLOSED',
        'Game message board closes 24 hours after game end',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const text = String(bodyText || '').trim();
    if (!text || text.length > 500) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'Message must be between 1 and 500 characters',
        HttpStatus.BAD_REQUEST,
      );
    }

    const pii = filterContactInfo(text);
    if (!pii.isValid) {
      throw new ApiException(
        'PII_DETECTED',
        'R-SAF-4: Phone numbers, email addresses, and external URLs are not allowed in game chat',
        HttpStatus.BAD_REQUEST,
      );
    }

    const profile = this.matchmakingService.getOrCreateProfile(userId);
    const msg: GameMessageEntity = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      gameId: game.id,
      senderUserId: userId,
      senderDisplayName: profile.displayName,
      body: text,
      createdAt: this.clock.toISOString(),
    };
    const list = this.gameMessages.get(game.id) ?? [];
    list.push(msg);
    this.gameMessages.set(game.id, list);
    this.persistState();

    // Notify participants in inbox so Inbox reflects live game chat activity
    for (const p of game.participants) {
      if (p.status === 'confirmed' || p.role === 'host') {
        void this.enqueueNotification({
          userId: p.userId,
          type: 'game_message',
          title:
            p.userId === userId
              ? `Message posted in ${game.facilityName} chat`
              : `${profile.displayName} in ${game.facilityName} chat`,
          body: text,
          data: { gameId: game.id, messageId: msg.id },
        });
      }
    }
    return msg;
  }

  createSupportTicket(
    userId: string,
    body: { subject?: string; body?: string; bookingId?: string; gameId?: string },
  ): SupportTicketEntity {
    const subject = String(body?.subject || '').trim();
    const message = String(body?.body || '').trim();
    if (!subject || !message) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'Subject and description are required',
        HttpStatus.BAD_REQUEST,
      );
    }

    let bookingSnapshot: Record<string, any> | undefined;
    if (body?.bookingId) {
      const b = this.bookAndPayService.findBookingById(body.bookingId);
      if (b && b.userId === userId) {
        bookingSnapshot = {
          id: b.id,
          clubId: b.clubId,
          facilityId: b.facilityId,
          startsAt: b.startsAt,
          status: b.status,
          courtFeePence: b.courtFeePence,
        };
      }
    }

    const now = this.clock.timestamp();
    const ticket: SupportTicketEntity = {
      id: `tkt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      userId,
      subject,
      body: message,
      bookingId: body?.bookingId,
      gameId: body?.gameId,
      bookingSnapshot,
      status: 'open',
      slaDueAt: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
      createdAt: this.clock.toISOString(),
    };
    this.supportTickets.set(ticket.id, ticket);
    this.persistState();
    return ticket;
  }

  getMySupportTickets(userId: string) {
    const tickets = Array.from(this.supportTickets.values()).filter(
      (t) => t.userId === userId,
    );
    return { tickets };
  }

  // =========================================================================
  // S5.4: Account Deletion & GDPR Export (F19, R-ACC-1..3, G-12)
  // =========================================================================

  deleteMyAccount(userId: string) {
    const now = this.clock.timestamp();

    // R-ACC-1: Block if upcoming confirmed bookings or games exist
    for (const cBookings of this.clubConfigService.bookings.values()) {
      for (const b of cBookings as S2BookingEntity[]) {
        if (
          b.userId === userId &&
          b.status === 'confirmed' &&
          new Date(b.startsAt).getTime() > now
        ) {
          throw new ApiException(
            'HAS_UPCOMING',
            'R-ACC-1: Please cancel upcoming confirmed bookings before deleting your account',
            HttpStatus.CONFLICT,
          );
        }
      }
    }

    for (const game of this.matchmakingService.games.values()) {
      if (
        new Date(game.startsAt).getTime() > now &&
        game.status !== 'cancelled' &&
        game.participants.some((p) => p.userId === userId && p.status === 'confirmed')
      ) {
        throw new ApiException(
          'HAS_UPCOMING',
          'R-ACC-1: Please leave upcoming games before deleting your account',
          HttpStatus.CONFLICT,
        );
      }
    }

    const user = this.authService.getUserById(userId);
    const phoneSource = user?.phone_e164 || userId;
    const phoneHash = crypto.createHash('sha256').update(phoneSource).digest('hex');

    if (user) {
      user.status = 'deleted';
    }
    const profile = this.matchmakingService.getOrCreateProfile(userId);
    profile.status = 'banned'; // Prevent re-use during grace deletion window

    const erasureDueAt = new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString();
    const record: AccountDeletionRecord = {
      userId,
      status: 'deleted',
      deletedAt: this.clock.toISOString(),
      erasureDueAt,
      phoneHash,
    };
    this.deletedAccounts.set(userId, record);
    this.persistState();

    return record;
  }

  processAccountErasures(): { erasedCount: number } {
    const now = this.clock.timestamp();
    let erasedCount = 0;

    for (const rec of this.deletedAccounts.values()) {
      if (rec.status === 'deleted' && new Date(rec.erasureDueAt).getTime() <= now) {
        rec.status = 'erased';
        const user = this.authService.getUserById(rec.userId);
        if (user) {
          user.firstName = 'Deleted';
          user.lastName = 'User';
          user.email = null;
          user.phone_e164 = null; // G-13 nullable after erasure
          user.phoneHash = rec.phoneHash;
        }
        const profile = this.matchmakingService.playerProfiles.get(rec.userId);
        if (profile) {
          profile.firstName = 'Deleted';
          profile.lastName = 'U';
          profile.displayName = 'Deleted User';
        }
        erasedCount++;
      }
    }

    if (erasedCount > 0) this.persistState();
    return { erasedCount };
  }

  exportMyData(userId: string) {
    const user = this.authService.getUserById(userId);
    const profile = this.matchmakingService.playerProfiles.get(userId);
    const memberships = this.getMyMemberships(userId).memberships;
    const bookings = this.bookAndPayService.getPlayerBookings(userId).data;
    const games = Array.from(this.matchmakingService.games.values()).filter((g) =>
      g.participants.some((p) => p.userId === userId),
    );
    const ratingsGiven = Array.from(this.trustService.ratings.values()).filter(
      (r) => r.raterId === userId,
    );
    const tickets = this.getMySupportTickets(userId).tickets;

    return {
      exportedAt: this.clock.toISOString(),
      user: user
        ? {
            id: user.id,
            phone: user.phone_e164,
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
          }
        : { id: userId },
      trustProfile: profile ?? null,
      memberships,
      bookings,
      gamesCount: games.length,
      ratingsGivenCount: ratingsGiven.length,
      supportTickets: tickets,
      preferences: this.getPreferences(userId),
    };
  }

  // =========================================================================
  // S5.5: Club Reports (A13) & Staff Management (A14)
  // =========================================================================

  getClubReportSummary(clubId: string) {
    const facs = this.clubConfigService.getFacilities(clubId);
    const bookings = (this.clubConfigService.bookings.get(clubId) ??
      []) as S2BookingEntity[];

    let totalBookings = 0;
    let confirmedBookings = 0;
    let cancelledBookings = 0;
    let grossRevenuePence = 0;
    let refundedPence = 0;

    for (const b of bookings) {
      totalBookings++;
      if (b.status === 'confirmed' || b.status === 'completed') {
        confirmedBookings++;
        grossRevenuePence += b.courtFeePence ?? 0;
      } else if (
        (b.status as string) === 'cancelled_by_user' ||
        (b.status as string) === 'cancelled_by_club'
      ) {
        cancelledBookings++;
        grossRevenuePence += b.courtFeePence ?? 0;
        refundedPence += b.refundAmountPence ?? 0;
      }
      refundedPence += b.reimbursementsAlreadyMadePence ?? 0;
    }

    const totalCapacityHours = Math.max(1, facs.length * 17);
    const bookedHours = confirmedBookings;
    const utilisationPct =
      Math.round((bookedHours / totalCapacityHours) * 1000) / 10;

    return {
      clubId,
      courtsCount: facs.length,
      totalBookings,
      confirmedBookings,
      cancelledBookings,
      utilisationPct,
      grossRevenuePence,
      refundedPence,
      netRevenuePence: Math.max(0, grossRevenuePence - refundedPence),
    };
  }

  getClubReportCsv(clubId: string): string {
    const bookings = (this.clubConfigService.bookings.get(clubId) ??
      []) as S2BookingEntity[];
    const lines = [
      'booking_id,facility_id,starts_at,status,court_fee_pence,refund_pence,reimbursed_pence',
    ];
    for (const b of bookings) {
      lines.push(
        [
          b.id,
          b.facilityId,
          b.startsAt,
          b.status,
          b.courtFeePence ?? 0,
          b.refundAmountPence ?? 0,
          b.reimbursementsAlreadyMadePence ?? 0,
        ].join(','),
      );
    }
    return lines.join('\n');
  }

  listClubStaff(clubId: string) {
    const staff = [];
    for (const acc of this.clubAuthService.staffAccounts.values()) {
      if (acc.clubId === clubId) {
        staff.push({
          id: acc.id,
          email: acc.email,
          firstName: acc.firstName,
          lastName: acc.lastName,
          role: acc.role,
          clubId: acc.clubId,
        });
      }
    }
    return { staff };
  }

  inviteClubStaff(
    clubId: string,
    body: {
      email?: string;
      firstName?: string;
      lastName?: string;
      role?: 'club_staff' | 'club_manager';
    },
  ) {
    const email = String(body?.email || '').toLowerCase().trim();
    if (!email || !email.includes('@')) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'Valid email is required',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (this.clubAuthService.staffAccounts.has(email)) {
      throw new ApiException(
        'DUPLICATE_STAFF',
        'A staff account with this email already exists',
        HttpStatus.CONFLICT,
      );
    }
    const role: 'club_staff' | 'club_manager' =
      body?.role === 'club_manager' ? 'club_manager' : 'club_staff';
    const id = `staff_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const entity = {
      id,
      email,
      passwordHash: this.clubAuthService.hashPassword('Password123!'),
      firstName: body?.firstName?.trim() || 'Club',
      lastName: body?.lastName?.trim() || 'Staff',
      role,
      clubId,
      totpSecret: role === 'club_manager' ? 'JBSWY3DPEHPK3PXP' : undefined,
      failedAttempts: 0,
    };
    this.clubAuthService.staffAccounts.set(email, entity);
    return {
      id: entity.id,
      email: entity.email,
      firstName: entity.firstName,
      lastName: entity.lastName,
      role: entity.role,
      clubId: entity.clubId,
    };
  }

  removeClubStaff(clubId: string, staffId: string) {
    for (const [email, acc] of this.clubAuthService.staffAccounts.entries()) {
      if (acc.clubId === clubId && acc.id === staffId) {
        this.clubAuthService.staffAccounts.delete(email);
        return { removed: true, staffId };
      }
    }
    throw new ApiException('NOT_FOUND', 'Staff member not found', HttpStatus.NOT_FOUND);
  }
}
