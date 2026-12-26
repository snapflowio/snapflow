/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable } from '@nestjs/common';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { FILED_INFORMATION_RETURNS } from '../constants/information-return.constants';
import {
	PAPER_COPY_MAX_RECIPIENTS,
	TAX_REPORTING_THRESHOLD_MICRO_USD,
	TaxErrorCode,
} from '../constants/tax.constants';
import type {
	FileTaxYearDto,
	TaxFilingDto,
	TaxYearFiledDto,
	TaxYearSummaryDto,
	UpdateTaxFilingDto,
} from '../dto/tax-year-export.dto';
import { HostTaxYear } from '../entities/host-tax-year.entity';
import { TaxFilingKind } from '../enums/tax-filing-kind.enum';
import { TaxFilingStatus } from '../enums/tax-filing-status.enum';
import {
	recordTaxFilings,
	type TaxFilingRecord,
	taxFilingRecorders,
	taxFilings,
} from '../queries/tax-filing.query';
import { currentTaxForm } from '../queries/tax-form.query';
import {
	CaptureScope,
	captureTaxYearForms,
	taxRecipientStates,
	taxReturn,
	taxReturns,
	taxYearRecipients,
} from '../queries/tax-return.query';
import { reportableMicroUsd } from '../utils/tax-document.util';
import {
	toReturnFilingDto,
	toTaxFilingDto,
} from '../utils/tax-filing-view.util';
import { lockTaxYear, settleReportable } from '../utils/tax-reportable.util';
import {
	assertExportFileUnchanged,
	assertYearClosed,
	electronicCopy,
	paperReturns,
	partCount,
	returnFiled,
	taxYearNotFound,
	unfiledExportFileParts,
	unfiledExportFileReturns,
	usTinCiphertext,
} from '../utils/tax-return.util';

function originalFiling(recordedByUserId: string): TaxFilingRecord {
	return { kind: TaxFilingKind.ORIGINAL, recordedByUserId, note: null };
}

@Injectable()
export class TaxFilingService {
	constructor(private readonly entityManager: EntityManager) {}

	async summary(year: number): Promise<TaxYearSummaryDto> {
		const manager = this.entityManager.fork();
		const rows = await taxYearRecipients(
			manager,
			year,
			TAX_REPORTING_THRESHOLD_MICRO_USD
		);
		const returns = rows.filter(({ reportable }) => reportable);
		const states = await taxRecipientStates(manager, year);
		const recorded = await taxFilings(manager, year);
		const recorders = await taxFilingRecorders(manager, recorded);
		const filings = Map.groupBy(
			recorded,
			({ organizationId }) => organizationId
		);
		return {
			year,
			exportFiles: FILED_INFORMATION_RETURNS.map((informationReturn) => ({
				informationReturn,
				parts: unfiledExportFileParts(returns, informationReturn),
			})).filter(({ parts }) => parts.length > 0),
			paperCopyParts: partCount(
				paperReturns(returns, states).length,
				PAPER_COPY_MAX_RECIPIENTS
			),
			recipients: rows.map((row) => ({
				organizationId: row.organizationId,
				legalName: row.recipient?.legalName ?? null,
				reportableMicroUsd: reportableMicroUsd(row).toString(),
				informationReturn: row.informationReturn,
				filingStatus: row.filingStatus,
				filingReference: row.filingReference,
				filedAt: toIsoStringOrNull(row.filedAt),
				filings: (filings.get(row.organizationId) ?? []).map((filing) =>
					toReturnFilingDto(filing, recorders)
				),
				closed: row.closedAt !== null,
				tinOnFile: usTinCiphertext(row) !== null,
				electronicDelivery: electronicCopy(row, states),
				newerForm: states.get(row.organizationId)?.newerForm ?? false,
			})),
		};
	}

	updateFiling(
		organizationId: string,
		year: number,
		input: UpdateTaxFilingDto,
		userId: string
	): Promise<TaxFilingDto> {
		return this.entityManager.fork().transactional(async (transaction) => {
			const row = await taxReturn(
				transaction,
				organizationId,
				year,
				LockMode.PESSIMISTIC_WRITE
			);
			if (!row) throw taxYearNotFound(year);
			this.assertNotFiled(row);
			if (input.filingStatus) assertYearClosed([row], year);
			transaction.assign(row, {
				informationReturn: input.informationReturn ?? row.informationReturn,
				filingStatus: input.filingStatus ?? row.filingStatus,
				filingReference: input.filingReference ?? row.filingReference,
				filedAt: input.filingStatus
					? await databaseNow(transaction)
					: row.filedAt,
			});
			if (input.filingStatus) {
				await transaction.flush();
				await recordTaxFilings(
					transaction,
					year,
					[organizationId],
					originalFiling(userId)
				);
			}
			return toTaxFilingDto(row);
		});
	}

	fileYear(
		year: number,
		input: FileTaxYearDto,
		userId: string
	): Promise<TaxYearFiledDto> {
		return this.entityManager.fork().transactional(async (transaction) => {
			await lockTaxYear(transaction, year);
			const returns = await taxReturns(
				transaction,
				year,
				LockMode.PESSIMISTIC_WRITE
			);
			assertYearClosed(returns, year);
			const file = {
				year,
				informationReturn: input.informationReturn,
				part: input.part,
			};
			const rows = unfiledExportFileReturns(returns, file);
			assertExportFileUnchanged(file, rows, input.digest);
			const filedAt = await databaseNow(transaction);
			for (const row of rows) {
				transaction.assign(row, {
					filingStatus: TaxFilingStatus.FILED,
					filingReference: input.filingReference,
					filedAt,
				});
			}
			await transaction.flush();
			await recordTaxFilings(
				transaction,
				year,
				rows.map(({ organizationId }) => organizationId),
				originalFiling(userId)
			);
			return { year, filed: rows.length };
		});
	}

	async retakeForm(organizationId: string, year: number): Promise<void> {
		await this.entityManager.fork().transactional(async (transaction) => {
			await lockTaxYear(transaction, year);
			const row = await transaction.findOne(
				HostTaxYear,
				{ organizationId, year },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!row) throw taxYearNotFound(year);
			this.assertNotFiled(row);
			await this.assertSignedForm(transaction, organizationId);
			const rows = { year, organizationId };
			await captureTaxYearForms(transaction, rows, CaptureScope.UNFILED);
			await settleReportable(transaction, rows, await databaseNow(transaction));
		});
	}

	private assertNotFiled(row: HostTaxYear): void {
		if (!returnFiled(row)) return;
		throw new ConflictException({
			code: TaxErrorCode.RETURN_FILED,
			message: `The ${row.year} return of this organization was filed and can no longer be changed; file a correction instead`,
		});
	}

	private async assertSignedForm(
		manager: EntityManager,
		organizationId: string
	): Promise<void> {
		if (await currentTaxForm(manager, organizationId)) return;
		throw new ConflictException({
			code: TaxErrorCode.NOT_SIGNED,
			message: 'The organization has no signed tax form to take over',
		});
	}
}
