/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Application,
	type Compose,
	type Database,
	ServiceKind,
	type UpdateApplication,
	type UpdateDatabase,
} from '@snapflow/api-client';

export const APPLIES_ON_DEPLOY_NOTE = 'Applies on the next deploy';
export const APPLIES_ON_RELOAD_NOTE = 'Applies when you reload or deploy';
export const APPLIES_NOW_NOTE = 'Applies right away, without a deploy';

export function appliesNote(kind: ServiceKind): string {
	return kind === ServiceKind.Compose
		? APPLIES_ON_DEPLOY_NOTE
		: APPLIES_ON_RELOAD_NOTE;
}

export type ServiceRunSettings = Pick<
	Application & Database,
	| 'resources'
	| 'stopGracePeriodSeconds'
	| 'shmSizeBytes'
	| 'healthCheck'
	| 'restartPolicy'
	| 'ulimits'
>;

export type ServiceSettingsChange = Pick<
	UpdateApplication & UpdateDatabase,
	| 'cpu'
	| 'cpuClass'
	| 'memoryGiB'
	| 'diskGiB'
	| 'gpu'
	| 'gpuType'
	| 'interruptible'
	| 'stopGracePeriodSeconds'
	| 'shmSizeBytes'
	| 'healthCheck'
	| 'restartPolicy'
	| 'ulimits'
	| 'deployTargetOverride'
	| 'machineId'
	| 'placementOverride'
	| 'detachFromEnvironmentNetwork'
>;

export type SaveServiceSettings = (
	change: ServiceSettingsChange
) => Promise<unknown>;

export interface ServiceResourcesSectionProps {
	settings: Application | Compose | Database;
	canWrite: boolean;
	onSave: SaveServiceSettings;
}

export interface ServiceSettingsSectionProps {
	settings: ServiceRunSettings;
	canWrite: boolean;
	onSave: SaveServiceSettings;
}

export interface ServiceCommandSectionProps {
	settings: Pick<Application, 'command' | 'args'>;
	canWrite: boolean;
	onSave: (
		change: Pick<UpdateApplication, 'command' | 'args'>
	) => Promise<unknown>;
}

export interface ServiceScalingSectionProps {
	settings: Pick<Application, 'replicas' | 'stopGracePeriodSeconds'>;
	canWrite: boolean;
	onSave: (
		change: Pick<UpdateApplication, 'replicas' | 'stopGracePeriodSeconds'>
	) => Promise<unknown>;
}
