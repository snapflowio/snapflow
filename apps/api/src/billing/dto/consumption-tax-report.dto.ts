/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import {
	CONSUMPTION_TAX_QUARTER_EXAMPLE,
	CONSUMPTION_TAX_QUARTER_PATTERN,
} from '../constants/consumption-tax-report.constants';

const quarter = z.string().regex(CONSUMPTION_TAX_QUARTER_PATTERN).meta({
	description: 'Calendar quarter as YYYY-QN',
	example: CONSUMPTION_TAX_QUARTER_EXAMPLE,
});

export const consumptionTaxQuarterParamsSchema = z.strictObject({ quarter });

export type ConsumptionTaxQuarterParamsDto = z.output<
	typeof consumptionTaxQuarterParamsSchema
>;

const taxedRowSchema = z.object({
	country: z.string(),
	rateBasisPoints: z.int(),
	netMicroUsd: z.string(),
	taxMicroUsd: z.string(),
	customers: z.int(),
});

const correctionRowSchema = z.object({
	period: quarter.meta({
		description: 'The earlier, already filed quarter this row corrects',
	}),
	country: z.string(),
	rateBasisPoints: z.int(),
	netMicroUsd: z.string().meta({
		description:
			'Change of the net amount since that quarter was last declared, micro-USD; negative when it went down',
	}),
	taxMicroUsd: z.string().meta({
		description:
			'Change of the VAT since that quarter was last declared, micro-USD; negative when it went down',
	}),
});

const returnFiguresSchema = z.object({
	taxed: z.array(taxedRowSchema).meta({
		description:
			'VAT of the settled charges of the quarter per country and rate: the EU countries make the non-Union OSS return (Ireland), GB makes the UK return. Charges that are still pending are left out and arrive as corrections in a later return',
	}),
	corrections: z.array(correctionRowSchema).meta({
		description:
			'Changes to earlier quarters that were already filed (a charge settled late, a later adjustment), per corrected quarter, country and rate; they are declared with this return',
	}),
});

export type ConsumptionTaxReturnFigures = z.output<typeof returnFiguresSchema>;

const untaxedRowSchema = z.object({
	country: z.string(),
	region: z.string().nullable().meta({
		description:
			'State or region from the billing details or the IP at declaration; used for US sales tax tracking',
	}),
	netMicroUsd: z.string(),
});

export const consumptionTaxReportSchema = contract(
	'ConsumptionTaxReport',
	returnFiguresSchema.extend({
		quarter: z.string(),
		periodStart: z.iso.datetime(),
		periodEnd: z.iso.datetime(),
		filedAt: z.iso.datetime().nullable().meta({
			description:
				'When the return of the quarter was filed; from then on its figures are frozen and later changes move into the corrections of the next return. Null while the figures are provisional',
		}),
		pendingCharges: z.boolean().meta({
			description:
				'Whether taxed charges that ended before the end of the quarter are still pending; they are not in the figures yet',
		}),
		taxMicroUsd: decimalString.meta({
			description:
				'VAT the return declares: the quarter plus the corrections, micro-USD',
		}),
		untaxedConsumers: z.array(untaxedRowSchema).meta({
			description:
				'Settled consumer revenue without VAT per country and region as the customer was when charged, to watch registration thresholds and US state sales tax',
		}),
	})
);

export type ConsumptionTaxReportDto = z.input<
	typeof consumptionTaxReportSchema
>;
