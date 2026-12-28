/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { createAccessControl } from 'better-auth/plugins/access';
import { defaultStatements } from 'better-auth/plugins/organization/access';
import {
	ORGANIZATION_PRESET_ROLE,
	ORGANIZATION_ROLE,
} from './organization-roles';

export const CREDENTIAL_ASSIGNABLE_STATEMENT = {
	member: ['read', 'update', 'delete'],
	invitation: ['read', 'create', 'cancel'],
	ac: ['read'],
	sandboxes: ['read', 'write', 'delete'],
	snapshots: ['read', 'write', 'delete'],
	registries: ['read', 'write', 'delete'],
	volumes: ['read', 'write', 'delete'],
	machines: ['read', 'write', 'delete'],
	audit_logs: ['read'],
	billing: ['read', 'manage'],
	payouts: ['read'],
	secrets: ['read', 'write', 'use', 'delete'],
	listings: ['read', 'write'],
	webhooks: ['read', 'write', 'delete'],
	projects: ['read', 'write', 'delete'],
	environments: ['read', 'write', 'delete'],
	services: ['read', 'write', 'delete', 'deploy'],
	env_vars: ['read', 'write'],
	deployments: ['read', 'cancel', 'rollback'],
	domains: ['read', 'write', 'delete'],
	backups: ['read', 'write', 'delete', 'restore'],
	schedules: ['read', 'write', 'delete', 'run'],
	destinations: ['read', 'write', 'delete'],
	git_providers: ['read', 'write', 'delete'],
	ssh_keys: ['read', 'write', 'delete'],
	notifications: ['read', 'write', 'delete'],
	terminal: ['use'],
	templates: ['read'],
} as const;

export const ORGANIZATION_STATEMENT = {
	organization: defaultStatements.organization,
	...CREDENTIAL_ASSIGNABLE_STATEMENT,
	member: ['read', ...defaultStatements.member],
	invitation: ['read', ...defaultStatements.invitation],
	ac: defaultStatements.ac,
	apiKey: ['create', 'read', 'update', 'delete'],
	payouts: ['read', 'manage'],
} as const;

export const organizationAccessControl = createAccessControl(
	ORGANIZATION_STATEMENT
);

const PROJECT_WORKLOAD_STATEMENT = {
	projects: ['read', 'write', 'delete'],
	environments: ['read', 'write', 'delete'],
	services: ['read', 'write', 'delete', 'deploy'],
	env_vars: ['read', 'write'],
	deployments: ['read', 'cancel', 'rollback'],
	domains: ['read', 'write', 'delete'],
	backups: ['read', 'write', 'delete', 'restore'],
	schedules: ['read', 'write', 'delete', 'run'],
	terminal: ['use'],
	templates: ['read'],
} as const;

const PROJECT_INTEGRATION_STATEMENT = {
	destinations: ['read', 'write', 'delete'],
	git_providers: ['read', 'write', 'delete'],
	ssh_keys: ['read', 'write', 'delete'],
	notifications: ['read'],
} as const;

export const CUSTOM_ROLE_STATEMENT = {
	...ORGANIZATION_STATEMENT,
	webhooks: ['read'],
	notifications: ['read'],
} as const;

export const PROJECT_CREDENTIAL_STATEMENT = {
	...PROJECT_WORKLOAD_STATEMENT,
	destinations: ['read'],
	git_providers: ['read'],
	registries: ['read'],
	sandboxes: ['read', 'write', 'delete'],
	secrets: ['read', 'use'],
	ssh_keys: ['read'],
	volumes: ['read'],
} as const;

const PROJECT_READ_STATEMENT = {
	projects: ['read'],
	environments: ['read'],
	services: ['read'],
	deployments: ['read'],
	domains: ['read'],
	backups: ['read'],
	schedules: ['read'],
} as const;

const PROJECT_INTEGRATION_READ_STATEMENT = {
	destinations: ['read'],
	git_providers: ['read'],
	ssh_keys: ['read'],
	notifications: ['read'],
} as const;

const PLATFORM_READ_STATEMENT = {
	sandboxes: ['read'],
	snapshots: ['read'],
	registries: ['read'],
	volumes: ['read'],
	machines: ['read'],
	templates: ['read'],
} as const;

