<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const BRAND_MARK_SIZE = 48;
const TERMS_FAILED_MESSAGE = "Couldn't load the current Terms";
const FIRST_USE_TITLE = 'Review our Terms';
const UPDATE_TITLE = "We've updated our Terms";
</script>

<script lang="ts">
import {
	AcceptableLegalAcceptanceKind,
	ApiErrorCode,
	LegalDocumentKind,
} from '@snapflow/api-client';
import {
	createMutation,
	createQuery,
	type MutationCacheNotifyEvent,
	type QueryCacheNotifyEvent,
	useQueryClient,
} from '@tanstack/svelte-query';
import { watch } from 'runed';
import { type Snippet, tick } from 'svelte';
import {
	acceptTermsMutationOptions,
	isTermsAcceptanceRequired,
	legalAcceptancesQueryOptions,
} from '#lib/api/account/terms.ts';
import { signOutMutationOptions } from '#lib/api/auth/session.ts';
import { hasErrorCode } from '#lib/api/errors/api-error-details.ts';
import {
	getPublicConfig,
	getWebsiteLinks,
	legalDocument,
	publicConfigQueryOptions,
} from '#lib/api/public-config.ts';
import BrandMark from '#lib/components/brand/brand-mark.svelte';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import { focusMainContent } from '#lib/components/layouts/main-content.ts';
import LabeledCheckbox from '#lib/components/ui/checkbox/labeled-checkbox.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import AuthSubmitButton from '#lib/features/auth/components/sign-in/auth-submit-button.svelte';
import { AUTH_BUTTON_CLASS } from '#lib/features/auth/lib/sign-in/auth-form-styles.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import LegalLink from './legal-link.svelte';

interface TermsUpdateGateProps {
	children: Snippet;
}

let { children }: TermsUpdateGateProps = $props();

const queryClient = useQueryClient();
const auth = getAuth();
const { privacyHref } = getWebsiteLinks();
const config = createQuery(() => publicConfigQueryOptions());
const acceptances = createQuery(() => legalAcceptancesQueryOptions());
const accept = createMutation(() => acceptTermsMutationOptions());
const signingOut = createMutation(() => signOutMutationOptions());

let rejectedByApi = $state(false);
let termsLoaded = $state(false);
let agreed = $state(false);

const terms = $derived(
	legalDocument(config.data ?? getPublicConfig(), LegalDocumentKind.Terms)
		.current
);
const acceptance = $derived(
	acceptances.data?.find(
		(state) => state.kind === AcceptableLegalAcceptanceKind.Terms
	)
);
const outdated = $derived(acceptance !== undefined && !acceptance.upToDate);
const impersonating = $derived(Boolean(auth.session?.session.impersonatedBy));
const required = $derived(!impersonating && (outdated || rejectedByApi));
const busy = $derived(accept.isPending || signingOut.isPending);

function flagTermsError(
	event: QueryCacheNotifyEvent | MutationCacheNotifyEvent
): void {
	if (
		event.type === 'updated' &&
		event.action.type === 'error' &&
		isTermsAcceptanceRequired(event.action.error)
	) {
		rejectedByApi = true;
	}
}

$effect(() => {
	const unsubscribes = [
		queryClient.getQueryCache().subscribe(flagTermsError),
		queryClient.getMutationCache().subscribe(flagTermsError),
	];
	return () => {
		for (const unsubscribe of unsubscribes) unsubscribe();
	};
});

async function loadTerms(): Promise<void> {
	agreed = false;
	termsLoaded = false;
	const { isSuccess } = await config.refetch();
	termsLoaded = isSuccess;
}

async function returnToContent(): Promise<void> {
	await tick();
	focusMainContent();
}

watch(
	() => required,
	(needed, before) => {
		if (needed) void loadTerms();
		else if (before) void returnToContent();
	}
);

function agree(): void {
	if (!(agreed && termsLoaded)) return;
	accept.mutate(terms.version, {
		onSuccess: () => {
			rejectedByApi = false;
			agreed = false;
		},
		onError: (error) => {
			if (hasErrorCode(error, ApiErrorCode.LegalDocumentVersionNotOffered)) {
				void loadTerms();
			}
		},
	});
}

function focusHeading(heading: HTMLElement): void {
	heading.focus();
}
</script>

{#if required}
	<main
		class="flex min-h-dvh w-full flex-1 flex-col items-center justify-center bg-bg px-4 py-16"
	>
		<section
			aria-labelledby="terms-update-title"
			class="flex w-full max-w-md flex-col justify-between gap-8 rounded-3xl bg-surface-1 p-8 sm:p-12"
		>
			<div class="flex flex-col gap-y-4">
				<BrandMark size={BRAND_MARK_SIZE} />
				<div class="flex flex-col gap-4">
					<h1
						id="terms-update-title"
						tabindex="-1"
						class="font-heading font-title text-(--text-primary) text-2xl outline-none"
						{@attach focusHeading}
					>
						{acceptance?.version ? UPDATE_TITLE : FIRST_USE_TITLE}
					</h1>
					{#if termsLoaded}
						<ul
							class="flex list-disc flex-col gap-2 pl-5 text-(--text-muted) text-sm"
						>
							{#each terms.summary as point (point)}
								<li>{point}</li>
							{/each}
						</ul>
						<p class="text-pretty text-(--text-muted) text-sm">
							Read the full
							<LegalLink href={terms.url}>Terms of Service</LegalLink>
							and the
							<LegalLink href={privacyHref}>Privacy Policy</LegalLink>.
						</p>
					{:else}
						<QueryFeedbackState
							query={{
								isError: config.isError,
								isFetching: config.isFetching,
								refetch: loadTerms,
							}}
							errorMessage={TERMS_FAILED_MESSAGE}
						/>
					{/if}
				</div>
			</div>
			<div class="flex w-full flex-col gap-y-4">
				<LabeledCheckbox bind:checked={agreed} disabled={busy || !termsLoaded}>
					I agree to the Terms of Service
				</LabeledCheckbox>
				<AuthSubmitButton
					type="button"
					loading={accept.isPending}
					disabled={busy || !agreed}
					onclick={agree}
				>
					Continue
				</AuthSubmitButton>
				<Chip
					fullWidth
					variant="secondary"
					class={AUTH_BUTTON_CLASS}
					loading={signingOut.isPending}
					disabled={busy}
					onclick={() => signingOut.mutate()}
				>
					Sign out
				</Chip>
			</div>
		</section>
	</main>
{:else if acceptances.isFetched}
	{@render children()}
{/if}
