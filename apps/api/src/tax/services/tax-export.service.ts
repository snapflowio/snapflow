/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { csvDocument } from '@snapflow/schemas/common/utils/csv.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import {
	type FiledInformationReturn,
	INFORMATION_RETURN_DEFINITIONS,
	IRIS_CSV_COLUMN,
} from '../constants/information-return.constants';
import type { TaxYearExportQueryDto } from '../dto/tax-year-export.dto';
import type { HostTaxYear } from '../entities/host-tax-year.entity';
import { taxReturns } from '../queries/tax-return.query';
import type { TaxExportFile } from '../types/tax-document.types';
import {
	reportableMicroUsd,
	usdCents,
	usTinType,
} from '../utils/tax-document.util';
import { taxPayer } from '../utils/tax-payer.util';
import {
	assertYearClosed,
	exportFileDigest,
	unfiledExportFileReturns,
	usTinCiphertext,
} from '../utils/tax-return.util';
import { TinEncryptionService } from './tin-encryption.service';

@Injectable()
export class TaxExportService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly tins: TinEncryptionService
	) {}

	async exportCsv(
		year: number,
		query: TaxYearExportQueryDto
	): Promise<TaxExportFile> {
		const file = { year, ...query };
		const definition = INFORMATION_RETURN_DEFINITIONS[query.informationReturn];
		const returns = await taxReturns(this.entityManager.fork(), year);
		assertYearClosed(returns, year);
		const rows = unfiledExportFileReturns(returns, file);
		return {
			body: await this.csv(year, query.informationReturn, rows),
			filename: `iris-${definition.formType}-${year}-part-${query.part}.csv`,
			digest: exportFileDigest(file, rows),
		};
	}

	async csv(
		year: number,
		informationReturn: FiledInformationReturn,
		rows: readonly HostTaxYear[]
	): Promise<Buffer> {
		const payer = taxPayer(this.config);
		const definition = INFORMATION_RETURN_DEFINITIONS[informationReturn];
		const tins = await this.tins.decryptMany(
			rows.flatMap((row) => usTinCiphertext(row) ?? [])
		);
		const records = rows.map((row) => {
			const { recipient } = row;
			const ciphertext = usTinCiphertext(row);
			return {
				[IRIS_CSV_COLUMN.FORM_TYPE]: definition.formType,
				[IRIS_CSV_COLUMN.TAX_YEAR]: String(year),
				[IRIS_CSV_COLUMN.PAYER_TIN]: payer.tin,
				[IRIS_CSV_COLUMN.PAYER_NAME]: payer.name,
				[IRIS_CSV_COLUMN.PAYER_ADDRESS]: payer.address,
				[IRIS_CSV_COLUMN.PAYER_PHONE]: payer.phone ?? '',
				[IRIS_CSV_COLUMN.RECIPIENT_TIN_TYPE]: ciphertext
					? (usTinType(recipient)?.toUpperCase() ?? '')
					: '',
				[IRIS_CSV_COLUMN.RECIPIENT_TIN]: ciphertext
					? (tins.get(ciphertext) ?? '')
					: '',
				[IRIS_CSV_COLUMN.RECIPIENT_NAME]: recipient?.legalName ?? '',
				[IRIS_CSV_COLUMN.RECIPIENT_SECOND_NAME]: recipient?.businessName ?? '',
				[IRIS_CSV_COLUMN.RECIPIENT_ADDRESS_1]: recipient?.addressLine1 ?? '',
				[IRIS_CSV_COLUMN.RECIPIENT_ADDRESS_2]: recipient?.addressLine2 ?? '',
				[IRIS_CSV_COLUMN.RECIPIENT_CITY]: recipient?.city ?? '',
				[IRIS_CSV_COLUMN.RECIPIENT_STATE]: recipient?.region ?? '',
				[IRIS_CSV_COLUMN.RECIPIENT_POSTAL_CODE]: recipient?.postalCode ?? '',
				[IRIS_CSV_COLUMN.RECIPIENT_COUNTRY]: recipient?.country ?? '',
				[IRIS_CSV_COLUMN.ACCOUNT_NUMBER]: row.organizationId,
				[definition.amountColumn]: usdCents(reportableMicroUsd(row)),
				[IRIS_CSV_COLUMN.FEDERAL_TAX_WITHHELD]: usdCents(0n),
			};
		});
		return Buffer.from(
			csvDocument(records, {
				columns: [
					...Object.values(IRIS_CSV_COLUMN).filter(
						(column) => column !== IRIS_CSV_COLUMN.FEDERAL_TAX_WITHHELD
					),
					definition.amountColumn,
					IRIS_CSV_COLUMN.FEDERAL_TAX_WITHHELD,
				],
			})
		);
	}
}
