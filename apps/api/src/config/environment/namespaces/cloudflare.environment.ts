/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import { PRODUCTION_ONLY } from '../../constants/deployment-environment.constants';
import { positiveIntegerText, text } from '../utils/environment-schemas.util';
import {
	defineEnvironment,
	environmentVariable,
} from '../utils/environment-variable.util';

export const cloudflareEnvironment = defineEnvironment(
	{
		title: 'Cloudflare',
		description:
			'Custom domains through the Cloudflare zone of the platform domain',
	},
	{
		SNAPFLOW_CLOUDFLARE_API_TOKEN: environmentVariable(text().optional(), {
			description:
				"Cloudflare API token with Zone:Read, DNS:Edit and SSL and Certificates:Edit on the platform domain's zone, and Zone:Read and SSL and Certificates:Edit on the zone of API_URL; the zones, the custom hostname fallback origin (the custom domains' CNAME target) and each zone's authenticated origin pull certificate are managed with it.",
			secret: true,
			requiredIn: PRODUCTION_ONLY,
		}),
		SNAPFLOW_CLOUDFLARE_WEBHOOK_SECRET: environmentVariable(text().optional(), {
			description: 'Shared secret of Cloudflare custom hostname webhooks.',
			secret: true,
			requiredIn: PRODUCTION_ONLY,
		}),
		CUSTOM_DOMAIN_DNS_TIMEOUT_MS: environmentVariable(
			positiveIntegerText().prefault('5000'),
			{
				description:
					'Milliseconds one DNS query may take when checking the ownership TXT record of a custom domain.',
			}
		),
	}
);
