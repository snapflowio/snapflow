/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	httpsUrlText,
	nonNegativeIntegerText,
	optionalText,
	positiveIntegerText,
} from '../utils/environment-schemas.util';
import {
	defineEnvironment,
	environmentVariable,
} from '../utils/environment-variable.util';

export const consumerEnvironment = defineEnvironment(
	{
		title: 'Consumers and VAT',
		description:
			'VAT number checks for EU and UK business customers, auto top-up acknowledgements, the periods that apply when a customer ends the contract and what deleting an account may give up',
	},
	{
		VIES_API_URL: environmentVariable(
			httpsUrlText().prefault(
				'https://ec.europa.eu/taxation_customs/vies/rest-api'
			),
			{
				description:
					'Base URL of the European Commission VIES REST API that checks EU VAT numbers; an unreachable VIES leaves the number unchecked and retried, never valid. A confirmed number is checked again every 90 days.',
			}
		),
		HMRC_API_URL: environmentVariable(
			httpsUrlText().prefault('https://api.service.hmrc.gov.uk'),
			{
				description:
					'Base URL of the HMRC API platform whose "Check a UK VAT number" API (version 2.0) confirms UK VAT numbers; the sandbox is https://test-api.service.hmrc.gov.uk.',
			}
		),
		HMRC_CLIENT_ID: environmentVariable(optionalText(), {
			description:
				'Client ID of the HMRC Developer Hub application subscribed to "Check a UK VAT number". Set together with HMRC_CLIENT_SECRET. Without them a UK VAT number is checked for format and check digits only, stays pending and UK VAT is charged: a UK business is reverse charged only after HMRC confirms its number.',
		}),
		HMRC_CLIENT_SECRET: environmentVariable(optionalText(), {
			description: 'Client secret of the HMRC Developer Hub application.',
			secret: true,
		}),
		VAT_ID_CHECK_TIMEOUT_MS: environmentVariable(
			positiveIntegerText().prefault('10000'),
			{
				description:
					'How long one request to VIES or HMRC may take, in milliseconds.',
			}
		),
		AUTO_TOP_UP_TURN_OFF_LINK_DAYS: environmentVariable(
			positiveIntegerText().prefault('365'),
			{
				description:
					'Days the one-click turn-off link in the auto top-up acknowledgement email keeps working; the dashboard turns it off in one click at any time.',
			}
		),
		CONTRACT_TERMINATION_LINK_HOURS: environmentVariable(
			positiveIntegerText().prefault('24'),
			{
				description:
					'Hours the confirmation link in a withdrawal or cancellation email keeps working.',
			}
		),
		CONTRACT_TERMINATION_EXPORT_DAYS: environmentVariable(
			positiveIntegerText().prefault('30'),
			{
				description:
					'Days a customer keeps to export data and withdraw the balance after withdrawing from or cancelling the contract; the organizations the customer owns are deleted after it.',
			}
		),
		ACCOUNT_DELETION_REQUEST_DAYS: environmentVariable(
			positiveIntegerText().prefault('30'),
			{
				description:
					'Days a scheduled withdraw-and-delete request stays valid; after it the request expires, the customer is told by email and has to schedule the deletion again.',
			}
		),
		ACCOUNT_DELETION_FORFEIT_MAX_USD: environmentVariable(
			nonNegativeIntegerText().prefault('1'),
			{
				description:
					'Most USD a customer may give up when deleting the account: below it, the delete dialog offers to leave the remaining balance behind; 0 always requires withdrawing everything first.',
			}
		),
	}
);
