import { ADMIN_PERMISSIONS, SEALED_KEY_BYTES } from '@rahasya/config';
import { Transform } from 'class-transformer';
import { ArrayUnique, IsArray, IsEmail, IsIn, IsOptional, IsString, IsUUID, Length, Matches, MaxLength } from 'class-validator';
import { IsBytes } from '../common/bytes';

const normalizeEmail = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);

class AdminEmailDto {
  @Transform(normalizeEmail) @IsEmail() @MaxLength(254) email!: string;
}

/** A Google ID token from Sign in with Google: to sign in, and again to confirm a privileged action. */
export class GoogleTokenDto {
  @IsString() @Length(20, 4096) idToken!: string;
}

/** Every action on someone else's account carries a typed reason for the audit log. */
export class ReasonDto {
  @IsString() @Length(3, 500) reason!: string;
}

export class InviteUserDto extends AdminEmailDto {}

export class InviteAdminDto extends AdminEmailDto {
  @IsString() @Length(1, 100) name!: string;
  @IsUUID('all') roleId!: string;
}

export class UpdateAdminDto extends ReasonDto {
  @IsOptional() @IsUUID('all') roleId?: string;
  @IsOptional() @IsIn(['ACTIVE', 'SUSPENDED']) status?: 'ACTIVE' | 'SUSPENDED';
}

export class RoleDto {
  @IsString() @Length(1, 60) name!: string;
  @IsArray() @ArrayUnique() @IsIn(ADMIN_PERMISSIONS, { each: true }) permissions!: string[];
}

export class UpdateRoleDto {
  @IsOptional() @IsString() @Length(1, 60) name?: string;
  @IsOptional() @IsArray() @ArrayUnique() @IsIn(ADMIN_PERMISSIONS, { each: true }) permissions?: string[];
}

export class HandoverDto extends GoogleTokenDto {
  @IsUUID('all') adminId!: string;
}

export class UsersQuery {
  @IsOptional() @IsIn(['all', 'locked', 'invited', 'no2fa']) filter?: 'all' | 'locked' | 'invited' | 'no2fa';
  @IsOptional() @IsString() @MaxLength(254) search?: string;
}

export class AuditQuery {
  @IsOptional() @IsIn(['signin', 'admin', 'emergency']) category?: 'signin' | 'admin' | 'emergency';
  @IsOptional() @IsString() @MaxLength(254) search?: string;
  /** Entry id to page back from (newest first). */
  @IsOptional() @Matches(/^\d{1,19}$/) before?: string;
}

export class StartRecoveryDto extends ReasonDto {
  @IsUUID('all') userId!: string;
}

export class RecoveryQuery {
  @IsOptional() @IsIn(['open', 'all']) status?: 'open' | 'all';
}

/** The user's opt-in copy of the vault key, sealed on the device to the organisation's offline public key. */
export class SealedKeyDto {
  @IsBytes(SEALED_KEY_BYTES) sealedKey!: string;
}
