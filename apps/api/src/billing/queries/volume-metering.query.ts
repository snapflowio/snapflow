/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { VolumeUsagePeriod } from '../../usage/entities/volume-usage-period.entity';
import { VolumeState } from '../../volume/enums/volume-state.enum';

const UNMETERED_VOLUME_STATES = [
	VolumeState.PENDING_DELETE,
	VolumeState.DELETING,
	VolumeState.DELETED,
];

export type MeteredVolume = Pick<
	VolumeUsagePeriod,
	| 'machineId'
	| 'sizeGiB'
	| 'customerOrganizationId'
	| 'hostOrganizationId'
	| 'priceCardId'
	| 'serviceId'
	| 'environmentId'
	| 'projectId'
>;

export interface VolumeMeteringDrift {
	volumeId: string;
	openPeriodId: string | null;
	metered: MeteredVolume | null;
	changed: boolean;
	payeeCurrent: boolean;
}

const METERED_COLUMNS = [
	'machineId',
	'sizeGiB',
	'customerOrganizationId',
	'hostOrganizationId',
	'priceCardId',
	'serviceId',
	'environmentId',
	'projectId',
] as const satisfies readonly (keyof MeteredVolume)[];

const columnsOf = (table: string) =>
	METERED_COLUMNS.map((column) => `${table}."${column}"`).join(', ');

const VOLUME_METERING_DRIFT_SQL = `WITH target AS (
		SELECT volume.id AS "volumeId", volume."sizeGiB",
			volume."organizationId" AS "customerOrganizationId",
			volume."serviceId", volume."environmentId", volume."projectId",
			machine.id AS "machineId",
			machine."organizationId" AS "hostOrganizationId",
			host_key.address AS "hostAddress",
			COALESCE(
				attached."priceCardId",
				CASE WHEN period."machineId" = machine.id THEN period."priceCardId" END,
				listing."currentPriceCardId"
			) AS "priceCardId",
			period.id AS "openPeriodId"
		FROM volume
		LEFT JOIN machine ON machine.id = volume."homeMachineId"
			AND volume.state NOT IN (?)
		LEFT JOIN machine_host_key host_key ON host_key."machineId" = machine.id
			AND host_key."retiredAt" IS NULL
		LEFT JOIN machine_listing listing ON listing."machineId" = machine.id
		LEFT JOIN placement_price attached
			ON attached."workloadId" = volume."activeAttachmentId"::text
			AND attached."machineId" = machine.id
			AND attached."endedAt" IS NULL
		LEFT JOIN volume_usage_period period ON period."volumeId" = volume.id
			AND period."endAt" IS NULL
		WHERE volume.id > ?::uuid AND (machine.id IS NOT NULL OR period.id IS NOT NULL)
	), drift AS (
		SELECT target.*,
			target."machineId" IS NOT NULL AND target."priceCardId" IS NOT NULL AS metered,
			period."startAt",
			(${columnsOf('period')}) IS DISTINCT FROM (${columnsOf('target')})
				OR charge."hostAddress" IS DISTINCT FROM target."hostAddress" AS changed,
			COALESCE(
				charge."hostAddress" = target."hostAddress"
					AND period."machineId" = target."machineId"
					AND period."hostOrganizationId" = target."hostOrganizationId"
					AND period."customerOrganizationId" = target."customerOrganizationId",
				false
			) AS "payeeCurrent"
		FROM target
		LEFT JOIN volume_usage_period period ON period.id = target."openPeriodId"
		LEFT JOIN payment_channel_charge charge ON charge.id = period."paymentChannelChargeId"
	)
	SELECT drift."volumeId", drift."openPeriodId", drift.metered, drift.changed,
		drift."payeeCurrent", ${columnsOf('drift')}
	FROM drift
	WHERE (drift.metered OR drift."openPeriodId" IS NOT NULL)
	  AND (drift.changed OR drift."startAt" < ?)
	ORDER BY drift."volumeId"
	LIMIT ?`;

const BEFORE_EVERY_VOLUME = '00000000-0000-0000-0000-000000000000';

type DriftRow = Omit<VolumeMeteringDrift, 'metered'> &
	MeteredVolume & { metered: boolean };

export async function volumeMeteringDrift(
	manager: EntityManager,
	windowStartedAt: Date,
	afterVolumeId: string | null,
	limit: number
): Promise<VolumeMeteringDrift[]> {
	const rows = await manager.execute<DriftRow[]>(VOLUME_METERING_DRIFT_SQL, [
		UNMETERED_VOLUME_STATES,
		afterVolumeId ?? BEFORE_EVERY_VOLUME,
		windowStartedAt,
		limit,
	]);
	return rows.map(
		({
			volumeId,
			openPeriodId,
			metered,
			changed,
			payeeCurrent,
			...volume
		}) => ({
			volumeId,
			openPeriodId,
			metered: metered ? volume : null,
			changed,
			payeeCurrent,
		})
	);
}
