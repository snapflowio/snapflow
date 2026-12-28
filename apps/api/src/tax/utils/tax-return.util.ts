/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ConflictException, NotFoundException } from '@nestjs/common';
import { sha256Hex } from '../../common/utils/sha256.util';
import {
	type FiledInformationReturn,
	INFORMATION_RETURN_DEFINITIONS,
} from '../constants/information-return.constants';
import { IRIS_CSV_MAX_RECORDS, TaxErrorCode } from '../constants/tax.constants';
import { TAX_RECIPIENT_FIELDS } from '../constants/tax-recipient.constants';
import type { HostTaxFiling } from '../entities/host-tax-filing.entity';
import type { HostTaxYear } from '../entities/host-tax-year.entity';
import type { InformationReturn } from '../enums/information-return.enum';
import { TaxFilingKind } from '../enums/tax-filing-kind.enum';
import { TaxFilingStatus } from '../enums/tax-filing-status.enum';
import type { TaxRecipientState } from '../queries/tax-return.query';
import { reportableMicroUsd, usdCents, usTinType } from './tax-document.util';

export type FiledFacts = Pick<
	HostTaxYear,
	| 'organizationId'
	| 'informationReturn'
	| 'postedMicroUsd'
	| 'reducedMicroUsd'
	| 'recipient'
	| 'recipientTinFingerprint'
>;

const FIRST_PART = 1;

const FILED_STATUSES: ReadonlySet<TaxFilingStatus> = new Set([
	TaxFilingStatus.FILED,
	TaxFilingStatus.CORRECTED,
]);

function returnFacts(row: FiledFacts): unknown[] {
	return [
		row.organizationId,
		usdCents(reportableMicroUsd(row)),
		row.recipientTinFingerprint,
		TAX_RECIPIENT_FIELDS.map((field) => row.recipient?.[field] ?? null),
	];
}

export interface TaxExportFileRef {
	year: number;
	informationReturn: FiledInformationReturn;
	part: number;
}

export function partCount(records: number, partSize: number): number {
	return Math.ceil(records / partSize);
}

export function partOf<Row>(
	rows: readonly Row[],
	part: number,
	partSize: number
): Row[] {
	const start = (part - FIRST_PART) * partSize;
	return rows.slice(start, start + partSize);
}

function returnsOfKind(
	rows: readonly HostTaxYear[],
	informationReturn: InformationReturn
): HostTaxYear[] {
	return rows.filter((row) => row.informationReturn === informationReturn);
}

function awaitsFiling(row: Pick<HostTaxYear, 'filingStatus'>): boolean {
	return row.filingStatus === TaxFilingStatus.READY;
}

export function unfiledExportFileParts(
	rows: readonly HostTaxYear[],
	informationReturn: InformationReturn
): number[] {
	const parts = returnsOfKind(rows, informationReturn).flatMap((row, index) =>
		awaitsFiling(row)
			? [Math.floor(index / IRIS_CSV_MAX_RECORDS) + FIRST_PART]
			: []
	);
	return [...new Set(parts)];
}

export function unfiledExportFileReturns(
	rows: readonly HostTaxYear[],
	file: TaxExportFileRef
): HostTaxYear[] {
	const returns = partOf(
		returnsOfKind(rows, file.informationReturn),
		file.part,
		IRIS_CSV_MAX_RECORDS
	).filter(awaitsFiling);
	if (returns.length > 0) return returns;
	const { formType } = INFORMATION_RETURN_DEFINITIONS[file.informationReturn];
	throw new NotFoundException({
		code: TaxErrorCode.EXPORT_FILE_NOT_FOUND,
		message: `Form ${formType} file ${file.part} of tax year ${file.year} holds no return that is still to be filed`,
	});
}

export function voidedFormFilings(
	filings: readonly HostTaxFiling[],
	row: Pick<HostTaxYear, 'organizationId' | 'informationReturn'>
): HostTaxFiling[] {
	const replaced = new Set(
		filings
			.filter(({ kind }) => kind === TaxFilingKind.REPLACEMENT)
			.map(({ correctsFilingId }) => correctsFilingId)
	);
	const latestByForm = new Map(
		filings
			.filter(
				(filing) =>
					replaced.has(filing.id) &&
					filing.organizationId === row.organizationId &&
					filing.informationReturn !== row.informationReturn
			)
			.map((filing) => [filing.informationReturn, filing])
	);
	return [...latestByForm.values()];
}

export function exportFileDigest(
	file: TaxExportFileRef,
	returns: readonly HostTaxYear[]
): string {
	return sha256Hex(
		JSON.stringify([
			file.year,
			file.informationReturn,
			file.part,
			returns.map(returnFacts),
		])
	);
}

export function correctionDigest(
	year: number,
	correctsFilingId: string,
	row: FiledFacts
): string {
	return sha256Hex(
		JSON.stringify([
			year,
			correctsFilingId,
			row.informationReturn,
			returnFacts(row),
		])
	);
}

export function returnFingerprint(row: FiledFacts): string {
	return JSON.stringify([row.informationReturn, returnFacts(row)]);
}

export function returnFiled(row: Pick<HostTaxYear, 'filingStatus'>): boolean {
	return FILED_STATUSES.has(row.filingStatus);
}

export function assertExportFileUnchanged(
	file: TaxExportFileRef,
	returns: readonly HostTaxYear[],
	digest: string
): void {
	if (exportFileDigest(file, returns) === digest) return;
	throw new ConflictException({
		code: TaxErrorCode.YEAR_CHANGED,
		message: `The returns of this file changed after it was downloaded; download file ${file.part} for ${file.year} again and upload that one`,
	});
}

export function usTinCiphertext(
	row: Pick<HostTaxYear, 'recipient' | 'recipientTinCiphertext'>
): string | null {
	return usTinType(row.recipient) ? row.recipientTinCiphertext : null;
}

export function electronicCopy(
	row: Pick<HostTaxYear, 'organizationId' | 'recipient'>,
	states: ReadonlyMap<string, TaxRecipientState>
): boolean {
	return (
		row.recipient?.electronicDelivery === true &&
		states.get(row.organizationId)?.deleted !== true
	);
}

export function paperReturns(
	rows: readonly HostTaxYear[],
	states: ReadonlyMap<string, TaxRecipientState>
): HostTaxYear[] {
	return rows.filter(
		(row) => row.closedAt !== null && !electronicCopy(row, states)
	);
}

export function assertYearClosed(
	rows: readonly HostTaxYear[],
	year: number
): void {
	if (rows.every((row) => row.closedAt !== null)) return;
	throw new ConflictException({
		code: TaxErrorCode.YEAR_OPEN,
		message: `Tax year ${year} is still open; its returns are final once the year is closed`,
	});
}

export function taxYearNotFound(year: number): NotFoundException {
	return new NotFoundException({
		code: TaxErrorCode.YEAR_NOT_FOUND,
		message: `The organization has no reportable tax year ${year}`,
	});
}

export function returnNotFiled(year: number): ConflictException {
	return new ConflictException({
		code: TaxErrorCode.RETURN_NOT_FILED,
		message: `The ${year} return of this organization was not filed yet; change it directly and file it`,
	});
}
