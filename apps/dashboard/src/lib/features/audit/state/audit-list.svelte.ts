/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { AuditLog } from '@snapflow/api-client';
import { AuditOrigin } from '@snapflow/schemas/audit/enums/audit-origin.enum';
import {
	createInfiniteQuery,
	createQuery,
	keepPreviousData,
} from '@tanstack/svelte-query';
import { auditLogsInfiniteQueryOptions } from '#lib/api/audit.ts';
import {
	cursorPageItems,
	cursorPages,
} from '#lib/api/client/cursor-pagination.ts';
import { apiKeysQueryOptions } from '#lib/api/organizations/api-keys.ts';
import { membersQueryOptions } from '#lib/api/organizations/members.ts';
import type { ResourceQuickFilterField } from '#lib/components/resource/filter/resource-filter-panel.svelte';
import type { ResourceFilterTag } from '#lib/components/resource/resource-options.ts';
import type { ResourceRefreshInterval } from '#lib/components/resource/resource-refresh.ts';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import {
	AUDIT_CATEGORIES,
	AUDIT_CATEGORY_LABEL,
	AUDIT_ORIGIN_LABEL,
	type AuditCategory,
	auditCategoryTargets,
	auditUserLabel,
} from '#lib/features/audit/lib/audit-event.ts';
import {
	AUDIT_EVENT_PARAM,
	auditSearchSchema,
} from '#lib/features/audit/lib/audit-list.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { formatDate } from '#lib/utils/format.ts';

const FILTER_FIELD = {
	ACTOR: 'Actor',
	API_KEY: 'API key',
	CATEGORY: 'Resource',
	VIA: 'Via',
	DATE: 'Date',
} as const;
const DATE_RANGE_SEPARATOR = ' – ';
const OPEN_RANGE = '…';
const SINGLE_PAGE = 1;
const AUTO_REFRESH_PAUSED_REASON =
	'Auto-refresh is paused while older events are loaded. Reload to resume.';

const CATEGORY_OPTIONS: readonly ChipOption<AuditCategory>[] =
	AUDIT_CATEGORIES.map((category) => ({
		value: category,
		label: AUDIT_CATEGORY_LABEL[category],
	}));

const VIA_OPTIONS: readonly ChipOption<AuditOrigin>[] = Object.values(
	AuditOrigin
).map((origin) => ({ value: origin, label: AUDIT_ORIGIN_LABEL[origin] }));

export class AuditList {
	readonly #auth = getAuth();
	readonly #params = new SearchParams(auditSearchSchema);

