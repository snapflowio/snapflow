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
	type CanActivate,
	ConflictException,
	type ExecutionContext,
	ForbiddenException,
	Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { BillingReceiptErrorCode } from '../../billing/constants/billing-receipt.constants';
import { isOrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { apiError } from '../../common/utils/error/api-error.util';
import {
	CONSUMER_DECLARATION_MESSAGE,
	IMMEDIATE_PERFORMANCE_MESSAGE,
} from '../constants/consumer-declaration.constants';
import { LegalErrorCode } from '../enums/legal-error-code.enum';
import {
	type ConsumerDeclaration,
	consumerDeclaration,
} from '../queries/consumer-declaration.query';

function immediatePerformanceRequired(): ForbiddenException {
	return new ForbiddenException(
		apiError(
			LegalErrorCode.CONSUMER_IMMEDIATE_PERFORMANCE_REQUIRED,
			IMMEDIATE_PERFORMANCE_MESSAGE
		)
	);
}

@Injectable()
abstract class ConsumerDeclarationGuard implements CanActivate {
	constructor(private readonly entityManager: EntityManager) {}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		const { user } = context.switchToHttp().getRequest<Request>();
		if (!isOrganizationAuthContext(user)) return true;
		this.check(
			await consumerDeclaration(this.entityManager.fork(), user.organizationId)
		);
		return true;
	}

	protected abstract check(declaration: ConsumerDeclaration): void;
}

@Injectable()
export class ImmediatePerformanceGuard extends ConsumerDeclarationGuard {
	protected check(declaration: ConsumerDeclaration): void {
		if (
			declaration.consumerProtected &&
			!declaration.immediatePerformanceRequested
		) {
			throw immediatePerformanceRequired();
		}
	}
}

@Injectable()
export class FundingDeclarationGuard extends ConsumerDeclarationGuard {
	protected check(declaration: ConsumerDeclaration): void {
		if (!declaration.declared) {
			throw new ConflictException(
				apiError(
					BillingReceiptErrorCode.PROFILE_REQUIRED,
					CONSUMER_DECLARATION_MESSAGE
				)
			);
		}
		if (
			declaration.consumerProtected &&
			!declaration.immediatePerformanceRequested
		) {
			throw immediatePerformanceRequired();
		}
	}
}
