/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { contractTerminationKindSchema } from '../enums/contract-termination-kind.enum';

export const requestContractTerminationSchema = contract(
	'RequestContractTermination',
	z.strictObject({
		kind: contractTerminationKindSchema,
		email: z.email().meta({
			description:
				'Email address of the account; the confirmation link goes there',
		}),
		humanVerificationToken: z
			.string()
			.nonempty()
			.meta({ description: 'Cloudflare Turnstile response token' }),
	})
);

export type RequestContractTerminationDto = z.output<
	typeof requestContractTerminationSchema
>;

export const contractTerminationRequestReceiptSchema = contract(
	'ContractTerminationRequestReceipt',
	z.object({
		requestedAt: z.iso.datetime().meta({
			description:
				'When the request was received. A confirmation link goes to the email address when it belongs to an account',
		}),
	})
);

export type ContractTerminationRequestReceiptDto = z.input<
	typeof contractTerminationRequestReceiptSchema
>;

export const confirmContractTerminationSchema = contract(
	'ConfirmContractTermination',
	z.strictObject({
		token: z.string().nonempty().meta({
			description: 'The token from the confirmation link in the email',
		}),
	})
);

export type ConfirmContractTerminationDto = z.output<
	typeof confirmContractTerminationSchema
>;

export const contractTerminationSchema = contract(
	'ContractTermination',
	z.object({
		kind: contractTerminationKindSchema.meta({
			description:
				'What was recorded: a withdrawal asked for after the withdrawal period is handled as a cancellation',
		}),
		confirmedAt: z.iso.datetime(),
		exportUntil: z.iso.datetime().meta({
			description:
				'Until when the data can be exported and the balance withdrawn; the account is deleted after it once nothing blocks the deletion',
		}),
	})
);

export type ContractTerminationDto = z.input<typeof contractTerminationSchema>;