export const ORGANIZATION_ROLES = {
	[ORGANIZATION_ROLE.OWNER]: organizationAccessControl.newRole(
		ORGANIZATION_STATEMENT
	),
	[ORGANIZATION_ROLE.ADMIN]: organizationAccessControl.newRole({
		...ORGANIZATION_STATEMENT,
		organization: ['update'],
	}),
	[ORGANIZATION_ROLE.MEMBER]: organizationAccessControl.newRole({
		...PLATFORM_READ_STATEMENT,
		member: ['read'],
		invitation: ['read'],
		ac: ['read'],
		listings: ['read'],
		projects: ['read'],
		environments: ['read'],
		services: ['read', 'deploy'],
		env_vars: ['read', 'write'],
		deployments: ['read', 'cancel', 'rollback'],
		domains: ['read', 'write', 'delete'],
		backups: ['read', 'write', 'delete', 'restore'],
		schedules: ['read', 'delete', 'run'],
	}),
	[ORGANIZATION_PRESET_ROLE.DEVELOPER]: organizationAccessControl.newRole({
		...PROJECT_WORKLOAD_STATEMENT,
		...PROJECT_INTEGRATION_READ_STATEMENT,
		sandboxes: ['read', 'write', 'delete'],
		snapshots: ['read', 'write'],
		registries: ['read', 'write'],
		volumes: ['read', 'write'],
		secrets: ['read', 'use'],
		machines: ['read'],
	}),
	[ORGANIZATION_PRESET_ROLE.VIEWER]: organizationAccessControl.newRole({
		...PROJECT_READ_STATEMENT,
		...PLATFORM_READ_STATEMENT,
	}),
	[ORGANIZATION_PRESET_ROLE.PROJECTS_ADMIN]: organizationAccessControl.newRole({
		...PROJECT_WORKLOAD_STATEMENT,
		...PROJECT_INTEGRATION_STATEMENT,
	}),
	[ORGANIZATION_PRESET_ROLE.SANDBOXES_ADMIN]: organizationAccessControl.newRole(
		{ sandboxes: ['read', 'write', 'delete'] }
	),
	[ORGANIZATION_PRESET_ROLE.SNAPSHOTS_ADMIN]: organizationAccessControl.newRole(
		{ snapshots: ['read', 'write', 'delete'] }
	),
	[ORGANIZATION_PRESET_ROLE.REGISTRIES_ADMIN]:
		organizationAccessControl.newRole({
			registries: ['read', 'write', 'delete'],
		}),
	[ORGANIZATION_PRESET_ROLE.VOLUMES_ADMIN]: organizationAccessControl.newRole({
		volumes: ['read', 'write', 'delete'],
	}),
	[ORGANIZATION_PRESET_ROLE.INFRASTRUCTURE_ADMIN]:
		organizationAccessControl.newRole({
			machines: ['read', 'write', 'delete'],
			listings: ['read', 'write'],
		}),
	[ORGANIZATION_PRESET_ROLE.SECRETS_ADMIN]: organizationAccessControl.newRole({
		secrets: ['read', 'write', 'use', 'delete'],
	}),
	[ORGANIZATION_PRESET_ROLE.AUDITOR]: organizationAccessControl.newRole({
		...PROJECT_READ_STATEMENT,
		...PROJECT_INTEGRATION_READ_STATEMENT,
		...PLATFORM_READ_STATEMENT,
		audit_logs: ['read'],
		billing: ['read'],
		listings: ['read'],
		payouts: ['read'],
	}),
	[ORGANIZATION_PRESET_ROLE.BILLING_ADMIN]: organizationAccessControl.newRole({
		billing: ['read', 'manage'],
		payouts: ['read', 'manage'],
	}),
};

type PermissionsOf<Statement extends Record<string, readonly string[]>> =
	Partial<{ [Resource in keyof Statement]: Statement[Resource][number][] }>;

export type OrganizationStatement = typeof ORGANIZATION_STATEMENT;
export type OrganizationResource = keyof OrganizationStatement;
export type OrganizationRoleName = keyof typeof ORGANIZATION_ROLES;
export type OrganizationPermissions = PermissionsOf<OrganizationStatement>;
export type CredentialPermissions = PermissionsOf<
	typeof CREDENTIAL_ASSIGNABLE_STATEMENT
>;

export function isStaticOrganizationRole(
	role: string
): role is OrganizationRoleName {
	return Object.hasOwn(ORGANIZATION_ROLES, role);
}
