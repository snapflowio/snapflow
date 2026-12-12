/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MikroORM } from '@mikro-orm/postgresql';
import {
	type BeforeApplicationShutdown,
	Injectable,
	Logger,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { SettingsEvents } from '../../settings/constants/settings.constants';
import { SettingsChangedEvent } from '../../settings/events/settings-changed.event';
import { SettingsService } from '../../settings/services/settings.service';
import {
	BackoffRecheckLoop,
	RECHECK_OUTCOME,
	type RecheckOutcome,
} from '../utils/backoff-recheck-loop.util';
import { PlatformSnapshotImportService } from './platform-snapshot-import.service';

const DEFAULT_SNAPSHOT_LABEL = 'default snapshot';

@Injectable()
export class DefaultSnapshotBootstrapService
	implements BeforeApplicationShutdown
{
	private readonly logger = new Logger(DefaultSnapshotBootstrapService.name);
	private readonly loop: BackoffRecheckLoop;
	#started = false;

	constructor(
		orm: MikroORM,
		private readonly settings: SettingsService,
		private readonly imports: PlatformSnapshotImportService
	) {
		this.loop = new BackoffRecheckLoop({
			orm,
			logger: this.logger,
			failureMessage: 'Could not import the default snapshot',
			run: (signal) => this.ensure(signal),
		});
	}

	beforeApplicationShutdown(): void {
		this.loop.stop();
	}

	start(): void {
		this.#started = true;
		this.loop.trigger();
	}

	@OnEvent(SettingsEvents.CHANGED)
	onSettingsChanged(event: SettingsChangedEvent): void {
		if (this.#started && event.changed('defaultSnapshot')) {
			this.loop.resetBackoff();
			this.loop.trigger();
		}
	}

	private async ensure(signal: AbortSignal): Promise<RecheckOutcome> {
		const { defaultSnapshot } = await this.settings.get();
		if (!defaultSnapshot) return RECHECK_OUTCOME.IDLE;
		const owner = await this.imports.ownerOrganizationId(
			DEFAULT_SNAPSHOT_LABEL
		);
		if (!owner) return RECHECK_OUTCOME.IDLE;
		return this.imports.ensure(
			owner,
			{
				label: DEFAULT_SNAPSHOT_LABEL,
				name: defaultSnapshot,
				imageName: defaultSnapshot,
			},
			signal
		);
	}
}
