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
	Logger,
	NotFoundException,
	ServiceUnavailableException,
} from '@nestjs/common';
import { AbuseReportCategory } from '@snapflow/schemas/abuse/enums/abuse-report-category.enum';
import {
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_DAY,
} from '@snapflow/schemas/common/constants/time.constants';
import { BillingReceiptErrorCode } from '../../billing/constants/billing-receipt.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { addSeconds } from '../../common/utils/time.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { Machine } from '../../machine/entities/machine.entity';
import { MachineNotFoundException } from '../../machine/exceptions/machine-not-found.exception';
import {
	ABUSE_RESPONSE_TARGETS,
	AbuseReportErrorCode,
	ISP_COMPLAINT_TARGET,
} from '../constants/abuse-report.constants';
import {
	CONNECTION_RECORDS,
	ConnectionWorkloadKind,
	ISP_COMPLAINT_LIST_LIMIT,
	ISP_COMPLAINT_MATCHING,
} from '../constants/isp-complaint.constants';
import {
	type IspComplaintDto,
	toIspComplaintDto,
} from '../dto/abuse-report.dto';
import type { CreateIspComplaintDto } from '../dto/abuse-report-intake.dto';
import type {
	MachineConnectionFlowDto,
	MachineConnectionReportDto,
} from '../dto/machine-connection-report.dto';
import { AbuseReport } from '../entities/abuse-report.entity';
import { AbuseReportStatus } from '../enums/abuse-report-status.enum';
import { AbuseReporterType } from '../enums/abuse-reporter-type.enum';
import { IspComplaintOutcome } from '../enums/isp-complaint-outcome.enum';
import { IspComplaintProtocol } from '../enums/isp-complaint-protocol.enum';
import {
	connectionCoverage,
	recordConnectionCoverage,
} from '../queries/connection-coverage.query';
import {
	attributedWorkloads,
	organizationsBuildingOnMachine,
	upsertConnectionRecords,
	workloadsPlacedOnMachine,
} from '../queries/connection-record.query';
import { machineAddressCovered } from '../queries/machine-public-address.query';
import { abuseCaseOwner } from '../queries/open-abuse-case.query';
import { renderIspStatementPdf } from '../templates/isp-statement-document';
import { abuseResponseDueAt } from '../utils/abuse-response-target.util';
import { ispStatementContent } from '../utils/isp-statement.util';
import { AbuseCaseActionService } from './abuse-case-action.service';
import { AbuseEvidenceService } from './abuse-evidence.service';

const OUTCOME_STATUS = {
	[IspComplaintOutcome.NOT_SNAPFLOW]: AbuseReportStatus.UNMATCHED,
	[IspComplaintOutcome.ATTRIBUTED]: AbuseReportStatus.MATCHED,
	[IspComplaintOutcome.MANUAL_REVIEW]: AbuseReportStatus.IN_REVIEW,
	[IspComplaintOutcome.RECORDS_INCOMPLETE]: AbuseReportStatus.IN_REVIEW,
} as const satisfies Record<IspComplaintOutcome, AbuseReportStatus>;

const NO_MATCH = 0;
const SINGLE_MATCH = 1;

@Injectable()
export class IspComplaintService {
	private readonly logger = new Logger(IspComplaintService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly actions: AbuseCaseActionService,
		private readonly evidence: AbuseEvidenceService,
		private readonly config: TypedConfigService
	) {}

