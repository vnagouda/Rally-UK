import { Injectable, Optional } from '@nestjs/common';
import crypto from 'node:crypto';
import { LocalStatePersistenceService } from '../common/persistence/local-state-persistence.service.js';

export type IdentityProvider = 'phone' | 'google' | 'apple';

export interface UserIdentityLink {
  id: string;
  userId: string;
  provider: IdentityProvider;
  providerSubject: string;
  email?: string;
  createdAt: string;
  lastSignInAt: string;
}

export interface UserRecord {
  id: string;
  phone_e164: string | null;
  phoneHash?: string | null;
  email?: string | null;
  emailVerified?: boolean;
  authProvider?: IdentityProvider;
  firstName?: string;
  lastName?: string;
  dateOfBirth?: string;
  ageConfirmed18Plus?: boolean;
  bio?: string;
  avatarUrl?: string;
  selfLevel?: number;
  preferredFormat?: string;
  status: 'active' | 'warned' | 'suspended' | 'banned' | 'deleted';
  isReviewerDemo?: boolean;
  identities: UserIdentityLink[];
  created_at: string;
  updated_at?: string;
}

export interface UserSportLevelRecord {
  level: number;
  preferredFormat: string;
  updatedAt: number;
}

export interface SignupBlockRecord {
  blockedUntil: string; // ISO string
  reason: string;
}

interface PersistedUserStoreSnapshot {
  users: UserRecord[];
  sportLevels: Array<[string, UserSportLevelRecord]>;
  signupBlocks: Array<[string, SignupBlockRecord]>;
}

const NAMESPACE = 'users';

function normalizeEmail(email?: string | null): string | undefined {
  if (!email || typeof email !== 'string') return undefined;
  const trimmed = email.trim().toLowerCase();
  return trimmed || undefined;
}

@Injectable()
export class UserIdentityStore {
  public readonly usersById = new Map<string, UserRecord>();
  private readonly userIdByPhone = new Map<string, string>();
  private readonly userIdByEmail = new Map<string, string>();
  private readonly userIdByProviderSubject = new Map<string, string>();
  public readonly sportLevels = new Map<string, UserSportLevelRecord>();
  public readonly signupBlocks = new Map<string, SignupBlockRecord>();

  constructor(
    @Optional()
    private readonly persistence?: LocalStatePersistenceService,
  ) {
    this.hydrateFromPersistence();
    this.persistence?.registerHydrationHook(() => this.hydrateFromPersistence());
  }

  public hydrateFromPersistence(): void {
    const data = this.persistence?.loadNamespace<PersistedUserStoreSnapshot>(NAMESPACE);
    if (!data) return;

    this.usersById.clear();
    this.userIdByPhone.clear();
    this.userIdByEmail.clear();
    this.userIdByProviderSubject.clear();
    this.sportLevels.clear();
    this.signupBlocks.clear();

    if (Array.isArray(data.users)) {
      for (const user of data.users) {
        if (!user || !user.id) continue;
        if (!Array.isArray(user.identities)) {
          user.identities = [];
        }
        this.indexUser(user);
      }
    }

    if (Array.isArray(data.sportLevels)) {
      for (const [k, v] of data.sportLevels) {
        this.sportLevels.set(k, v);
      }
    }

    if (Array.isArray(data.signupBlocks)) {
      for (const [k, v] of data.signupBlocks) {
        this.signupBlocks.set(k, v);
      }
    }
  }

  public persist(): void {
    if (!this.persistence) return;
    const payload: PersistedUserStoreSnapshot = {
      users: Array.from(this.usersById.values()),
      sportLevels: Array.from(this.sportLevels.entries()),
      signupBlocks: Array.from(this.signupBlocks.entries()),
    };
    this.persistence.saveNamespace(NAMESPACE, payload);
  }

  private indexUser(user: UserRecord): void {
    // Clean stale index pointers for this userId before re-indexing
    for (const [phone, uid] of this.userIdByPhone.entries()) {
      if (uid === user.id) this.userIdByPhone.delete(phone);
    }
    for (const [email, uid] of this.userIdByEmail.entries()) {
      if (uid === user.id) this.userIdByEmail.delete(email);
    }
    for (const [ps, uid] of this.userIdByProviderSubject.entries()) {
      if (uid === user.id) this.userIdByProviderSubject.delete(ps);
    }

    this.usersById.set(user.id, user);

    if (user.phone_e164) {
      this.userIdByPhone.set(user.phone_e164, user.id);
    }

    const normEmail = normalizeEmail(user.email);
    if (normEmail) {
      user.email = normEmail;
      this.userIdByEmail.set(normEmail, user.id);
    }

    for (const ident of user.identities) {
      this.userIdByProviderSubject.set(
        `${ident.provider}:${ident.providerSubject}`,
        user.id,
      );
      const identEmail = normalizeEmail(ident.email);
      if (identEmail && !this.userIdByEmail.has(identEmail)) {
        this.userIdByEmail.set(identEmail, user.id);
      }
    }
  }

