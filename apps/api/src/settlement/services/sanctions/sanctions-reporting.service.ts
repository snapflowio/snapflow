/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import {
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_DAY,
} from '@snapflow/schemas/common/constants/time.constants';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { ZERO_MICRO_USD } from '../../constants/escrow.constants';
import {
	OFAC_LEGAL_AUTHORITY,
	SanctionsCaseErrorCode,
} from '../../constants/sanctions.constants';
import { SettlementAlertKind } from '../../constants/settlement-alert.constants';
import { OfacReport } from '../../entities/sanctions/ofac-report.entity';
import { SanctionsCase } from '../../entities/sanctions/sanctions-case.entity';
import { SanctionsRejection } from '../../entities/sanctions/sanctions-rejection.entity';
import { SanctionsSubject } from '../../entities/sanctions/sanctions-subject.entity';
import { OfacReportKind } from '../../enums/sanctions/ofac-report-kind.enum';
import { SanctionsCaseStatus } from '../../enums/sanctions/sanctions-case-status.enum';
import { blockReductionTransactionHashes } from '../../queries/sanctions/sanctions-enforcement.query';
import { ofacReportPayload } from '../../utils/sanctions/ofac-report-payload.util';
import {
	annualReportDates,
	reportAlertDue,
	reportDueAt,
} from '../../utils/sanctions/ofac-report-schedule.util';
import { SettlementAlertService } from '../alerts/settlement-alert.service';

export interface ReportFiling {
	readonly orsReference: string;
}

export interface ReportClosing {
	readonly note: string;
}

const REFRESHED_REPORT_AUTHORITY: ReadonlyMap<OfacReportKind, string> = new Map(
	[
		[OfacReportKind.BLOCKED_INITIAL, OFAC_LEGAL_AUTHORITY.BLOCKED_INITIAL],
		[OfacReportKind.INFORMATION_LETTER, OFAC_LEGAL_AUTHORITY.BLOCKED_INITIAL],
		[OfacReportKind.UNBLOCKING, OFAC_LEGAL_AUTHORITY.UNBLOCKING],
	]
);

const HOLDER_PROPERTY_REPORT_KINDS: ReadonlySet<OfacReportKind> = new Set([
	OfacReportKind.BLOCKED_INITIAL,
	OfacReportKind.INFORMATION_LETTER,
]);

const ANNUAL_REPORT_STATUSES = [
	SanctionsCaseStatus.CONFIRMED,
	SanctionsCaseStatus.DELISTING_CANDIDATE,
] as const;

const OPEN_REPORT = { filedAt: null, closedAt: null } as const;

