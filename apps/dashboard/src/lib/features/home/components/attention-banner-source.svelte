<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import {
	PageBannerKind,
	usePageBanner,
} from '#lib/components/page-banner/page-banner-state.svelte.ts';
import { getAttention } from '#lib/features/home/state/attention.svelte.ts';

const attention = getAttention();

usePageBanner(() => {
	const [first, ...rest] = attention.global;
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
