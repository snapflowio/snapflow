/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Domain } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	type DomainOwner,
	deleteDomainMutationOptions,
	generateServiceDomainMutationOptions,
	ownedDomainsQueryOptions,
	updateDomainMutationOptions,
	validateDomainMutationOptions,
} from '#lib/api/domains.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import DomainModal from '#lib/features/domains/components/domain-modal.svelte';
import { domainUrl, needsDns } from '#lib/features/domains/lib/domain-form.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { deleteRecordCopy } from '#lib/features/services/lib/forms/advanced-forms.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { openNewTab } from '#lib/utils/open-new-tab.ts';
import { matchesSearch } from '#lib/utils/text.ts';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Globe from '~icons/keyline-icons/globe-two-tone';
import Network from '~icons/keyline-icons/network-two-tone';
import Pen from '~icons/keyline-icons/pen-two-tone';
import RefreshCw from '~icons/keyline-icons/refresh-cw-two-tone';

const DOMAIN_PANEL_PARAM = 'domain';
const DOMAIN_NOUN = 'domain';
const MODAL_OPTIONS = { size: ModalSize.Lg } as const;

export class OwnedDomains {
	readonly #permission = getOrganizationPermission();
	readonly query;
	readonly generate;
	readonly update = createMutation(() => updateDomainMutationOptions());
	readonly validate = createMutation(() => validateDomainMutationOptions());
	readonly #removal = createMutation(() => deleteDomainMutationOptions());
	readonly #owner: () => DomainOwner;
	readonly #composeId: () => string | null;

	search = $state('');

	readonly canRead = $derived(this.#permission.can({ domains: ['read'] }));
	readonly canWrite = $derived(this.#permission.can({ domains: ['write'] }));
	readonly canDelete = $derived(this.#permission.can({ domains: ['delete'] }));
	readonly all: readonly Domain[] = $derived.by(() => this.query.data ?? []);
	readonly domains: readonly Domain[] = $derived.by(() =>
		this.all.filter(({ host }) => matchesSearch(this.search.trim(), [host]))
	);
	readonly panel: OpenRowParam<Domain> = new OpenRowParam(
		() => this.domains,
		(domain) => domain.id,
		{ param: DOMAIN_PANEL_PARAM }
	);

	constructor(
		owner: () => DomainOwner,
		composeId: () => string | null = () => null
	) {
		this.#owner = owner;
		this.#composeId = composeId;
		this.query = createQuery(() => ({
			...ownedDomainsQueryOptions(owner()),
			enabled: this.canRead,
		}));
		this.generate = createMutation(() =>
			generateServiceDomainMutationOptions(owner().id)
		);
	}

	add = (): void => void this.#open(null, '');

	addGenerated = (): void => {
		this.generate.mutate(undefined, {
			onSuccess: ({ host }) => void this.#open(null, host),
		});
	};

	edit = (domain: Domain): void => void this.#open(domain, '');

	confirmDelete = (domain: Domain): void => {
		void confirm({
			...deleteRecordCopy(
				DOMAIN_NOUN,
				domain.host,
				`It stops pointing to this ${this.#owner().kind}.`
			),
			tone: ConfirmTone.Danger,
			action: async () => {
				await this.#removal.mutateAsync(domain);
				if (this.panel.openId === domain.id) this.panel.close();
			},
		});
	};

	async #open(domain: Domain | null, host: string): Promise<void> {
		const created = await modals.open(
			DomainModal,
			{
				owner: this.#owner(),
				composeId: this.#composeId(),
				domain,
				host,
			},
			MODAL_OPTIONS
		);
		if (created && needsDns(created)) this.panel.open(created.id);
	}

	setEnabled = (domain: Domain, enabled: boolean): void =>
		this.update.mutate({ domain, body: { enabled } });

	validating = (domain: Domain): boolean =>
		this.validate.isPending && this.validate.variables?.id === domain.id;

	rowActions = (domain: Domain): ResourceRowAction[] => [
		{
			icon: Pen,
			label: `Edit ${domain.host}`,
			visible: this.canWrite,
			onSelect: () => this.edit(domain),
		},
		{
			icon: Bin2,
			label: `Delete ${domain.host}`,
			destructive: true,
			visible: this.canDelete,
			onSelect: () => this.confirmDelete(domain),
		},
	];

	menuActions = (domain: Domain): ResourceRowAction[] => [
		{
			icon: Globe,
			label: 'Open',
			onSelect: () => openNewTab(domainUrl(domain)),
		},
		{
			icon: RefreshCw,
			label: 'Validate DNS',
			visible: this.canWrite && needsDns(domain),
			onSelect: () => this.validate.mutate(domain),
		},
		{
			icon: Network,
			label: 'DNS records',
			visible: needsDns(domain),
			onSelect: () => this.panel.open(domain.id),
		},
	];
}
