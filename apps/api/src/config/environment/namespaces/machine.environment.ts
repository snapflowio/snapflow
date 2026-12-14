/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { z } from 'zod';
import { DEVELOPMENT_ONLY } from '../../constants/deployment-environment.constants';
import { booleanText, httpUrlText } from '../utils/environment-schemas.util';
import {
	defineEnvironment,
	environmentVariable,
} from '../utils/environment-variable.util';

export const machineEnvironment = defineEnvironment(
	{
		title: 'Machines',
		description:
			'Where machines pull guest images from, and the organization that spot-checks them',
	},
	{
		SNAPFLOW_MACHINE_GUEST_REGISTRY_URL: environmentVariable(
			httpUrlText().optional(),
			{
				description:
					'Registry machines pull the signed guest release and benchmark images from; hosted deployments require HTTPS. Without it machines cannot fetch their control policy.',
			}
		),
		SNAPFLOW_MACHINE_SERIAL_CONSOLE_ENABLED: environmentVariable(
			booleanText().prefault('false'),
			{
				description:
					'Let hosts attach to the serial consoles of their sandboxes, for debugging guest boots.',
				allowedIn: DEVELOPMENT_ONLY,
			}
		),
		SNAPFLOW_SPOT_CHECK_ORGANIZATION_ID: environmentVariable(
			z.uuid().optional(),
			{
				description:
					'Organization that runs and pays for machine spot checks; without it no spot checks run.',
			}
		),
	}
);
