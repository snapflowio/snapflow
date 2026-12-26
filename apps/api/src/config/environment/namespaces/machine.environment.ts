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
import {
	DEFAULT_MACHINE_EVACUATION_MAX_HOURS,
	DEFAULT_MACHINE_EVACUATION_STALL_MINUTES,
} from '../../constants/machine-evacuation.constants';
import {
	basisPointsText,
	booleanText,
	httpUrlText,
	positiveIntegerText,
} from '../utils/environment-schemas.util';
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
		SNAPFLOW_MACHINE_WINDOWS_ENABLED: environmentVariable(
			booleanText().prefault('false'),
			{
				description:
					'Offer the Windows (beta) install command on the Add machine page. A Windows machine takes no work until its isolation probe passes.',
			}
		),
		SNAPFLOW_MACHINE_EVACUATION_STALL_MINUTES: environmentVariable(
			positiveIntegerText().prefault(
				String(DEFAULT_MACHINE_EVACUATION_STALL_MINUTES)
			),
			{
				description: `Base minutes the evacuation of a connected revoked machine may go without progress Snapflow can see (a workload moved off, a volume saved). The window grows with the data still on the machine, up to half of SNAPFLOW_MACHINE_EVACUATION_MAX_HOURS, which this value may not exceed. After the first such window Snapflow stops every workload left on the machine to save its data; after the second, and only with a confirmed sanctions case, the machine may erase. Default ${DEFAULT_MACHINE_EVACUATION_STALL_MINUTES}.`,
			}
		),
		SNAPFLOW_MACHINE_EVACUATION_MAX_HOURS: environmentVariable(
			positiveIntegerText().prefault(
				String(DEFAULT_MACHINE_EVACUATION_MAX_HOURS)
			),
			{
				description: `Hours after which the evacuation of a revoked machine ends even while it still makes progress, because a machine with a confirmed sanctions case cannot be kept. Default ${DEFAULT_MACHINE_EVACUATION_MAX_HOURS}.`,
			}
		),
		SNAPFLOW_SPOT_CHECK_ORGANIZATION_ID: environmentVariable(
			z.uuid().optional(),
			{
				description:
					'Organization that runs and pays for machine spot checks; without it no spot checks run.',
			}
		),
		SNAPFLOW_SPOT_CHECK_MONTHLY_BUDGET_CENTS: environmentVariable(
			positiveIntegerText().optional(),
			{
				description:
					'US cents the spot-check organization may spend in a calendar month (UTC) before new spot checks wait for the next one. Required with SNAPFLOW_SPOT_CHECK_ORGANIZATION_ID.',
			}
		),
		SNAPFLOW_SPOT_CHECK_TOLERANCE_BASIS_POINTS: environmentVariable(
			basisPointsText().optional(),
			{
				description:
					'How far, in basis points, a machine may measure below its verified benchmark and still pass a spot check. Required with SNAPFLOW_SPOT_CHECK_ORGANIZATION_ID.',
			}
		),
	}
);
