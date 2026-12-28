/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type FilterQuery, LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Inject,
	Injectable,
	NotFoundException,
	ServiceUnavailableException,
} from '@nestjs/common';
import { snapflowEscrowAbi } from '@snapflow/contracts/escrow';
import {
	type Address,
	encodeFunctionData,
	type PublicClient,
	zeroHash,
} from 'viem';
import { findCursorPage } from '../../../common/utils/pagination/cursor-page.util';
import { containsPattern } from '../../../common/utils/pagination/like-pattern.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	SANCTIONS_SAFE_BATCH,
	SanctionsCaseErrorCode,
} from '../../constants/sanctions.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import type { SafeTransactionBatch } from '../../dto/safe/safe-transaction-batch.dto';
import {
	type ListOfacReportsQueryDto,
	type OfacReportPageDto,
	toOfacReportDto,
} from '../../dto/sanctions/ofac-report.dto';
import {
	type ListSanctionsCasesQueryDto,
	type SanctionsCaseDto,
	type SanctionsCasePageDto,
	toSanctionsCaseDto,
} from '../../dto/sanctions/sanctions-case.dto';
import {
	type SanctionsListStatusDto,
	toSanctionsListStatusDto,
} from '../../dto/sanctions/sanctions-list-source.dto';
import { BlockedPropertyBatch } from '../../entities/sanctions/blocked-property-batch.entity';
import { OfacReport } from '../../entities/sanctions/ofac-report.entity';
import { SanctionsCase } from '../../entities/sanctions/sanctions-case.entity';
import { SanctionsListSource } from '../../entities/sanctions/sanctions-list-source.entity';
import type { SanctionsListSource as SanctionsListSourceName } from '../../enums/sanctions/sanctions-list-source.enum';
import { latestRoleHolder } from '../../queries/escrow/role-holder.query';
import {
	addressesDeniedForOthers,
	organizationDepositingAddresses,
} from '../../queries/sanctions/depositing-addresses.query';
import {
	casesWithOpenAppeal,
	latestAppeals,
} from '../../queries/sanctions/sanctions-appeal.query';
import {
	caseSubjects,
	listedEntryKey,
	listedParties,
	organizationMachineStandings,
	organizationNames,
	sanctionsCaseIdsMatching,
} from '../../queries/sanctions/sanctions-case-details.query';
import { serviceStoppingCases } from '../../queries/sanctions/service-stopping-cases.query';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';
import { safeTransactionBatch } from '../../utils/safe/safe-transaction-batch.util';
import {
	NO_BLOCKED_PROPERTY_BATCHES,
	standingsByCase,
} from '../../utils/sanctions/blocked-property.util';
import { RELEASABLE_SANCTIONS_CASE_STATUSES } from '../../utils/sanctions/sanctions-enforcement.util';

function reportFilter(filed: boolean | undefined): FilterQuery<OfacReport> {
	if (filed === undefined) return {};
	return filed
		? { $or: [{ filedAt: { $ne: null } }, { closedAt: { $ne: null } }] }
		: { filedAt: null, closedAt: null };
}

function caseNotFound(): NotFoundException {
	return new NotFoundException({
		code: SanctionsCaseErrorCode.NOT_FOUND,
		message: 'No sanctions case has this id',
	});
}

