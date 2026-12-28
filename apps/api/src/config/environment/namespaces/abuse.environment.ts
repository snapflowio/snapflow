/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { optionalText } from '../utils/environment-schemas.util';
import {
	defineEnvironment,
	environmentVariable,
} from '../utils/environment-variable.util';

export const abuseEnvironment = defineEnvironment(
	{
		title: 'Abuse reports',
		description: 'How reported phishing and malware is confirmed automatically',
	},
	{
		GOOGLE_WEB_RISK_API_KEY: environmentVariable(optionalText(), {
			description:
				'Google Cloud API key limited to the Web Risk API. With it, a reported phishing or malware URL that Google lists as unsafe is taken down at once; without it, every such report waits for a person.',
			secret: true,
		}),
	}
);
