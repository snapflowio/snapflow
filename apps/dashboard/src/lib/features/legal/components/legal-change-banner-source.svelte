<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import {
	AcceptableLegalAcceptanceKind,
	type LegalAcceptanceState,
	LegalDocumentKind,
	type PublicLegalDocument,
	type PublicLegalDocumentVersion,
} from '@snapflow/api-client';
import { DISPLAY_LOCALE } from '#lib/utils/format.ts';

const ACCEPTANCE_KIND: Partial<
	Record<LegalDocumentKind, AcceptableLegalAcceptanceKind>
> = {
	[LegalDocumentKind.Terms]: AcceptableLegalAcceptanceKind.Terms,
	[LegalDocumentKind.HostTerms]: AcceptableLegalAcceptanceKind.HostTerms,
};

const HOST_ONLY_KINDS: ReadonlySet<LegalDocumentKind> = new Set([
	LegalDocumentKind.HostTerms,
]);

const DESCRIPTION = 'Read what changes before it takes effect.';
const ACTION_LABEL = 'Review';

const EFFECTIVE_DATE_FORMAT = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
	dateStyle: 'medium',
	timeZone: 'UTC',
});

function changeMessage(
	first: PublicLegalDocumentVersion,
	count: number
): string {
	const date = EFFECTIVE_DATE_FORMAT.format(new Date(first.effectiveAt));
	return count === 1
		? `${first.title}: new version from ${date}`
		: `${count} legal documents change from ${date}`;
}

function pendingFor(
	{ kind, upcoming }: PublicLegalDocument,
	states: readonly LegalAcceptanceState[]
): PublicLegalDocumentVersion | null {
	if (!upcoming) return null;
	const acceptanceKind = ACCEPTANCE_KIND[kind];
	const accepted = states.find((state) => state.kind === acceptanceKind);
	if (HOST_ONLY_KINDS.has(kind) && !accepted?.version) return null;
	if (accepted?.version && accepted.version >= upcoming.version) return null;
	return upcoming;
}
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { legalAcceptancesQueryOptions } from '#lib/api/account/terms.ts';
import {
	getPublicConfig,
	publicConfigQueryOptions,
} from '#lib/api/public-config.ts';
import {
	PageBannerKind,
	usePageBanner,
} from '#lib/components/page-banner/page-banner-state.svelte.ts';

const config = createQuery(() => publicConfigQueryOptions());
const acceptances = createQuery(() => legalAcceptancesQueryOptions());

const pending = $derived(
	(config.data ?? getPublicConfig()).legal.documents
		.flatMap((document) => {
			const upcoming = pendingFor(document, acceptances.data ?? []);
			return upcoming ? [upcoming] : [];
		})
		.toSorted((left, right) =>
			left.effectiveAt.localeCompare(right.effectiveAt)
		)
);

usePageBanner(() => {
	const [first] = pending;
	if (!first || acceptances.isPending) return null;
	return {
		kind: PageBannerKind.LegalChange,
		tone: 'info',
		message: changeMessage(first, pending.length),
		description: DESCRIPTION,
		action: { label: ACTION_LABEL, href: first.url },
	};
});
</script>
