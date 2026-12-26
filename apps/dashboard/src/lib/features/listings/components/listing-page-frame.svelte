<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Snippet } from 'svelte';
import ResourcePageFrame from '#lib/components/resource/resource-page-frame.svelte';
import {
	LISTING_PAGE_META,
	type ListingPage,
} from '#lib/features/listings/lib/listing-navigation.ts';
import { getListingDetail } from '#lib/features/listings/state/listing-detail.svelte.ts';

interface ListingPageFrameProps {
	page: ListingPage;
	children: Snippet;
}

let { page, children }: ListingPageFrameProps = $props();

const detail = getListingDetail();
const meta = $derived(LISTING_PAGE_META[page]);
</script>

<ResourcePageFrame
	label={meta.label}
	description={meta.description}
	name={detail.loaded.name}
	{children}
/>