@Injectable()
export class SanctionsReportingService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly alerts: SettlementAlertService
	) {}

	async caseConfirmed(
		manager: EntityManager,
		reportCase: SanctionsCase
	): Promise<void> {
		const existing = await manager.count(OfacReport, {
			caseId: reportCase.id,
			kind: OfacReportKind.BLOCKED_INITIAL,
		});
		if (existing > 0) return;
		const blockedAt = reportCase.servicesStoppedAt ?? reportCase.openedAt;
		for (const kind of [
			OfacReportKind.BLOCKED_INITIAL,
			OfacReportKind.INFORMATION_LETTER,
		]) {
			await this.create(manager, {
				kind,
				reportCase,
				legalAuthority: OFAC_LEGAL_AUTHORITY.BLOCKED_INITIAL,
				rejections: [],
				dueAt: reportDueAt(blockedAt),
			});
		}
	}

	async refreshPropertyReports(
		manager: EntityManager,
		organizationId: string
	): Promise<void> {
		const cases = new Map(
			(await manager.find(SanctionsCase, { organizationId })).map((found) => [
				found.id,
				found,
			])
		);
		const reports = await manager.find(
			OfacReport,
			{
				...OPEN_REPORT,
				caseId: { $in: [...cases.keys()] },
				kind: { $in: [...REFRESHED_REPORT_AUTHORITY.keys()] },
			},
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		for (const report of reports) {
			const legalAuthority = REFRESHED_REPORT_AUTHORITY.get(report.kind);
			const reportCase = report.caseId ? cases.get(report.caseId) : undefined;
			if (legalAuthority === undefined || !reportCase) continue;
			report.payload = await this.payload(manager, {
				kind: report.kind,
				reportCase,
				legalAuthority,
				rejections: [],
			});
		}
		await manager.flush();
	}

	async runDue(): Promise<void> {
		await this.reportRejections();
		const now = await databaseNow(this.entityManager.fork());
		const year = now.getUTCFullYear();
		if (now >= annualReportDates(year).asOf) {
			await this.createAnnualReports(year);
		}
		await this.alertDeadlines();
	}

	reportRejections(): Promise<number> {
		return this.entityManager.fork().transactional(async (manager) => {
			const rejections = await manager.find(
				SanctionsRejection,
				{ reportId: null },
				{
					orderBy: { rejectedAt: 'asc', id: 'asc' },
					lockMode: LockMode.PESSIMISTIC_WRITE,
				}
			);
			const cases = new Map(
				(
					await manager.find(SanctionsCase, {
						id: {
							$in: [
								...new Set(rejections.flatMap(({ caseId }) => caseId ?? [])),
							],
						},
					})
				).map((found) => [found.id, found])
			);
			let reported = 0;
			for (const group of Map.groupBy(
				rejections,
				({ caseId, id }) => caseId ?? id
			).values()) {
				const [first] = group;
				if (!first) continue;
				const reportCase = first.caseId
					? (cases.get(first.caseId) ?? null)
					: null;
				if (reportCase?.status === SanctionsCaseStatus.PENDING_REVIEW) continue;
				const report = await this.create(manager, {
					kind: OfacReportKind.REJECTED,
					reportCase,
					legalAuthority: OFAC_LEGAL_AUTHORITY.REJECTED,
					rejections: group,
					dueAt: reportDueAt(first.rejectedAt),
				});
				for (const rejection of group) rejection.reportId = report.id;
				reported += group.length;
			}
			return reported;
		});
	}

	createAnnualReports(year: number): Promise<number> {
		return this.entityManager.fork().transactional(async (manager) => {
			const { asOf, dueAt } = annualReportDates(year);
			const held = await manager.find(SanctionsCase, {
				$or: [
					{ status: { $in: [...ANNUAL_REPORT_STATUSES] } },
					{ blockedPropertyMicroUsd: { $gt: ZERO_MICRO_USD } },
				],
				decidedAt: { $lte: asOf },
			});
			let created = 0;
			for (const reportCase of held) {
				const existing = await manager.count(OfacReport, {
					caseId: reportCase.id,
					kind: OfacReportKind.BLOCKED_ANNUAL,
					dueAt,
				});
				if (existing > 0) continue;
				await this.create(manager, {
					kind: OfacReportKind.BLOCKED_ANNUAL,
					reportCase,
					legalAuthority: OFAC_LEGAL_AUTHORITY.BLOCKED_ANNUAL,
					rejections: [],
					dueAt,
					asOf,
				});
				created += 1;
			}
			return created;
		});
	}

	async createUnblockingReport(
		manager: EntityManager,
		reportCase: SanctionsCase
	): Promise<void> {
		const existing = await manager.count(OfacReport, {
			caseId: reportCase.id,
			kind: OfacReportKind.UNBLOCKING,
		});
		if (existing > 0) return;
		await this.create(manager, {
			kind: OfacReportKind.UNBLOCKING,
			reportCase,
			legalAuthority: OFAC_LEGAL_AUTHORITY.UNBLOCKING,
			rejections: [],
			dueAt: reportDueAt(await databaseNow(manager)),
		});
	}

	async alertDeadlines(): Promise<void> {
		const manager = this.entityManager.fork();
		const now = await databaseNow(manager);
		const unfiled = await manager.find(OfacReport, OPEN_REPORT);
		const dueReports: string[] = [];
		for (const report of unfiled) {
			const alert = reportAlertDue(report.dueAt, now);
			if (!alert) continue;
			const subject = `${report.id}:${alert.stage}`;
			dueReports.push(subject);
			await this.alerts.raise(
				SettlementAlertKind.OFAC_REPORT_DUE,
				`OFAC report ${report.id} (${report.kind}) is not filed yet and ${alert.overdue ? 'was' : 'is'} due ${report.dueAt.toISOString()}. File it in the OFAC Reporting System and record the reference under Admin, OFAC reports.`,
				subject
			);
		}
		await this.alerts.settle(SettlementAlertKind.OFAC_REPORT_DUE, dueReports);
		const overdue = await manager.find(SanctionsCase, {
			status: SanctionsCaseStatus.PENDING_REVIEW,
			reviewDueAt: { $lt: now },
		});
		for (const reportCase of overdue) {
			await this.alerts.raise(
				SettlementAlertKind.SANCTIONS_REVIEW_OVERDUE,
				`Sanctions case ${reportCase.id} (${reportCase.strength}) was due for review at ${reportCase.reviewDueAt.toISOString()}. Confirm or clear it under Admin, Sanctions cases.`,
				reportCase.id
			);
		}
		await this.alerts.settle(
			SettlementAlertKind.SANCTIONS_REVIEW_OVERDUE,
			overdue.map(({ id }) => id)
		);
	}

	markFiled(
		reportId: string,
		filing: ReportFiling,
		userId: string
	): Promise<OfacReport> {
		return this.entityManager.fork().transactional(async (manager) => {
			const report = await this.openReport(manager, reportId);
			const filedAt = await databaseNow(manager);
			manager.assign(report, {
				filedAt,
				filedByUserId: userId,
				orsReference: filing.orsReference,
				recordsUntil: this.recordsUntil(filedAt),
			});
			return report;
		});
	}

	closeUnrequired(
		reportId: string,
		closing: ReportClosing,
		userId: string
	): Promise<OfacReport> {
		return this.entityManager.fork().transactional(async (manager) => {
			const report = await this.openReport(manager, reportId);
			const closedAt = await databaseNow(manager);
			manager.assign(report, {
				closedAt,
				closedByUserId: userId,
				closedNote: closing.note,
				recordsUntil: this.recordsUntil(closedAt),
			});
			return report;
		});
	}

	private async openReport(
		manager: EntityManager,
		reportId: string
	): Promise<OfacReport> {
		const report = await manager.findOne(
			OfacReport,
			{ id: reportId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (!report) {
			throw new NotFoundException({
				code: SanctionsCaseErrorCode.REPORT_NOT_FOUND,
				message: 'No OFAC report has this id',
			});
		}
		if (report.filedAt || report.closedAt) {
			throw new ConflictException({
				code: SanctionsCaseErrorCode.REPORT_ALREADY_FILED,
				message: report.filedAt
					? 'The report is already filed'
					: 'The report is already closed as not required',
			});
		}
		return report;
	}

	private recordsUntil(from: Date): Date {
		return new Date(
			from.getTime() +
				this.config.get('sanctions.recordRetentionDays') *
					SECONDS_PER_DAY *
					MILLISECONDS_PER_SECOND
		);
	}

	private async create(
		manager: EntityManager,
		input: {
			kind: OfacReportKind;
			reportCase: SanctionsCase | null;
			legalAuthority: string;
			rejections: SanctionsRejection[];
			dueAt: Date;
			asOf?: Date;
		}
	): Promise<OfacReport> {
		return manager.create(OfacReport, {
			id: randomUUID(),
			caseId: input.reportCase?.id ?? null,
			kind: input.kind,
			dueAt: input.dueAt,
			filedAt: null,
			filedByUserId: null,
			orsReference: null,
			closedAt: null,
			closedByUserId: null,
			closedNote: null,
			recordsUntil: null,
			payload: await this.payload(manager, input),
		});
	}

	private async propertyCase(
		manager: EntityManager,
		kind: OfacReportKind,
		reportCase: SanctionsCase
	): Promise<SanctionsCase | null> {
		if (BigInt(reportCase.blockedPropertyMicroUsd) > 0n) return reportCase;
		if (!HOLDER_PROPERTY_REPORT_KINDS.has(kind) || !reportCase.organizationId) {
			return null;
		}
		return manager.findOne(
			SanctionsCase,
			{
				organizationId: reportCase.organizationId,
				blockedPropertyMicroUsd: { $gt: ZERO_MICRO_USD },
			},
			{ orderBy: { openedAt: 'asc', id: 'asc' } }
		);
	}

	private async payload(
		manager: EntityManager,
		input: {
			kind: OfacReportKind;
			reportCase: SanctionsCase | null;
			legalAuthority: string;
			rejections: readonly SanctionsRejection[];
			asOf?: Date;
		}
	): Promise<Record<string, unknown>> {
		const { reportCase } = input;
		const propertyCase = reportCase
			? await this.propertyCase(manager, input.kind, reportCase)
			: null;
		const [subject, earningsBlockedTransactionHashes] = reportCase
			? await Promise.all([
					manager.findOne(SanctionsSubject, { id: reportCase.subjectId }),
					blockReductionTransactionHashes(
						manager,
						(propertyCase ?? reportCase).id
					),
				])
			: [null, []];
		return ofacReportPayload({
			holder: this.config.get('legalEntity'),
			legalAuthority: input.legalAuthority,
			reportCase,
			propertyCase,
			subject,
			rejections: input.rejections,
			earningsBlockedTransactionHashes,
			asOf: input.asOf ?? (await databaseNow(manager)),
		});
	}
}
