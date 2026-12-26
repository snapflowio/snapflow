/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApplicationSourceType } from '@snapflow/schemas/application/enums/application-source-type.enum';
import { BuildType } from '@snapflow/schemas/application/enums/build-type.enum';
import { APPLICATION_PORT_VARIABLE } from '../constants/application-source.constants';
import type { Application } from '../entities/application.entity';
import { effectiveBuildType } from './application-build-kind.util';

type BuildSelection = Pick<Application, 'sourceType' | 'buildType'>;
type PreviewPortSelection = BuildSelection & Pick<Application, 'previewPort'>;
type Variables = Readonly<Record<string, string>>;

const PORT_READING_BUILD_TYPES: ReadonlySet<BuildType> = new Set([
	BuildType.RAILPACK,
	BuildType.NIXPACKS,
	BuildType.HEROKU_BUILDPACKS,
	BuildType.PAKETO_BUILDPACKS,
]);

function readsPort(application: BuildSelection): boolean {
	return (
		application.sourceType !== ApplicationSourceType.DOCKER &&
		PORT_READING_BUILD_TYPES.has(effectiveBuildType(application))
	);
}

export function portVariables(
	application: BuildSelection,
	port: number
): Variables {
	return readsPort(application)
		? { [APPLICATION_PORT_VARIABLE]: String(port) }
		: {};
}

export function previewProbePort(
	application: PreviewPortSelection,
	probePort: number,
	production: Variables
): number {
	const probed = portVariables(application, probePort)[
		APPLICATION_PORT_VARIABLE
	];
	return probed !== undefined &&
		probed === production[APPLICATION_PORT_VARIABLE]
		? application.previewPort
		: probePort;
}

export function portMismatch(
	application: BuildSelection,
	env: Variables,
	domainPort: number
): string | null {
	const listening = env[APPLICATION_PORT_VARIABLE]?.trim();
	if (
		!readsPort(application) ||
		!listening ||
		listening === String(domainPort)
	) {
		return null;
	}
	return `The variable ${APPLICATION_PORT_VARIABLE} is ${listening}, but the domain of the service routes to port ${domainPort}. Use the same port for both, or the domain does not reach the app`;
}