	async ingestConnections(
		machineId: string,
		report: MachineConnectionReportDto
	): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const now = await databaseNow(manager);
			const window = reportWindow(report, now);
			const placed = await workloadsPlacedOnMachine(
				manager,
				machineId,
				report.workloads.map(({ workloadId }) => workloadId),
				window
			);
			const workloadOrganizations = new Map(
				placed.map((workload) => [workload.id, workload.organizationId])
			);
			const buildingOrganizations = await organizationsBuildingOnMachine(
				manager,
				machineId,
				report.builders.map(({ organizationId }) => organizationId),
				window
			);
			const workloads = [
				...report.workloads.map(({ workloadId, ...connections }) => ({
					...connections,
					workloadId,
					workloadKind: ConnectionWorkloadKind.WORKLOAD,
					organizationId: workloadOrganizations.get(workloadId),
				})),
				...report.builders.map(
					({ builderId, organizationId, ...connections }) => ({
						...connections,
						workloadId: builderId,
						workloadKind: ConnectionWorkloadKind.BUILDER,
						organizationId: buildingOrganizations.has(organizationId)
							? organizationId
							: undefined,
					})
				),
			];
			const observed = observedIn(window);
			const flowsInWindow = workloads.every(({ flows }) =>
				flows.every(observed)
			);
			const rows = workloads.flatMap(
				({ flows, workloadId, workloadKind, organizationId }) =>
					organizationId
						? flows.filter(observed).map((flow) => ({
								...flow,
								workloadId,
								workloadKind,
								organizationId,
								machineId,
							}))
						: []
			);
			await upsertConnectionRecords(manager, rows);
			await recordConnectionCoverage(manager, machineId, {
				...window,
				complete:
					report.complete && flowsInWindow && clockInSync(report.sentAt, now),
				overflowWorkloadIds: workloads
					.filter(
						({ overflowed, organizationId }) => overflowed || !organizationId
					)
					.map(({ workloadId }) => workloadId),
			});
		});
	}

	async create(
		machineId: string,
		hostOrganizationId: string,
		userId: string,
		complaint: CreateIspComplaintDto
	): Promise<IspComplaintDto> {
		assertWindow(complaint);
		await this.ownedMachine(machineId, hostOrganizationId);
		const window = {
			from: addSeconds(
				new Date(complaint.observedFrom),
				-ISP_COMPLAINT_MATCHING.clockSkewSeconds
			),
			until: addSeconds(
				new Date(complaint.observedUntil),
				ISP_COMPLAINT_MATCHING.clockSkewSeconds
			),
		};
		const report = await this.entityManager
			.fork()
			.transactional(async (manager) => {
				const complete =
					complaint.protocol !== IspComplaintProtocol.ICMP &&
					(await this.recordsComplete(
						manager,
						machineId,
						complaint.sourceAddress,
						window
					));
				const matches = complete
					? await attributedWorkloads(manager, {
							machineId,
							destinationAddress: complaint.destinationAddress,
							destinationPort: complaint.destinationPort ?? null,
							protocol: complaint.protocol,
							...window,
						})
					: [];
				const outcome = complete
					? outcomeOf(matches)
					: IspComplaintOutcome.RECORDS_INCOMPLETE;
				const now = await databaseNow(manager);
				const { complaintText, ...details } = complaint;
				const created = manager.create(AbuseReport, {
					reporterType: AbuseReporterType.HOST,
					category: AbuseReportCategory.NETWORK_ABUSE,
					url: null,
					hostname: null,
					description: complaintText,
					reporterName: null,
					reporterEmail: null,
					reporterUserId: userId,
					reporterOrganizationId: hostOrganizationId,
					dmca: null,
					ispComplaint: details,
					ispOutcome: outcome,
					status: OUTCOME_STATUS[outcome],
					acknowledgedAt: now,
					machineId,
					dueAt: abuseResponseDueAt(
						ABUSE_RESPONSE_TARGETS[ISP_COMPLAINT_TARGET],
						now
					),
				});
				const [match] = matches;
				if (matches.length === SINGLE_MATCH && match) {
					created.organizationId = match.organizationId;
				}
				if (outcome === IspComplaintOutcome.ATTRIBUTED && match) {
					const abuseCase = await this.actions.openForReport(
						manager,
						{
							...(await abuseCaseOwner(manager, match.workloadId)),
							workloadId: match.workloadId,
							organizationId: match.organizationId,
							machineId,
						},
						AbuseReportCategory.NETWORK_ABUSE,
						now
					);
					created.abuseCaseId = abuseCase.id;
					created.workloadId = match.workloadId;
				}
				await manager.flush();
				return created;
			});
		if (report.abuseCaseId && report.workloadId) {
			const caseId = report.abuseCaseId;
			await this.evidence
				.capture(caseId, report.workloadId, {
					page: null,
					restricted: false,
				})
				.catch((error: unknown) =>
					this.logger.error(
						`Could not capture evidence for abuse case ${caseId}: ${errorMessage(error)}`
					)
				);
		}
		return toIspComplaintDto(report);
	}

	async list(
		machineId: string,
		hostOrganizationId: string
	): Promise<IspComplaintDto[]> {
		await this.ownedMachine(machineId, hostOrganizationId);
		const reports = await this.entityManager.fork().find(
			AbuseReport,
			{
				machineId,
				reporterOrganizationId: hostOrganizationId,
				reporterType: AbuseReporterType.HOST,
			},
			{ orderBy: { createdAt: 'DESC' }, limit: ISP_COMPLAINT_LIST_LIMIT }
		);
		return reports.map(toIspComplaintDto);
	}

	async statement(
		machineId: string,
		hostOrganizationId: string,
		reportId: string
	): Promise<Buffer> {
		await this.ownedMachine(machineId, hostOrganizationId);
		const report = await this.entityManager.fork().findOne(AbuseReport, {
			id: reportId,
			machineId,
			reporterOrganizationId: hostOrganizationId,
			reporterType: AbuseReporterType.HOST,
		});
		if (!report?.ispComplaint || !report.ispOutcome) {
			throw new NotFoundException(
				apiError(
					AbuseReportErrorCode.REPORT_NOT_FOUND,
					'The complaint does not exist on this machine.'
				)
			);
		}
		const issuer = this.config.get('receipts').issuer;
		if (!issuer) {
			throw new ServiceUnavailableException(
				apiError(
					BillingReceiptErrorCode.NOT_CONFIGURED,
					'Statements are not available until the operator sets its legal details.'
				)
			);
		}
		return renderIspStatementPdf(
			ispStatementContent({
				reportId: report.id,
				machineId,
				issuedAt: report.createdAt,
				outcome: report.ispOutcome,
				complaint: report.ispComplaint,
			}),
			issuer
		);
	}

	private async recordsComplete(
		manager: EntityManager,
		machineId: string,
		sourceAddress: string,
		window: { from: Date; until: Date }
	): Promise<boolean> {
		const coverage = await connectionCoverage(
			manager,
			machineId,
			window,
			this.config.get('retention.workloadConnectionRecordDays') *
				SECONDS_PER_DAY
		);
		return (
			!coverage.expired &&
			coverage.covered &&
			!coverage.overflowed &&
			(await machineAddressCovered(manager, machineId, sourceAddress, window))
		);
	}

	private async ownedMachine(
		machineId: string,
		organizationId: string
	): Promise<void> {
		const owned = await this.entityManager
			.fork()
			.count(Machine, { id: machineId, organizationId });
		if (owned === 0) throw new MachineNotFoundException(machineId);
	}
}

