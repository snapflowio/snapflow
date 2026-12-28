/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ServiceUnavailableException } from '@nestjs/common';
import type { TypedConfigService } from '../../config/services/typed-config.service';
import { TaxErrorCode } from '../constants/tax.constants';
import type { TaxPayer } from '../types/tax-document.types';

export function taxPayer(config: TypedConfigService): TaxPayer {
	const { name, address, phone } = config.get('legalEntity');
	const { payerTin } = config.get('tax');
	if (!name || !address || !payerTin) {
		throw new ServiceUnavailableException({
			code: TaxErrorCode.PAYER_NOT_CONFIGURED,
			message:
				'Set LEGAL_ENTITY_NAME, LEGAL_ENTITY_ADDRESS and TAX_PAYER_TIN to export tax years',
		});
	}
	return { name, address, phone, tin: payerTin };
}
