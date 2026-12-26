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
import {
	BadRequestException,
	ConflictException,
	Injectable,
} from '@nestjs/common';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { INFORMATION_RETURN_DEFINITIONS } from '../constants/information-return.constants';
import { TaxErrorCode } from '../constants/tax.constants';
import type {
	AmendTaxFilingReferenceDto,
	FileTaxCorrectionDto,
	TaxCorrectionPreviewDto,
	TaxCorrectionQueryDto,
	TaxFilingDto,
} from '../dto/tax-year-export.dto';
import type { HostTaxFiling } from '../entities/host-tax-filing.entity';
import type { HostTaxYear } from '../entities/host-tax-year.entity';
import { TaxFilingKind } from '../enums/tax-filing-kind.enum';
import { TaxFilingStatus } from '../enums/tax-filing-status.enum';
import {
	latestTaxFiling,
	recordTaxFilings,
	recordVoidedTaxFiling,
	taxFilingRecorders,
} from '../queries/tax-filing.query';
import {
	CaptureScope,
	captureTaxYearForms,
	taxRecipientStates,
	taxReturn,
} from '../queries/tax-return.query';
import { refreshTaxYears } from '../queries/tax-year.query';
import type { TaxExportFile } from '../types/tax-document.types';
import { filedInformationReturn } from '../utils/tax-document.util';
import {
	toReturnFactsDto,
	toReturnFilingDto,
	toTaxFilingDto,
} from '../utils/tax-filing-view.util';
import { utcYear } from '../utils/tax-gate.util';
import { enqueueRecipientCopyNotice } from '../utils/tax-notice.util';
import {
	correctionDigest,
	electronicCopy,
	returnFiled,
	returnFingerprint,
	returnNotFiled,
	taxYearNotFound,
} from '../utils/tax-return.util';
import { TaxExportService } from './tax-export.service';

interface DerivedCorrection {
	row: HostTaxYear;
	corrects: HostTaxFiling;
	changed: boolean;
	formChanged: boolean;
	digest: string;
}

