/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Command, CommandRunner } from 'nest-commander';
import { loadConfiguration } from '../../config/configuration.config';
import { writeLine } from '../utils/cli-output.util';

@Command({
	name: 'verify-configuration',
	description:
		'Check that this environment holds every value the process role in SNAPFLOW_PROCESS_ROLE needs to start',
})
export class VerifyConfigurationCommand extends CommandRunner {
	public run(): Promise<void> {
		const { processRole } = loadConfiguration();
		writeLine(`The configuration of the ${processRole} role is complete`);
		return Promise.resolve();
	}
}
