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
import { truncateErrorMessage } from '../../../common/utils/error/truncate-error-message.util';
import { addSeconds } from '../../../common/utils/time.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import {
	SETTLEMENT_ALERT,
	SETTLEMENT_ALERT_PUBLISHING,
} from '../../constants/settlement-alert.constants';
import {
	type PublishableSettlementAlert,
	publishableSettlementAlerts,
} from '../../queries/alerts/settlement-alert.query';

@Injectable()
export class SettlementAlertPublisherService {
	private readonly logger = new Logger(SettlementAlertPublisherService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService
	) {}

	async publish(): Promise<void> {
		const alertmanagerUrl = this.config.get('settlement.alertmanagerUrl');
		if (!alertmanagerUrl) return;
		const alerts = await publishableSettlementAlerts(
			this.entityManager.fork(),
			SETTLEMENT_ALERT_PUBLISHING.ASSERTION_LEASE_SECONDS,
			SETTLEMENT_ALERT_PUBLISHING.BATCH_SIZE
		);
		if (alerts.length === 0) return;
		if (alerts.length === SETTLEMENT_ALERT_PUBLISHING.BATCH_SIZE) {
			this.logger.error(
				`More than ${SETTLEMENT_ALERT_PUBLISHING.BATCH_SIZE} settlement alerts are open or closed recently; Alertmanager is told about the oldest only until staff acknowledge some`
			);
		}
		const response = await fetch(
			new URL(SETTLEMENT_ALERT.ALERTMANAGER_ALERTS_PATH, alertmanagerUrl),
			{
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(alerts.map(asserted)),
				signal: AbortSignal.timeout(
					SETTLEMENT_ALERT.REQUEST_TIMEOUT_MILLISECONDS
				),
			}
		);
		await response.body?.cancel();
		if (!response.ok) {
			throw new Error(
				`Alertmanager answered HTTP ${response.status} to ${alerts.length} settlement alerts`
			);
		}
	}
}

function asserted({
	id,
	kind,
	message,
	raisedAt,
	closedAt,
	now,
}: PublishableSettlementAlert) {
	return {
		labels: {
			alertname: SETTLEMENT_ALERT.ALERT_NAME,
			[SETTLEMENT_ALERT.KIND_LABEL]: kind,
			[SETTLEMENT_ALERT.ALERT_ID_LABEL]: id,
			severity: SETTLEMENT_ALERT.SEVERITY,
		},
		annotations: {
			summary: truncateErrorMessage(
				message,
				SETTLEMENT_ALERT.SUMMARY_MAXIMUM_LENGTH
			),
		},
		startsAt: raisedAt.toISOString(),
		endsAt: (
			closedAt ??
			addSeconds(now, SETTLEMENT_ALERT_PUBLISHING.ASSERTION_LEASE_SECONDS)
		).toISOString(),
	};
}
