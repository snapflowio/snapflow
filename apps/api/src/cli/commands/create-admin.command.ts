/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Command, CommandRunner, Option } from 'nest-commander';
import {
	AdministratorBootstrapService,
	type FirstAdministrator,
} from '../../auth/services/administrator-bootstrap.service';
import { developmentEnvironment } from '../../config/environment/namespaces/development.environment';
import { readEnvironment } from '../../config/environment/utils/read-environment.util';
import { developmentAdministrator } from '../../development/utils/development-administrator.util';
import { withCliApplication } from '../utils/cli-application.util';
import { writeLine } from '../utils/cli-output.util';

type CreateAdminOptions = Readonly<{ email?: string; name?: string }>;

@Command({
	name: 'create-admin',
	description:
		'Create the first administrator, who signs in with an emailed one-time code',
})
export class CreateAdminCommand extends CommandRunner {
	@Option({ flags: '--email <email>', description: 'Administrator email' })
	parseEmail(value: string): string {
		return value.trim().toLowerCase();
	}

	@Option({ flags: '--name <name>', description: 'Administrator name' })
	parseName(value: string): string {
		return value.trim();
	}

	public async run(): Promise<void> {
		const administrator = this.administrator(
			this.command.opts<CreateAdminOptions>()
		);
		const created = await withCliApplication((app) =>
			app.get(AdministratorBootstrapService).createFirst(administrator)
		);
		if (!created) {
			throw new Error(
				'An administrator with restricted evidence access already exists; manage administrators in the dashboard'
			);
		}
		writeLine(
			`Created administrator ${administrator.email}; sign in with an emailed code, then add a passkey or an authenticator app before using admin pages`
		);
	}

	private administrator(options: CreateAdminOptions): FirstAdministrator {
		const { profile, values } = readEnvironment(process.env, [
			developmentEnvironment,
		]);
		if (!options.email && !profile.hosted) {
			return developmentAdministrator(values.SNAPFLOW_DEVELOPMENT_ADMIN_EMAIL);
		}
		const { name, email } = options;
		if (!email || !name) {
			throw new Error('--email and --name are required');
		}
		return { name, email };
	}
}