@Injectable()
export class TaxCorrectionService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly exports: TaxExportService
	) {}

	async preview(
		organizationId: string,
		year: number,
		query: TaxCorrectionQueryDto
	): Promise<TaxCorrectionPreviewDto> {
		const { row, corrects, changed, formChanged, digest } = await this.derived(
			organizationId,
			year,
			query
		);
		const manager = this.entityManager.fork();
		const recorders = await taxFilingRecorders(manager, [corrects]);
		const states = await taxRecipientStates(manager, year);
		return {
			corrects: toReturnFilingDto(corrects, recorders),
			corrected: toReturnFactsDto(row),
			taxpayerIdChanged:
				row.recipientTinFingerprint !== corrects.recipientTinFingerprint,
			formChanged,
			changed,
			electronicDelivery: electronicCopy(row, states),
			digest,
		};
	}

	async exportCsv(
		organizationId: string,
		year: number,
		query: TaxCorrectionQueryDto
	): Promise<TaxExportFile> {
		const { row, changed, digest } = await this.derived(
			organizationId,
			year,
			query
		);
		if (!changed) throw this.unchanged(year);
		const informationReturn = filedInformationReturn(row);
		const { formType } = INFORMATION_RETURN_DEFINITIONS[informationReturn];
		return {
			body: await this.exports.csv(year, informationReturn, [row]),
			filename: `iris-${formType}-${year}-correction-${organizationId}.csv`,
			digest,
		};
	}

	file(
		organizationId: string,
		year: number,
		input: FileTaxCorrectionDto,
		userId: string
	): Promise<TaxFilingDto> {
		return this.entityManager.fork().transactional(async (transaction) => {
			const { row, corrects, changed, formChanged, digest } = await this.derive(
				transaction,
				organizationId,
				year,
				input
			);
			if (!changed) throw this.unchanged(year);
			const voidFilingReference = this.voidFilingReference(
				formChanged,
				input,
				year
			);
			if (digest !== input.digest) {
				throw new ConflictException({
					code: TaxErrorCode.YEAR_CHANGED,
					message: `The corrected ${year} return changed after it was shown; open the correction again and enter the values it shows now in IRIS`,
				});
			}
			const now = await databaseNow(transaction);
			if (voidFilingReference !== null) {
				await recordVoidedTaxFiling(transaction, corrects, {
					filingReference: voidFilingReference,
					filedAt: now,
					recordedByUserId: userId,
				});
			}
			transaction.assign(row, {
				filingStatus: formChanged
					? TaxFilingStatus.FILED
					: TaxFilingStatus.CORRECTED,
				filingReference: input.filingReference,
				filedAt: now,
			});
			await transaction.flush();
			await recordTaxFilings(transaction, year, [organizationId], {
				kind: formChanged
					? TaxFilingKind.REPLACEMENT
					: TaxFilingKind.CORRECTION,
				recordedByUserId: userId,
				note: null,
			});
			if (row.recipient?.electronicDelivery) {
				await enqueueRecipientCopyNotice(
					transaction,
					organizationId,
					year,
					now,
					corrects.id
				);
			}
			return toTaxFilingDto(row);
		});
	}

	amendReference(
		organizationId: string,
		year: number,
		input: AmendTaxFilingReferenceDto,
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
			if (!returnFiled(row)) throw returnNotFiled(year);
			if (row.filingReference === input.filingReference) {
				throw new ConflictException({
					code: TaxErrorCode.FILING_REFERENCE_UNCHANGED,
					message: `The ${year} return of this organization already holds this receipt ID`,
				});
			}
			transaction.assign(row, { filingReference: input.filingReference });
			await transaction.flush();
			await recordTaxFilings(transaction, year, [organizationId], {
				kind: TaxFilingKind.REFERENCE_AMENDMENT,
				recordedByUserId: userId,
				note: input.note,
			});
			return toTaxFilingDto(row);
		});
	}

	private async derived(
		organizationId: string,
		year: number,
		query: TaxCorrectionQueryDto
	): Promise<DerivedCorrection> {
		const transaction = this.entityManager.fork();
		await transaction.begin();
		try {
			return await this.derive(transaction, organizationId, year, query);
		} finally {
			await transaction.rollback();
		}
	}

	private async derive(
		transaction: EntityManager,
		organizationId: string,
		year: number,
		{ informationReturn }: TaxCorrectionQueryDto
	): Promise<DerivedCorrection> {
		const row = await taxReturn(
			transaction,
			organizationId,
			year,
			LockMode.PESSIMISTIC_WRITE
		);
		if (!row) throw taxYearNotFound(year);
		const corrects = returnFiled(row)
			? await latestTaxFiling(transaction, organizationId, year)
			: null;
		if (!corrects) throw returnNotFiled(year);
		const rows = { year, organizationId };
		await refreshTaxYears(
			transaction,
			rows,
			utcYear(await databaseNow(transaction))
		);
		await captureTaxYearForms(transaction, rows, CaptureScope.CORRECTION);
		await transaction.refresh(row);
		row.informationReturn = informationReturn ?? row.informationReturn;
		return {
			row,
			corrects,
			changed: returnFingerprint(row) !== returnFingerprint(corrects),
			formChanged: row.informationReturn !== corrects.informationReturn,
			digest: correctionDigest(year, corrects.id, row),
		};
	}

	private voidFilingReference(
		formChanged: boolean,
		input: FileTaxCorrectionDto,
		year: number
	): string | null {
		const reference = input.voidFilingReference ?? null;
		if (formChanged === (reference !== null)) return reference;
		throw new BadRequestException({
			code: TaxErrorCode.VOID_FILING_REFERENCE_MISMATCH,
			message: formChanged
				? `The corrected ${year} return is on another form than the filed one; correct the filed return to zero in IRIS first, file the return on the new form as an original, and send the receipt ID of the zero correction as voidFilingReference`
				: `The corrected ${year} return stays on the form of the filed one, so no zero correction is filed; leave voidFilingReference out`,
		});
	}

	private unchanged(year: number): ConflictException {
		return new ConflictException({
			code: TaxErrorCode.CORRECTION_UNCHANGED,
			message: `The ${year} return derived from the earnings and the tax form on file now holds the same form, amount, name, address and identification number as the filed one; there is nothing to correct`,
		});
	}
}
