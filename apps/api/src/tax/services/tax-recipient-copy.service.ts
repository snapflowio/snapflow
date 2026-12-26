/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, NotFoundException } from '@nestjs/common';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import {
	PAPER_COPY_MAX_RECIPIENTS,
	TaxErrorCode,
} from '../constants/tax.constants';
import type { HostTaxYear } from '../entities/host-tax-year.entity';
import { taxFilings } from '../queries/tax-filing.query';
import {
	taxRecipientStates,
	taxReturn,
	taxReturns,
} from '../queries/tax-return.query';
import { renderTaxDocumentsPdf } from '../templates/tax-form-document';
import type {
	TaxDocumentContent,
	TaxDocumentFile,
} from '../types/tax-document.types';
import {
	recipientCopyContent,
	returnCorrected,
} from '../utils/tax-document.util';
import { taxPayer } from '../utils/tax-payer.util';
import {
	paperReturns,
	partOf,
	voidedFormFilings,
} from '../utils/tax-return.util';

@Injectable()
export class TaxRecipientCopyService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService
	) {}

	async recipientCopy(
		organizationId: string,
		year: number
	): Promise<TaxDocumentFile> {
		const manager = this.entityManager.fork();
		const row = await taxReturn(manager, organizationId, year);
		return {
			body: await this.render(manager, year, row?.closedAt ? [row] : []),
			filename: `form-1099-${year}.pdf`,
		};
	}

	async paperCopies(year: number, part: number): Promise<TaxDocumentFile> {
		const manager = this.entityManager.fork();
		const rows = partOf(
			paperReturns(
				await taxReturns(manager, year),
				await taxRecipientStates(manager, year)
			),
			part,
			PAPER_COPY_MAX_RECIPIENTS
		);
		return {
			body: await this.render(manager, year, rows),
			filename: `form-1099-${year}-paper-copies-part-${part}.pdf`,
		};
	}

	private async render(
		manager: EntityManager,
		year: number,
		rows: readonly HostTaxYear[]
	): Promise<Buffer> {
		const [first, ...rest] = rows;
		if (!first) {
			throw new NotFoundException({
				code: TaxErrorCode.RECIPIENT_COPY_UNAVAILABLE,
				message: `No Form 1099 is available for ${year}`,
			});
		}
		const payer = taxPayer(this.config);
		const now = await databaseNow(manager);
		const filings = await taxFilings(
			manager,
			year,
			rows.map(({ organizationId }) => organizationId)
		);
		const copies = (
			row: HostTaxYear
		): [TaxDocumentContent, ...TaxDocumentContent[]] => [
			recipientCopyContent(row, returnCorrected(row), payer, now),
			...voidedFormFilings(filings, row).map((voided) =>
				recipientCopyContent(voided, true, payer, now)
			),
		];
		return renderTaxDocumentsPdf([...copies(first), ...rest.flatMap(copies)]);
	}
}
