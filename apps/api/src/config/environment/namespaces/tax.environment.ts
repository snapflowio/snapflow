/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { employerIdText, text } from '../utils/environment-schemas.util';
import {
	defineEnvironment,
	environmentVariable,
} from '../utils/environment-variable.util';

const DEFAULT_TAX_TIN_TRANSIT_KEY = 'tax-tin';
const DEFAULT_TAX_TIN_FINGERPRINT_TRANSIT_KEY = 'tax-tin-fingerprint';

export const taxEnvironment = defineEnvironment(
	{
		title: 'Host tax forms',
		description:
			'The W-9 and W-8 forms hosts sign, the encrypted taxpayer identification numbers and the year-end information returns',
	},
	{
		TAX_TIN_TRANSIT_KEY: environmentVariable(
			text().prefault(DEFAULT_TAX_TIN_TRANSIT_KEY),
			{
				description: `OpenBao transit key that encrypts host taxpayer identification numbers. Every process may encrypt with it; only the process that serves the admin year-end export may decrypt. Default ${DEFAULT_TAX_TIN_TRANSIT_KEY}.`,
			}
		),
		TAX_TIN_FINGERPRINT_TRANSIT_KEY: environmentVariable(
			text().prefault(DEFAULT_TAX_TIN_FINGERPRINT_TRANSIT_KEY),
			{
				description: `OpenBao transit key whose first version gives the keyed fingerprint (HMAC) of a host taxpayer identification number. The fingerprint is stored beside the encrypted number and is what tells whether two numbers are the same, so nothing has to be decrypted to compare them. Every process may use it. A key other than the one that encrypts, so rotating the encryption key leaves the fingerprints as they are. Default ${DEFAULT_TAX_TIN_FINGERPRINT_TRANSIT_KEY}.`,
			}
		),
		TAX_PAYER_TIN: environmentVariable(employerIdText().optional(), {
			description:
				"The company's employer identification number, nine digits with or without the dash, printed as the payer TIN on Forms 1099 and in the year-end export. Without it the export and the recipient copies are refused.",
		}),
	}
);