  public getById(userId: string): UserRecord | undefined {
    return this.usersById.get(userId);
  }

  public getByPhone(phoneE164: string): UserRecord | undefined {
    const uid = this.userIdByPhone.get(phoneE164);
    return uid ? this.usersById.get(uid) : undefined;
  }

  public getByEmail(email: string): UserRecord | undefined {
    const norm = normalizeEmail(email);
    if (!norm) return undefined;
    const uid = this.userIdByEmail.get(norm);
    return uid ? this.usersById.get(uid) : undefined;
  }

  public getByProviderSubject(
    provider: IdentityProvider,
    subject: string,
  ): UserRecord | undefined {
    const uid = this.userIdByProviderSubject.get(`${provider}:${subject}`);
    return uid ? this.usersById.get(uid) : undefined;
  }

  public saveUser(user: UserRecord): UserRecord {
    if (!Array.isArray(user.identities)) {
      user.identities = [];
    }
    this.indexUser(user);
    this.persist();
    return user;
  }

  public linkIdentity(
    user: UserRecord,
    params: {
      provider: IdentityProvider;
      providerSubject: string;
      email?: string;
      nowIso: string;
    },
  ): UserIdentityLink {
    if (!Array.isArray(user.identities)) {
      user.identities = [];
    }
    const normEmail = normalizeEmail(params.email);
    const existing = user.identities.find(
      (i) =>
        i.provider === params.provider &&
        i.providerSubject === params.providerSubject,
    );
    if (existing) {
      existing.lastSignInAt = params.nowIso;
      if (normEmail && !existing.email) existing.email = normEmail;
      this.saveUser(user);
      return existing;
    }

    const link: UserIdentityLink = {
      id: `uid_${crypto.randomUUID()}`,
      userId: user.id,
      provider: params.provider,
      providerSubject: params.providerSubject,
      email: normEmail,
      createdAt: params.nowIso,
      lastSignInAt: params.nowIso,
    };
    user.identities.push(link);
    this.saveUser(user);
    return link;
  }

  public getSportLevel(
    userId: string,
    sport: string,
  ): UserSportLevelRecord | undefined {
    return this.sportLevels.get(`${userId}:${sport}`);
  }

  public setSportLevel(
    userId: string,
    sport: string,
    record: UserSportLevelRecord,
  ): void {
    this.sportLevels.set(`${userId}:${sport}`, record);
    this.persist();
  }

  public setSignupBlock(key: string, blockedUntil: Date, reason: string): void {
    if (!key) return;
    this.signupBlocks.set(key.toLowerCase(), {
      blockedUntil: blockedUntil.toISOString(),
      reason,
    });
    this.persist();
  }

  public blockUserIdentifiers(
    user: UserRecord,
    blockedUntil: Date,
    reason: string,
  ): void {
    if (user.phone_e164) {
      this.signupBlocks.set(user.phone_e164.toLowerCase(), {
        blockedUntil: blockedUntil.toISOString(),
        reason,
      });
    }
    const normEmail = normalizeEmail(user.email);
    if (normEmail) {
      this.signupBlocks.set(`email:${normEmail}`, {
        blockedUntil: blockedUntil.toISOString(),
        reason,
      });
    }
    for (const ident of user.identities || []) {
      this.signupBlocks.set(
        `oauth:${ident.provider}:${ident.providerSubject.toLowerCase()}`,
        {
          blockedUntil: blockedUntil.toISOString(),
          reason,
        },
      );
      const identEmail = normalizeEmail(ident.email);
      if (identEmail) {
        this.signupBlocks.set(`email:${identEmail}`, {
          blockedUntil: blockedUntil.toISOString(),
          reason,
        });
      }
    }
    this.persist();
  }

  public getActiveSignupBlock(
    keys: Array<string | undefined | null>,
    nowMs: number,
  ): SignupBlockRecord | undefined {
    for (const rawKey of keys) {
      if (!rawKey) continue;
      const rec = this.signupBlocks.get(rawKey.toLowerCase());
      if (rec && new Date(rec.blockedUntil).getTime() > nowMs) {
        return rec;
      }
    }
    return undefined;
  }

  public getAllUsers(): UserRecord[] {
    return Array.from(this.usersById.values());
  }

  public reset(): void {
    this.usersById.clear();
    this.userIdByPhone.clear();
    this.userIdByEmail.clear();
    this.userIdByProviderSubject.clear();
    this.sportLevels.clear();
    this.signupBlocks.clear();
    this.persist();
  }
}
