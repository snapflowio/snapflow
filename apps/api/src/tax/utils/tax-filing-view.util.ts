/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { toIsoStringOrNull } from '../../common/utils/time.util';
import type {
	TaxFilingDto,
	TaxReturnFactsDto,
	TaxReturnFilingDto,
} from '../dto/tax-year-export.dto';
import type { HostTaxFiling } from '../entities/host-tax-filing.entity';
import type { HostTaxYear } from '../entities/host-tax-year.entity';
import {
	addressLines,
	filedInformationReturn,
	maskedTin,
	reportableMicroUsd,
	usTinType,
} from './tax-document.util';
import type { FiledFacts } from './tax-return.util';

export function toTaxFilingDto(row: HostTaxYear): TaxFilingDto {
	return {
		organizationId: row.organizationId,
		year: row.year,
		informationReturn: row.informationReturn,
		filingStatus: row.filingStatus,
		filingReference: row.filingReference,
		filedAt: toIsoStringOrNull(row.filedAt),
	};
}

export function toReturnFactsDto(row: FiledFacts): TaxReturnFactsDto {
	const { recipient } = row;
	return {
		informationReturn: filedInformationReturn(row),
		reportableMicroUsd: reportableMicroUsd(row).toString(),
		legalName: recipient?.legalName ?? null,
		businessName: recipient?.businessName ?? null,
		address: recipient ? addressLines(recipient) || null : null,
		taxpayerId:
			usTinType(recipient) && recipient?.tinLast4
				? maskedTin(usTinType(recipient), recipient.tinLast4)
				: null,
	};
}

export function toReturnFilingDto(
	filing: HostTaxFiling,
	recorders: ReadonlyMap<string, string>
): TaxReturnFilingDto {
	return {
		id: filing.id,
		correctsFilingId: filing.correctsFilingId,
		kind: filing.kind,
		...toReturnFactsDto(filing),
		filingReference: filing.filingReference,
		filedAt: filing.filedAt.toISOString(),
		recordedAt: filing.recordedAt.toISOString(),
		recordedByUserId: filing.recordedByUserId,
		recordedByEmail: recorders.get(filing.recordedByUserId) ?? null,
		note: filing.note,
	};
}
