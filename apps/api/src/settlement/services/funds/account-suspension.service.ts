/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Inject,
	Injectable,
	NotFoundException,
	ServiceUnavailableException,
} from '@nestjs/common';
import { snapflowEscrowAbi } from '@snapflow/contracts/escrow';
import { PUBLIC_PRICING } from '@snapflow/schemas/billing/constants/public-pricing.constants';
import {
	type Address,
	encodeFunctionData,
	type Hex,
	type PublicClient,
} from 'viem';
import { FundingNoticeKind } from '../../../billing/constants/funding.constants';
import { FundingNoticeEvent } from '../../../billing/events/funding-notice.event';
import { addDays } from '../../../common/utils/time.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	enqueueFundingNotice,
	noticeKey,
} from '../../../notification/utils/notice-outbox.util';
import { OrganizationSuspensionKind } from '../../../organization/enums/organization-suspension-kind.enum';
import { OrganizationSuspensionService } from '../../../organization/services/organization-suspension.service';
import {
	ACCOUNT_SUSPENSION_REASON_LABEL,
	ACCOUNT_SUSPENSION_REASON_VALUE,
	AccountSuspensionErrorCode,
	COMPLIANCE_ROLE_FUNCTION,
} from '../../constants/account-suspension.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import type {
	LiftedAccountSuspension,
	SuspendAccountDto,
} from '../../dto/escrow/account-suspension.dto';
import type { SafeTransactionBatch } from '../../dto/safe/safe-transaction-batch.dto';
import { TeamWallet } from '../../entities/wallets/team-wallet.entity';
import { latestRoleHolder } from '../../queries/escrow/role-holder.query';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';
import { safeTransactionBatch } from '../../utils/safe/safe-transaction-batch.util';

const IMMEDIATE_CLEANUP_HOURS = 0;

@Injectable()
export class AccountSuspensionService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly suspensions: OrganizationSuspensionService
	) {}

	async suspend(
		organizationId: string,
		input: SuspendAccountDto
	): Promise<SafeTransactionBatch> {
		const safe = await this.teamSafe(organizationId);
		const used = await this.client.readContract({
			...this.escrow(),
			functionName: 'suspensionUsed',
			args: [safe],
		});
		if (used) {
			throw new ConflictException({
				code: AccountSuspensionErrorCode.SUSPENSION_USED,
				message:
					'The escrow allows one suspension per account and this team wallet already had it',
			});
		}
		await this.suspensions.place(
			[organizationId],
			OrganizationSuspensionKind.PAYMENT_REVIEW,
			{
				terms: {
					until: addDays(
						await databaseNow(this.entityManager),
						PUBLIC_PRICING.FRAUD_SUSPENSION_DAYS
					),
					cleanupGracePeriodHours: IMMEDIATE_CLEANUP_HOURS,
				},
			}
		);
		await this.notifySuspended(organizationId, safe, input);
		return this.batch(
			`Suspend team wallet ${safe}`,
			`Suspend the escrow account of organization ${organizationId} for ${input.reason}`,
			encodeFunctionData({
				abi: snapflowEscrowAbi,
				functionName: 'suspendAccount',
				args: [safe, ACCOUNT_SUSPENSION_REASON_VALUE[input.reason]],
			})
		);
	}

	async lift(organizationId: string): Promise<LiftedAccountSuspension> {
		const safe = await this.teamSafe(organizationId);
		const suspended = await this.client.readContract({
			...this.escrow(),
			functionName: 'isSuspended',
			args: [safe],
		});
		const lifted = await this.entityManager
			.fork()
			.transactional((manager) =>
				this.suspensions.liftIn(
					manager,
					[organizationId],
					OrganizationSuspensionKind.PAYMENT_REVIEW
				)
			);
		if (!suspended) {
			if (lifted.length > 0) return { batch: null };
			throw new ConflictException({
				code: AccountSuspensionErrorCode.NOT_SUSPENDED,
				message: 'The team wallet is not suspended',
			});
		}
		return {
			batch: await this.batch(
				`Lift the suspension of team wallet ${safe}`,
				`Lift the escrow account suspension of organization ${organizationId}`,
				encodeFunctionData({
					abi: snapflowEscrowAbi,
					functionName: 'liftSuspension',
					args: [safe],
				})
			),
		};
	}

	private async teamSafe(organizationId: string): Promise<Address> {
		const wallet = await this.entityManager
			.fork()
			.findOne(
				TeamWallet,
				{ organizationId, chainId: this.config.get('settlement.chainId') },
				{ fields: ['safeAddress'] }
			);
		if (!wallet) {
			throw new NotFoundException({
				code: AccountSuspensionErrorCode.TEAM_WALLET_REQUIRED,
				message: 'The organization has no team wallet',
			});
		}
		return wallet.safeAddress;
	}

	private async batch(
		name: string,
		description: string,
		data: Hex
	): Promise<SafeTransactionBatch> {
		const manager = this.entityManager.fork();
		const escrow = configuredEscrow(this.config);
		const role = await this.client.readContract({
			...this.escrow(),
			functionName: COMPLIANCE_ROLE_FUNCTION,
		});
		const complianceSafe = await latestRoleHolder(manager, escrow, role);
		if (!complianceSafe) {
			throw new ServiceUnavailableException({
				code: AccountSuspensionErrorCode.COMPLIANCE_SAFE_UNKNOWN,
				message:
					'No indexed RoleGranted event names the escrow compliance Safe yet',
			});
		}
		return safeTransactionBatch(
			escrow.chainId,
			complianceSafe,
			name,
			description,
			[{ to: escrow.contractAddress, data }],
			await databaseNow(manager)
		);
	}

	private escrow() {
		return {
			address: this.config.get('settlement.escrowAddress'),
			abi: snapflowEscrowAbi,
		} as const;
	}

	private async notifySuspended(
		organizationId: string,
		safe: string,
		input: SuspendAccountDto
	): Promise<void> {
		const kind = FundingNoticeKind.ACCOUNT_SUSPENDED;
		await enqueueFundingNotice(
			this.entityManager,
			new FundingNoticeEvent(
				organizationId,
				noticeKey(kind, safe),
				{ kind, reason: ACCOUNT_SUSPENSION_REASON_LABEL[input.reason] },
				await databaseNow(this.entityManager)
			)
		);
	}
}
