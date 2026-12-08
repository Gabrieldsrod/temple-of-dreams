import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AuthResponseSchema,
  UserProfileSchema,
  type AuthResponse,
  type LoginRequest,
  type RegisterRequest,
  type UserProfile,
} from '@temple-of-dreams/shared';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { users } from '../database/schema.js';
import { hashPassword, verifyPassword } from './password.util.js';
import { signAccessToken } from './token.util.js';

@Injectable()
export class AuthService {
  constructor(private readonly databaseService: DatabaseService) {}

  private requireDb() {
    if (!this.databaseService.db) {
      throw new ServiceUnavailableException('Database is not configured');
    }
    return this.databaseService.db;
  }

  async register(input: RegisterRequest): Promise<AuthResponse> {
    const db = this.requireDb();
    const normalizedEmail = input.email.trim().toLowerCase();

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existing.length > 0) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = hashPassword(input.password);
    const [created] = await db
      .insert(users)
      .values({
        email: normalizedEmail,
        displayName: input.displayName.trim(),
        passwordHash,
      })
      .returning();

    if (!created) {
      throw new Error('Failed to create user');
    }

    const user: UserProfile = UserProfileSchema.parse({
      id: created.id,
      email: created.email,
      displayName: created.displayName,
      createdAt: created.createdAt.toISOString(),
    });

    return AuthResponseSchema.parse({
      accessToken: signAccessToken(user),
      user,
    });
  }

  async login(input: LoginRequest): Promise<AuthResponse> {
    const db = this.requireDb();
    const normalizedEmail = input.email.trim().toLowerCase();

    const [found] = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (
      !found ||
      !found.passwordHash ||
      !verifyPassword(input.password, found.passwordHash)
    ) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const user: UserProfile = UserProfileSchema.parse({
      id: found.id,
      email: found.email,
      displayName: found.displayName,
      createdAt: found.createdAt.toISOString(),
    });

    return AuthResponseSchema.parse({
      accessToken: signAccessToken(user),
      user,
    });
  }

  async getProfile(userId: string): Promise<UserProfile> {
    const db = this.requireDb();
    const [found] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!found) {
      throw new UnauthorizedException('User not found');
    }

    return UserProfileSchema.parse({
      id: found.id,
      email: found.email,
      displayName: found.displayName,
      createdAt: found.createdAt.toISOString(),
    });
  }
}