	readonly search = this.#params.text('search');
	refreshInterval = $state<ResourceRefreshInterval>(false);
	readonly from: string = $derived.by(() => this.#params.current.from);
	readonly to: string = $derived.by(() => this.#params.current.to);
	readonly actors: readonly string[] = $derived.by(
		() => this.#params.current.actor
	);
	readonly apiKeys: readonly string[] = $derived.by(
		() => this.#params.current.apiKey
	);
	readonly categories: readonly AuditCategory[] = $derived.by(
		() => this.#params.current.category
	);
	readonly vias: readonly AuditOrigin[] = $derived.by(
		() => this.#params.current.via
	);

	readonly auditQuery = createInfiniteQuery(() => ({
		...auditLogsInfiniteQueryOptions({
			from: this.from,
			to: this.to,
			actorIds: this.actors,
			credentialIds: this.apiKeys,
			targetTypes: auditCategoryTargets(this.categories),
			origins: this.vias,
			query: this.#params.current.search.trim(),
		}),
		...cursorPages,
		placeholderData: keepPreviousData,
		refetchInterval: (query) =>
			(query.state.data?.pages.length ?? 0) > SINGLE_PAGE
				? false
				: this.refreshInterval,
	}));

	readonly autoRefreshPausedReason: string | undefined = $derived.by(() =>
		this.refreshInterval !== false &&
		(this.auditQuery.data?.pages.length ?? 0) > SINGLE_PAGE
			? AUTO_REFRESH_PAUSED_REASON
			: undefined
	);

	readonly #membersQuery = createQuery(() =>
		membersQueryOptions(this.#auth.activeOrganizationId ?? '')
	);
	readonly #apiKeysQuery = createQuery(() => ({
		...apiKeysQueryOptions(this.#auth.activeOrganizationId ?? ''),
		enabled:
			this.apiKeys.length > 0 && this.#auth.activeOrganizationId !== null,
	}));
	readonly events: readonly AuditLog[] = $derived.by(() =>
		cursorPageItems(this.auditQuery.data)
	);
	readonly #actorOptions: readonly ChipOption[] = $derived.by(() => {
		const seen = new Map<string, string>();
		for (const member of this.#membersQuery.data ?? []) {
			seen.set(member.userId, member.user.name);
		}
		for (const event of this.events) {
			if (!seen.has(event.actorId)) {
				seen.set(event.actorId, auditUserLabel(event));
			}
		}
		for (const actor of this.actors) {
			if (!seen.has(actor)) seen.set(actor, actor);
		}
		return [...seen].map(([value, label]) => ({ value, label }));
	});
	readonly panel = new OpenRowParam(
		() => this.events,
		(event) => event.id,
		{ param: AUDIT_EVENT_PARAM }
	);
	readonly fieldFiltersActive: boolean = $derived.by(
		() =>
			this.actors.length +
				this.apiKeys.length +
				this.categories.length +
				this.vias.length >
			0
	);
	readonly filtered: boolean = $derived.by(() =>
		Boolean(
			this.search.value.trim() ||
				this.fieldFiltersActive ||
				this.from ||
				this.to
		)
	);

	readonly quickFields: readonly ResourceQuickFilterField[] = $derived.by(
		() => [
			{
				id: 'actor',
				label: FILTER_FIELD.ACTOR,
				options: this.#actorOptions,
				values: this.actors,
				onChange: (actor: string[]) => void this.#params.update({ actor }),
			},
			{
				id: 'category',
				label: FILTER_FIELD.CATEGORY,
				options: CATEGORY_OPTIONS,
				values: this.categories,
				onChange: (category: string[]) =>
					void this.#params.update({
						category: auditSearchSchema.shape.category.parse(category),
					}),
			},
			{
				id: 'via',
				label: FILTER_FIELD.VIA,
				options: VIA_OPTIONS,
				values: this.vias,
				onChange: (via: string[]) =>
					void this.#params.update({
						via: auditSearchSchema.shape.via.parse(via),
					}),
			},
		]
	);

	readonly filterTags: readonly ResourceFilterTag[] = $derived.by(() => {
		const tags: ResourceFilterTag[] = [];
		for (const actor of this.actors) {
			tags.push({
				field: FILTER_FIELD.ACTOR,
				value:
					this.#actorOptions.find((option) => option.value === actor)?.label ??
					actor,
				onRemove: () =>
					void this.#params.update({
						actor: this.actors.filter((value) => value !== actor),
					}),
			});
		}
		for (const apiKey of this.apiKeys) {
			tags.push({
				field: FILTER_FIELD.API_KEY,
				value:
					this.#apiKeysQuery.data?.find((key) => key.id === apiKey)?.name ??
					apiKey,
				onRemove: () =>
					void this.#params.update({
						apiKey: this.apiKeys.filter((value) => value !== apiKey),
					}),
			});
		}
		for (const category of this.categories) {
			tags.push({
				field: FILTER_FIELD.CATEGORY,
				value: AUDIT_CATEGORY_LABEL[category],
				onRemove: () =>
					void this.#params.update({
						category: this.categories.filter((value) => value !== category),
					}),
			});
		}
		for (const via of this.vias) {
			tags.push({
				field: FILTER_FIELD.VIA,
				value: AUDIT_ORIGIN_LABEL[via],
				onRemove: () =>
					void this.#params.update({
						via: this.vias.filter((value) => value !== via),
					}),
			});
		}
		if (this.from || this.to) {
			tags.push({
				field: FILTER_FIELD.DATE,
				value: [
					this.from ? formatDate(this.from) : OPEN_RANGE,
					this.to ? formatDate(this.to) : OPEN_RANGE,
				].join(DATE_RANGE_SEPARATOR),
				onRemove: this.clearRange,
			});
		}
		return tags;
	});

	setRefreshInterval = (interval: ResourceRefreshInterval): void => {
		this.refreshInterval = interval;
	};

	changeRange = (nextFrom: string, nextTo: string): void => {
		void this.#params.update({ from: nextFrom, to: nextTo });
	};

	clearRange = (): void => {
		this.changeRange('', '');
	};

	clearFilters = (): void => {
		void this.#params.update({
			search: '',
			actor: [],
			apiKey: [],
			category: [],
			via: [],
			from: '',
			to: '',
		});
	};

	refetch = (): void => {
		void this.auditQuery.refetch();
	};

	loadMore = (): void => {
		void this.auditQuery.fetchNextPage();
	};
}
