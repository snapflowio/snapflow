/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Sandbox,
	type SetSandboxEnvironment,
	WorkloadMode,
	WorkloadState,
} from '@snapflow/api-client';
import * as z from 'zod';
import type { OrganizationPermission } from '#lib/features/organizations/lib/organization-permission.ts';
import { SandboxPage, sandboxPageHref } from './sandbox-routes.ts';

export const ENVIRONMENT_REQUIRED_MESSAGE = 'Select an environment';
export const OUTSIDE_PROJECTS_LABEL = 'Outside projects';
export const JOIN_NETWORK_LABEL = 'Join the environment network';
export const JOIN_NETWORK_DESCRIPTION =
	'The sandbox can reach the databases and services of this environment, and runs on the same machine.';

export const CHANGE_ENVIRONMENT_PERMISSION: OrganizationPermission = {
	sandboxes: ['write'],
	projects: ['read'],
	environments: ['read'],
};

export const sandboxEnvironmentFields = {
	projectId: z.string(),
	environmentId: z.string(),
	joinEnvironmentNetwork: z.boolean(),
};

const sandboxEnvironmentSchema = z.object(sandboxEnvironmentFields);

export type SandboxEnvironmentValues = z.output<
	typeof sandboxEnvironmentSchema
>;

export function sandboxPlace({
	environment,
	project,
}: Pick<Sandbox, 'environment' | 'project'>) {
	return project && environment ? { environment, project } : null;
}

export function joinsEnvironmentNetwork({
	environmentId,
	joinEnvironmentNetwork,
}: Pick<
	SandboxEnvironmentValues,
	'environmentId' | 'joinEnvironmentNetwork'
>): boolean {
	return environmentId !== '' && joinEnvironmentNetwork;
}

export function missesEnvironment({
	projectId,
	environmentId,
}: Pick<SandboxEnvironmentValues, 'environmentId' | 'projectId'>): boolean {
	return projectId !== '' && environmentId === '';
}

export const sandboxEnvironmentFormSchema = sandboxEnvironmentSchema.refine(
	(values) => !missesEnvironment(values),
	{ path: ['environmentId'], message: ENVIRONMENT_REQUIRED_MESSAGE }
);

export function sandboxEnvironmentValues({
	project,
	environmentId,
	joinEnvironmentNetwork,
}: Pick<
	Sandbox,
	'environmentId' | 'joinEnvironmentNetwork' | 'project'
>): SandboxEnvironmentValues {
	return {
		projectId: project?.id ?? '',
		environmentId: environmentId ?? '',
		joinEnvironmentNetwork,
	};
}

export function toSandboxEnvironment(
	values: SandboxEnvironmentValues
): Required<SetSandboxEnvironment> {
	return {
		environmentId: values.environmentId || null,
		joinEnvironmentNetwork: joinsEnvironmentNetwork(values),
	};
}

const OTHER_MACHINE_TITLE =
	'The sandbox does not run on the machine of the environment';

interface NetworkProblem {
	title: string;
	info: string;
	action?: { label: string; href: string };
}

export function environmentNetworkLabel({
	environmentNetworkConnected,
	joinEnvironmentNetwork,
}: Pick<
	Sandbox,
	'environmentNetworkConnected' | 'joinEnvironmentNetwork'
>): string {
	if (environmentNetworkConnected) return 'Connected';
	return joinEnvironmentNetwork ? 'Not connected' : 'Not joined';
}

export function environmentNetworkProblem(
	sandbox: Sandbox,
	environmentMachineId: string | null | undefined
): NetworkProblem | null {
	if (!sandbox.joinEnvironmentNetwork || sandbox.environmentNetworkConnected) {
		return null;
	}
	if (sandbox.state !== WorkloadState.Started) {
		return {
			title: 'The sandbox is not running',
			info: 'It connects to the environment network when it runs.',
		};
	}
	if (environmentMachineId === null) {
		return {
			title: 'The environment has no machine yet',
			info: 'Its network exists once a service of the environment runs on a machine.',
		};
	}
	if (sandbox.mode === WorkloadMode.Ephemeral) {
		return {
			title: OTHER_MACHINE_TITLE,
			info: 'Temporary sandboxes cannot be moved. Create a new one that joins the environment network.',
		};
	}
	return {
		title: OTHER_MACHINE_TITLE,
		info: 'Stop the sandbox and move it to the machine of the environment to connect it.',
		action: {
			label: 'Open placement',
			href: sandboxPageHref(sandbox.id, SandboxPage.Placement),
		},
	};
}
