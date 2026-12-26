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
	AttentionArea,
	type AttentionItem,
} from '#lib/features/home/lib/attention-item.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';

function listedOnPage(pathname: string, item: AttentionItem): boolean {
	return (
		pathname === resolvePath(Path.HOME) ||
		(pathname === resolvePath(Path.BILLING) &&
			item.area === AttentionArea.Billing)
	);
}
</script>

<script lang="ts">
import {
	PageBannerKind,
	usePageBanner,
} from '#lib/components/page-banner/page-banner-state.svelte.ts';
import { getAttention } from '#lib/features/home/state/attention.svelte.ts';
import { page } from '$app/state';

const attention = getAttention();

usePageBanner(() => {
	const [first, ...rest] = attention.global.filter(
		(item) => !listedOnPage(page.url.pathname, item)
	);
	if (!first) return null;
	return {
		kind: PageBannerKind.Attention,
		tone: first.tone,
		message: first.title,
		description: first.description,
		countdown: first.countdown,
		action: first.action,
		more: rest.length,
		urgent: attention.arrivedMidSession(first),
	};
});
</script>
