/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BASIS_POINTS_SCALE } from '../../../common/constants/money.constants';
import type { SettingsSnapshot } from '../../../settings/types/settings.types';
import {
	SANDBOX_BANDWIDTH_LIMIT_MBPS,
	SANDBOX_TRAFFIC_POLICY,
} from '../../constants/machine-host-settings.constants';
import type { MachineTrafficPolicyDto } from '../../dto/machine-host-settings.dto';
import type { Machine } from '../../entities/machine.entity';

export const MACHINE_TRAFFIC_SETTING_KEYS = [
	'abuseEnforcementMode',
] as const satisfies readonly (keyof SettingsSnapshot)[];

type TrafficSettings = Pick<
	SettingsSnapshot,
	(typeof MACHINE_TRAFFIC_SETTING_KEYS)[number]
>;

type MeasuredLinks = Pick<Machine, 'networkUplinkMbps' | 'networkDownlinkMbps'>;

export const UNMEASURED_LINKS: MeasuredLinks = {
	networkUplinkMbps: null,
	networkDownlinkMbps: null,
};

function linkShareMbps(measuredMbps: number | null): number | null {
	if (measuredMbps === null || measuredMbps <= 0) return null;
	return Math.max(
		SANDBOX_BANDWIDTH_LIMIT_MBPS.MINIMUM,
		Math.floor(
			(measuredMbps * SANDBOX_TRAFFIC_POLICY.MACHINE_LINK_SHARE_BASIS_POINTS) /
				BASIS_POINTS_SCALE
		)
	);
}

export function machineTrafficPolicy(
	links: MeasuredLinks,
	settings: TrafficSettings,
	monthlyTrafficCapGb: number | null
): MachineTrafficPolicyDto {
	const machineUploadLimitMbps = linkShareMbps(links.networkUplinkMbps);
	const machineDownloadLimitMbps = linkShareMbps(links.networkDownlinkMbps);
	return {
		uploadBandwidthLimitMbps: Math.min(
			SANDBOX_TRAFFIC_POLICY.UPLOAD_BANDWIDTH_LIMIT_MBPS,
			machineUploadLimitMbps ??
				SANDBOX_TRAFFIC_POLICY.UPLOAD_BANDWIDTH_LIMIT_MBPS
		),
		downloadBandwidthLimitMbps: Math.min(
			SANDBOX_TRAFFIC_POLICY.DOWNLOAD_BANDWIDTH_LIMIT_MBPS,
			machineDownloadLimitMbps ??
				SANDBOX_TRAFFIC_POLICY.DOWNLOAD_BANDWIDTH_LIMIT_MBPS
		),
		machineUploadLimitMbps,
		burstMib: SANDBOX_TRAFFIC_POLICY.BURST_MIB,
		packetsPerSecond: SANDBOX_TRAFFIC_POLICY.PACKETS_PER_SECOND,
		newConnectionsPerSecond: SANDBOX_TRAFFIC_POLICY.NEW_CONNECTIONS_PER_SECOND,
		maxConnections: SANDBOX_TRAFFIC_POLICY.MAX_CONNECTIONS,
		enforcement: settings.abuseEnforcementMode,
		monthlyTrafficCapGb,
	};
}
