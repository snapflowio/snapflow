/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { scopedAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { addSeconds } from '../../../common/utils/time.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import {
	SANCTIONS_LIST_DOWNLOAD,
	SANCTIONS_LIST_LABEL,
	SANCTIONS_LIST_SYNC,
} from '../../constants/sanctions.constants';
import { SettlementAlertKind } from '../../constants/settlement-alert.constants';
import { SanctionsListSource as SanctionsListSourceEntity } from '../../entities/sanctions/sanctions-list-source.entity';
import { SanctionsListSource } from '../../enums/sanctions/sanctions-list-source.enum';
import { downloadSanctionsList } from '../../utils/sanctions/sanctions-list-download.util';
import { SANCTIONS_LIST_PARSER } from '../../utils/sanctions/sanctions-list-parsers.util';
import { sanctionsPublication } from '../../utils/sanctions/sanctions-publication.util';
import { SettlementAlertService } from '../alerts/settlement-alert.service';
import { SanctionsListStoreService } from './sanctions-list-store.service';
import { SanctionsObservationService } from './sanctions-observation.service';
import { SanctionsRescreenService } from './sanctions-rescreen.service';

interface ListSource {
	readonly source: SanctionsListSource;
	readonly url: URL;
}

type StoredSync = Pick<
	SanctionsListSourceEntity,
	'syncedAt' | 'heldDigest' | 'approvedDigest'
>;

@Injectable()
export class SanctionsListSyncService {
	private readonly logger = new Logger(SanctionsListSyncService.name);
	private readonly lastFailure = new Map<SanctionsListSource, string>();

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly locks: RedisLockProvider,
		private readonly store: SanctionsListStoreService,
		private readonly rescreen: SanctionsRescreenService,
		private readonly observation: SanctionsObservationService,
		private readonly alerts: SettlementAlertService
	) {}

	async tick(): Promise<void> {
		const sources = Object.values(SanctionsListSource).flatMap(
			(source): ListSource[] => {
				const url = this.sourceUrl(source);
				return url ? [{ source, url }] : [];
			}
		);
		for (const listed of sources) {
			await this.step(
				`Syncing the ${SANCTIONS_LIST_LABEL[listed.source]}`,
				() => this.syncIfDue(listed)
			);
		}
		await this.step('Checking the sanctions lists for staleness', () =>
			this.alertStale(sources)
		);
		await this.step('Screening new and changed customer and host details', () =>
			this.observation.observeUnobserved()
		);
		await this.step('Rescreening against changed sanctions lists', () =>
			this.rescreen.rescreenChangedLists()
		);
		await this.step('Rescreening due sanctions subjects', () =>
			this.rescreen.rescreenDueSubjects()
		);
	}

	private async step(label: string, run: () => Promise<void>): Promise<void> {
		if (scopedAbortSignal()?.aborted) return;
		try {
			await run();
		} catch (error) {
			this.logger.error(`${label} failed: ${errorMessage(error)}`);
		}
	}

	private async syncIfDue({ source, url }: ListSource): Promise<void> {
		const manager = this.entityManager.fork();
		const stored = await this.stored(source);
		const now = await databaseNow(manager);
		if (
			stored &&
			stored.syncedAt > addSeconds(now, -SANCTIONS_LIST_SYNC.INTERVAL_SECONDS)
		) {
			return;
		}
		const retryKey = `${SANCTIONS_LIST_SYNC.RETRY_KEY_PREFIX}${source}`;
		const approved =
			stored !== null &&
			stored.heldDigest !== null &&
			stored.heldDigest === stored.approvedDigest;
		if (!approved && (await this.locks.isMarked(retryKey))) return;
		try {
			const held = await this.sync(source, url);
			this.lastFailure.delete(source);
			if (held === null) {
				await this.alerts.clear(
					SettlementAlertKind.SANCTIONS_LIST_HELD,
					source
				);
				return;
			}
			await this.alerts.raise(
				SettlementAlertKind.SANCTIONS_LIST_HELD,
				held,
				source
			);
		} catch (error) {
			this.lastFailure.set(source, errorMessage(error));
			this.logger.warn(
				`Syncing the ${SANCTIONS_LIST_LABEL[source]} failed: ${errorMessage(error)}`
			);
		}
		await this.locks.mark(retryKey, SANCTIONS_LIST_SYNC.RETRY_SECONDS);
	}

	private async sync(
		source: SanctionsListSource,
		url: URL
	): Promise<string | null> {
		const publication = sanctionsPublication(
			source,
			await downloadSanctionsList(url, SANCTIONS_LIST_PARSER[source])
		);
		const stored = await this.store.store(publication);
		if (stored.held !== null) return stored.held;
		this.logger.log(
			`Synced the ${SANCTIONS_LIST_LABEL[source]} version ${publication.version}: ${publication.parties.length} parties, ${stored.changedParties} added or changed, ${stored.removedParties} removed, ${stored.addedAddresses} EVM addresses added`
		);
		return null;
	}

	private async alertStale(sources: readonly ListSource[]): Promise<void> {
		const now = await databaseNow(this.entityManager.fork());
		const staleBefore = addSeconds(now, -SANCTIONS_LIST_SYNC.STALE_SECONDS);
		for (const { source } of sources) {
			const synced = (await this.stored(source))?.syncedAt ?? null;
			if (synced && synced > staleBefore) {
				await this.alerts.clear(
					SettlementAlertKind.SANCTIONS_LIST_STALE,
					source
				);
				continue;
			}
			const age = synced
				? `was last synced at ${synced.toISOString()}`
				: 'has never been synced';
			const consequence =
				source === SanctionsListSource.OFAC_SDN
					? ' Wallet linking, relayed transactions and new admissions are refused until it syncs.'
					: '';
			const failure = this.lastFailure.get(source);
			const cause = failure
				? ` The latest sync failed: ${failure}`
				: ' See Admin, Sanctions lists for a held version.';
			await this.alerts.raise(
				SettlementAlertKind.SANCTIONS_LIST_STALE,
				`The ${SANCTIONS_LIST_LABEL[source]} ${age}.${consequence}${cause}`,
				source
			);
		}
	}

	private stored(source: SanctionsListSource): Promise<StoredSync | null> {
		return this.entityManager
			.fork()
			.findOne(
				SanctionsListSourceEntity,
				{ source },
				{ fields: ['syncedAt', 'heldDigest', 'approvedDigest'] }
			);
	}

	private sourceUrl(source: SanctionsListSource): URL | null {
		const urls = this.config.get('sanctions.listUrls');
		switch (source) {
			case SanctionsListSource.OFAC_SDN:
				return new URL(urls.ofacSdn);
			case SanctionsListSource.OFAC_CONSOLIDATED:
				return new URL(urls.ofacConsolidated);
			case SanctionsListSource.UK:
				return new URL(urls.uk);
			case SanctionsListSource.UN:
				return new URL(urls.un);
			case SanctionsListSource.EU: {
				const token = this.config.get('sanctions.euToken');
				if (!token) return null;
				const url = new URL(urls.eu);
				url.searchParams.set(SANCTIONS_LIST_DOWNLOAD.EU_TOKEN_PARAMETER, token);
				return url;
			}
		}
	}
}
