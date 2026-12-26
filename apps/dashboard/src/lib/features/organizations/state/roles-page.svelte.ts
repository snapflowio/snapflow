/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import Pencil from '@lucide/svelte/icons/pencil';
import {
	isStaticOrganizationRole,
	ORGANIZATION_CUSTOM_ROLE_LIMIT,
	ORGANIZATION_ROLES,
} from '@snapflow/organization-access';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	type CustomRoleInput,
	createRoleMutationOptions,
	deleteRoleMutationOptions,
	type OrganizationCustomRole,
	organizationRolesQueryOptions,
	updateRoleMutationOptions,
} from '#lib/api/organizations/roles.ts';
import Trash from '#lib/components/icons/trash.svelte';
import type { ResourceCreateAction } from '#lib/components/resource/resource-header.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import CustomRoleModal from '#lib/features/organizations/components/roles/custom-role-modal.svelte';
import { deleteRoleCopy } from '#lib/features/organizations/lib/member-confirm-copy.ts';
import {
	permissionScopes,
	type ScopeResource,
} from '#lib/features/organizations/lib/organization-resources.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { ORGANIZATION_ROLE_LABEL } from '#lib/utils/organization-roles.ts';

const ROLE_LIMIT_REASON = `Organizations can have up to ${ORGANIZATION_CUSTOM_ROLE_LIMIT} custom roles`;
const NO_ROLE_PERMISSION_REASON = 'Needs the Admin or Owner role';
const EDITOR_OPTIONS = { size: ModalSize.Lg } as const;
export const NO_PERMISSIONS_LABEL = 'No extra permissions';

export interface RoleRow {
	id: string;
	name: string;
	scopes: readonly ScopeResource[];
	custom: OrganizationCustomRole | null;
}

export const BUILT_IN_ROLES: readonly RoleRow[] = Object.entries(
	ORGANIZATION_ROLES
).flatMap(([name, role]) =>
	isStaticOrganizationRole(name)
		? [
				{
					id: name,
					name: ORGANIZATION_ROLE_LABEL[name],
					scopes: permissionScopes(role.statements),
					custom: null,
				},
			]
		: []
);

export class RolesPage {
	readonly #auth = getAuth();
	readonly #permission = getOrganizationPermission();
	readonly #organizationId = $derived(this.#auth.activeOrganizationId ?? '');
	readonly #createRole = createMutation(() =>
		createRoleMutationOptions(this.#organizationId)
	);
	readonly #updateRole = createMutation(() =>
		updateRoleMutationOptions(this.#organizationId)
	);

	readonly rolesQuery = createQuery(() => ({
		...organizationRolesQueryOptions(this.#organizationId),
		enabled: this.#auth.activeOrganizationId !== null,
	}));
	readonly deleteRoleMutation = createMutation(() =>
		deleteRoleMutationOptions(this.#organizationId)
	);

	readonly canUpdate = $derived(this.#permission.can({ ac: ['update'] }));
	readonly canDelete = $derived(this.#permission.can({ ac: ['delete'] }));
	readonly #canCreate = $derived(this.#permission.can({ ac: ['create'] }));
	readonly customRoles = $derived(this.rolesQuery.data ?? []);
	readonly roles: readonly RoleRow[] = $derived(
		this.rolesQuery.isPending
			? []
			: [
					...this.customRoles.map((role) => ({
						id: role.id,
						name: role.role,
						scopes: permissionScopes(role.permission),
						custom: role,
					})),
					...BUILT_IN_ROLES,
				]
	);
	readonly panel = new OpenRowParam(
		() => this.roles,
		({ id }) => id
	);
	readonly #createDisabledReason = $derived.by(() => {
		if (!this.#canCreate) return NO_ROLE_PERMISSION_REASON;
		if (this.customRoles.length >= ORGANIZATION_CUSTOM_ROLE_LIMIT) {
			return ROLE_LIMIT_REASON;
		}
		return undefined;
	});
	readonly create: ResourceCreateAction = $derived({
		label: 'Create role',
		disabled: this.#createDisabledReason !== undefined,
		disabledReason: this.#createDisabledReason,
		onSelect: () => this.openEditor(null),
	});

	rowActions = ({ custom }: RoleRow): ResourceRowAction[] =>
		custom
			? [
					{
						icon: Pencil,
						label: 'Edit',
						visible: this.canUpdate,
						onSelect: () => this.openEditor(custom),
					},
					{
						icon: Trash,
						label: 'Delete',
						destructive: true,
						visible: this.canDelete,
						onSelect: () => this.requestDelete(custom),
					},
				]
			: [];

	openEditor = (role: OrganizationCustomRole | null): void => {
		void modals.open(
			CustomRoleModal,
			{
				role,
				onSubmit: (input: CustomRoleInput) =>
					role
						? this.#updateRole.mutateAsync({ ...input, role })
						: this.#createRole.mutateAsync(input),
			},
			EDITOR_OPTIONS
		);
	};

	requestDelete = (role: OrganizationCustomRole): void => {
		void confirm({
			...deleteRoleCopy(role),
			tone: ConfirmTone.Danger,
			action: () => this.deleteRoleMutation.mutateAsync(role),
		});
	};
}
