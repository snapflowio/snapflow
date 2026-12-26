/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { LocationModule } from '../location/location.module';
import { OrganizationModule } from '../organization/organization.module';
import { SettlementChainModule } from '../settlement/settlement-chain.module';
import { SettlementFundsModule } from '../settlement/settlement-funds.module';
import { UserModule } from '../user/user.module';
import { betterAuthProvider } from './better-auth/better-auth.provider';
import { ApiKeyController } from './controllers/api-key.controller';
import { EffectivePermissionsController } from './controllers/effective-permissions.controller';
import { MemberAccessController } from './controllers/member-access.controller';
import { OrganizationDeletionController } from './controllers/organization-deletion.controller';
import { OrganizationInvitationController } from './controllers/organization-invitation.controller';
import { OrganizationMemberController } from './controllers/organization-member.controller';
import { OrganizationRoleController } from './controllers/organization-role.controller';
import { Account } from './entities/account.entity';
import { ApiKey } from './entities/api-key.entity';
import { Passkey } from './entities/passkey.entity';
import { Session } from './entities/session.entity';
import { TwoFactor } from './entities/two-factor.entity';
import { AccountRemovalService } from './services/account-removal.service';
import { AdministratorBootstrapService } from './services/administrator-bootstrap.service';
import { ApiKeyService } from './services/api-key.service';
import { AuthAddonService } from './services/auth-addon.service';
import { EnvVarAccessService } from './services/env-var-access.service';
import { HumanVerificationService } from './services/human-verification.service';
import { MachineEnrollmentKeyService } from './services/machine-enrollment-key.service';
import { MemberAccessEditorService } from './services/member-access-editor.service';
import { MemberRoleAssignmentService } from './services/member-role-assignment.service';
import { OrganizationAccessService } from './services/organization-access.service';
import { OrganizationApiKeyRevocationService } from './services/organization-api-key-revocation.service';
import { OrganizationDeletionService } from './services/organization-deletion.service';
import { OrganizationInvitationDirectoryService } from './services/organization-invitation-directory.service';
import { OrganizationMemberDirectoryService } from './services/organization-member-directory.service';
import { OrganizationRoleDirectoryService } from './services/organization-role-directory.service';
import { UnapprovedUserRetentionService } from './services/unapproved-user-retention.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([Account, ApiKey, Passkey, Session, TwoFactor]),
		AuditModule,
		LocationModule,
		OrganizationModule,
		SettlementChainModule,
		SettlementFundsModule,
		UserModule,
	],
	controllers: [
		ApiKeyController,
		EffectivePermissionsController,
		MemberAccessController,
		OrganizationDeletionController,
		OrganizationInvitationController,
		OrganizationMemberController,
		OrganizationRoleController,
	],
	providers: [
		betterAuthProvider,
		AdministratorBootstrapService,
		ApiKeyService,
		AuthAddonService,
		EnvVarAccessService,
		HumanVerificationService,
		MachineEnrollmentKeyService,
		MemberAccessEditorService,
		MemberRoleAssignmentService,
		OrganizationAccessService,
		OrganizationApiKeyRevocationService,
		OrganizationDeletionService,
		OrganizationInvitationDirectoryService,
		OrganizationMemberDirectoryService,
		OrganizationRoleDirectoryService,
		AccountRemovalService,
		UnapprovedUserRetentionService,
	],
	exports: [
		AdministratorBootstrapService,
		AuthAddonService,
		EnvVarAccessService,
		HumanVerificationService,
		MachineEnrollmentKeyService,
		OrganizationAccessService,
		AccountRemovalService,
		UnapprovedUserRetentionService,
	],
})
export class AuthModule {}