function outcomeOf(
	matches: Awaited<ReturnType<typeof attributedWorkloads>>
): IspComplaintOutcome {
	if (matches.length === NO_MATCH) return IspComplaintOutcome.NOT_SNAPFLOW;
	const [match] = matches;
	return matches.length === SINGLE_MATCH &&
		match?.workloadKind === ConnectionWorkloadKind.WORKLOAD
		? IspComplaintOutcome.ATTRIBUTED
		: IspComplaintOutcome.MANUAL_REVIEW;
}

function reportWindow(report: MachineConnectionReportDto, now: Date) {
	const windowStart = new Date(report.windowStart);
	const windowEnd = new Date(report.windowEnd);
	const seconds =
		(windowEnd.getTime() - windowStart.getTime()) / MILLISECONDS_PER_SECOND;
	if (
		seconds < 0 ||
		seconds > CONNECTION_RECORDS.maximumWindowSeconds ||
		windowEnd > addSeconds(now, CONNECTION_RECORDS.maximumClockSkewSeconds)
	) {
		throw new BadRequestException(
			apiError(
				AbuseReportErrorCode.CONNECTION_WINDOW_INVALID,
				'The connection report period must end after it starts, span at most one day and not lie in the future.'
			)
		);
	}
	return { windowStart, windowEnd };
}

function observedIn({
	windowStart,
	windowEnd,
}: ReturnType<typeof reportWindow>) {
	const earliest = addSeconds(
		windowStart,
		-CONNECTION_RECORDS.flowLookbackSeconds
	);
	const latest = addSeconds(
		windowEnd,
		CONNECTION_RECORDS.maximumClockSkewSeconds
	);
	return ({ firstSeenAt, lastSeenAt }: MachineConnectionFlowDto) => {
		const firstSeen = new Date(firstSeenAt);
		const lastSeen = new Date(lastSeenAt);
		return firstSeen >= earliest && firstSeen <= lastSeen && lastSeen <= latest;
	};
}

function clockInSync(sentAt: string, now: Date): boolean {
	return (
		Math.abs(now.getTime() - new Date(sentAt).getTime()) <=
		CONNECTION_RECORDS.maximumClockSkewSeconds * MILLISECONDS_PER_SECOND
	);
}

function assertWindow(complaint: CreateIspComplaintDto): void {
	const seconds =
		(Date.parse(complaint.observedUntil) - Date.parse(complaint.observedFrom)) /
		MILLISECONDS_PER_SECOND;
	const latestEnd = addSeconds(
		new Date(),
		CONNECTION_RECORDS.maximumClockSkewSeconds
	);
	if (
		seconds < 0 ||
		seconds > ISP_COMPLAINT_MATCHING.maximumWindowSeconds ||
		Date.parse(complaint.observedUntil) > latestEnd.getTime()
	) {
		throw new BadRequestException(
			apiError(
				AbuseReportErrorCode.WINDOW_INVALID,
				'The complaint period must end after it starts, span at most 7 days and not lie in the future.'
			)
		);
	}
}
