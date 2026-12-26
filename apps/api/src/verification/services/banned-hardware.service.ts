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
	BadRequestException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { AbuseCase } from '../../abuse/entities/abuse-case.entity';
import { QUERY_ORDERS } from '../../common/constants/sort.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { findCursorPage } from '../../common/utils/pagination/cursor-page.util';
import { addYears } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { BANNED_HARDWARE_REVIEW_YEARS } from '../constants/banned-hardware.constants';
import {
	type BanHardwareDto,
	type BannedHardwarePageDto,
	type HardwareBanDto,
	type ListBannedHardwareQueryDto,
	toBannedHardwareDto,
} from '../dto/banned-hardware.dto';
import { BannedHardware } from '../entities/banned-hardware.entity';
import { MachineFingerprintComponent } from '../entities/machine-fingerprint-component.entity';
import { VerificationReview } from '../entities/verification-review.entity';
import { BannedHardwareSortField } from '../enums/banned-hardware-sort-field.enum';
import { BannedHardwareSource } from '../enums/banned-hardware-source.enum';
import { VerificationErrorCode } from '../enums/verification-error-code.enum';
import { bannedHardwareFilter } from '../queries/admin-verification.query';
import { banMachineHardware } from '../queries/banned-hardware.query';

const SORT_PROPERTIES = {
	[BannedHardwareSortField.BANNED_AT]: 'bannedAt',
	[BannedHardwareSortField.REVIEW_AT]: 'reviewAt',
} as const satisfies Record<BannedHardwareSortField, keyof BannedHardware>;

interface BanOrigin {
	machineId: string;
	abuseCaseId: string | null;
	verificationReviewId: string | null;
}

function sourceNotFound(): NotFoundException {
	return new NotFoundException(
		apiError(
			VerificationErrorCode.BAN_SOURCE_NOT_FOUND,
			'The abuse case or verification review was not found. Reload the page and try again.'
		)
	);
}

@Injectable()
export class BannedHardwareService {
	constructor(private readonly entityManager: EntityManager) {}

	async list(
		query: ListBannedHardwareQueryDto
	): Promise<BannedHardwarePageDto> {
		const order = QUERY_ORDERS[query.order];
		const page = await findCursorPage(
			this.entityManager.fork(),
			BannedHardware,
			{
				where: bannedHardwareFilter(query),
				orderBy: { [SORT_PROPERTIES[query.sort]]: order, id: order },
				limit: query.limit,
				cursor: query.cursor,
			}
		);
		return { ...page, items: page.items.map(toBannedHardwareDto) };
	}

	ban(input: BanHardwareDto, adminUserId: string): Promise<HardwareBanDto> {
		return this.entityManager.fork().transactional(async (manager) => {
			const origin = await this.origin(manager, input);
			const reported = await manager.count(MachineFingerprintComponent, {
				machineId: origin.machineId,
			});
			if (reported === 0) {
				throw new BadRequestException(
					apiError(
						VerificationErrorCode.HARDWARE_UNREPORTED,
						'The machine has not reported its hardware IDs yet, so there is nothing to ban. Restrict or delist the machine instead.'
					)
				);
			}
			const now = await databaseNow(manager);
			const bannedComponents = await banMachineHardware(manager, {
				...origin,
				reason: input.reason,
				bannedBy: adminUserId,
				reviewAt: addYears(now, BANNED_HARDWARE_REVIEW_YEARS),
			});
			return { machineId: origin.machineId, bannedComponents };
		});
	}

	async lift(id: string): Promise<void> {
		const deleted = await this.entityManager
			.fork()
			.nativeDelete(BannedHardware, { id });
		if (deleted === 0) {
			throw new NotFoundException(
				apiError(
					VerificationErrorCode.BANNED_HARDWARE_NOT_FOUND,
					'The hardware ban was not found. Reload the list of banned hardware.'
				)
			);
		}
	}

	private async origin(
		manager: EntityManager,
		input: BanHardwareDto
	): Promise<BanOrigin> {
		if (input.source === BannedHardwareSource.VERIFICATION_REVIEW) {
			const review = await manager.findOne(
				VerificationReview,
				{ id: input.sourceId },
				{ fields: ['machineId'] }
			);
			if (!review) throw sourceNotFound();
			return {
				machineId: review.machineId,
				abuseCaseId: null,
				verificationReviewId: input.sourceId,
			};
		}
		const abuseCase = await manager.findOne(
			AbuseCase,
			{ id: input.sourceId },
			{ fields: ['machineId'] }
		);
		if (!abuseCase) throw sourceNotFound();
		if (!abuseCase.machineId) {
			throw new BadRequestException(
				apiError(
					VerificationErrorCode.BAN_SOURCE_WITHOUT_MACHINE,
					'The abuse case is not tied to a machine, so there is no hardware to ban.'
				)
			);
		}
		return {
			machineId: abuseCase.machineId,
			abuseCaseId: input.sourceId,
			verificationReviewId: null,
		};
	}
}