@Injectable()
export class SanctionsAdminService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient
	) {}

	async listCases(
		query: ListSanctionsCasesQueryDto
	): Promise<SanctionsCasePageDto> {
		const manager = this.entityManager.fork();
		const search = query.query?.trim();
		const page = await findCursorPage(manager, SanctionsCase, {
			where: {
				$and: [
					query.openAppeal === undefined
						? {}
						: {
								id: {
									[query.openAppeal ? '$in' : '$nin']:
										await casesWithOpenAppeal(manager),
								},
							},
					search
						? {
								id: {
									$in: await sanctionsCaseIdsMatching(
										manager,
										containsPattern(search),
										search
									),
								},
							}
						: {},
				],
				...(query.organizationId
					? { organizationId: query.organizationId }
					: {}),
				...(query.status ? { status: query.status } : {}),
				...(query.side ? { side: query.side } : {}),
			},
			orderBy: { openedAt: QueryOrder.DESC, id: QueryOrder.DESC },
			cursor: query.cursor,
			limit: query.limit,
		});
		return {
			items: await this.caseDtos(manager, page.items),
			nextCursor: page.nextCursor,
		};
	}

	async getCase(caseId: string): Promise<SanctionsCaseDto> {
		const manager = this.entityManager.fork();
		const found = await manager.findOne(SanctionsCase, { id: caseId });
		if (!found) throw caseNotFound();
		const [dto] = await this.caseDtos(manager, [found]);
		return dto;
	}

	private async caseDtos(
		manager: EntityManager,
		cases: readonly SanctionsCase[]
	): Promise<SanctionsCaseDto[]> {
		const caseIds = cases.map(({ id }) => id);
		const organizationIds = cases.flatMap(
			({ organizationId }) => organizationId ?? []
		);
		const appeals = await latestAppeals(manager, caseIds);
		const batches = await manager.find(BlockedPropertyBatch, {
			caseId: { $in: caseIds },
		});
		const names = await organizationNames(manager, organizationIds);
		const machines = await organizationMachineStandings(
			manager,
			organizationIds
		);
		const subjects = await caseSubjects(manager, cases);
		const parties = await listedParties(
			manager,
			cases.flatMap(({ sources }) => sources)
		);
		const standings = standingsByCase(batches);
		return cases.map((found) =>
			toSanctionsCaseDto(found, {
				appeal: appeals.get(found.id) ?? null,
				property: standings.get(found.id) ?? NO_BLOCKED_PROPERTY_BATCHES,
				organizationName:
					(found.organizationId && names.get(found.organizationId)) ?? null,
				subject: subjects.get(found.subjectId) ?? null,
				machines:
					(found.organizationId && machines.get(found.organizationId)) || null,
				listedParty: (source) => parties.get(listedEntryKey(source)) ?? null,
			})
		);
	}

	async listReports(
		query: ListOfacReportsQueryDto
	): Promise<OfacReportPageDto> {
		const page = await findCursorPage(this.entityManager.fork(), OfacReport, {
			where: reportFilter(query.filed),
			orderBy: { dueAt: QueryOrder.ASC, id: QueryOrder.ASC },
			cursor: query.cursor,
			limit: query.limit,
		});
		return {
			items: page.items.map(toOfacReportDto),
			nextCursor: page.nextCursor,
		};
	}

	async listSources(): Promise<SanctionsListStatusDto[]> {
		const sources = await this.entityManager
			.fork()
			.find(SanctionsListSource, {}, { orderBy: { source: QueryOrder.ASC } });
		return sources.map(toSanctionsListStatusDto);
	}

	approveHeld(
		source: SanctionsListSourceName,
		userId: string
	): Promise<SanctionsListStatusDto> {
		return this.entityManager.fork().transactional(async (manager) => {
			const stored = await manager.findOne(
				SanctionsListSource,
				{ source },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!stored?.heldVersion) {
				throw new ConflictException({
					code: SanctionsCaseErrorCode.LIST_SOURCE_NOT_HELD,
					message: 'This list has no held version to approve',
				});
			}
			manager.assign(stored, {
				approvedVersion: stored.heldVersion,
				approvedDigest: stored.heldDigest,
				approvedByUserId: userId,
			});
			return toSanctionsListStatusDto(stored);
		});
	}

	async depositRelease(caseId: string): Promise<SafeTransactionBatch> {
		const manager = this.entityManager.fork();
		const found = await manager.findOne(SanctionsCase, { id: caseId });
		if (!found) throw caseNotFound();
		const organizationId = found.organizationId;
		if (
			!RELEASABLE_SANCTIONS_CASE_STATUSES.has(found.status) ||
			!organizationId
		) {
			throw new ConflictException({
				code: SanctionsCaseErrorCode.RELEASE_NOT_ALLOWED,
				message:
					'Deposits are allowed again only after the case was cleared, delisted or licensed',
			});
		}
		const stopping = await serviceStoppingCases(manager, [organizationId]);
		if (stopping.length > 0) {
			throw new ConflictException({
				code: SanctionsCaseErrorCode.RELEASE_NOT_ALLOWED,
				message: `Sanctions case ${stopping[0].id} still stops this organization's service`,
			});
		}
		const escrow = configuredEscrow(this.config);
		const heldForOthers = await addressesDeniedForOthers(
			manager,
			organizationId
		);
		const denied: Address[] = [];
		for (const account of await organizationDepositingAddresses(
			manager,
			organizationId
		)) {
			if (heldForOthers.has(account)) continue;
			const allowed = await this.client.readContract({
				address: escrow.contractAddress,
				abi: snapflowEscrowAbi,
				functionName: 'depositAllowed',
				args: [account],
			});
			if (!allowed) denied.push(account);
		}
		if (denied.length === 0) {
			throw new ConflictException({
				code: SanctionsCaseErrorCode.NO_DENIED_DEPOSITS,
				message:
					heldForOthers.size > 0
						? `No address of this organization can be allowed again: ${[...heldForOthers].join(', ')} also paid for another organization whose sanctions case still stops its service`
						: 'No address of this organization is denied deposits',
			});
		}
		const adminSafe = await latestRoleHolder(manager, escrow, zeroHash);
		if (!adminSafe) {
			throw new ServiceUnavailableException({
				code: SanctionsCaseErrorCode.ADMIN_SAFE_UNKNOWN,
				message: 'No indexed RoleGranted event names the escrow admin Safe yet',
			});
		}
		return safeTransactionBatch(
			escrow.chainId,
			adminSafe,
			SANCTIONS_SAFE_BATCH.DEPOSIT_RELEASE_NAME,
			`Allow deposits again from ${denied.length} addresses of organization ${organizationId} (sanctions case ${found.id})`,
			denied.map((account) => ({
				to: escrow.contractAddress,
				data: encodeFunctionData({
					abi: snapflowEscrowAbi,
					functionName: 'allowDeposits',
					args: [account],
				}),
			})),
			await databaseNow(manager)
		);
	}
}
