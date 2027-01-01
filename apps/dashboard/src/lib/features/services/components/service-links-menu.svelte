<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ChipMenu from '#lib/components/ui/chip/chip-menu.svelte';
import { domainUrl } from '#lib/features/domains/lib/domain-form.ts';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import { openNewTab } from '#lib/utils/open-new-tab.ts';
import SquareArrowOutUpRight from '~icons/keyline-icons/square-arrow-out-up-right-two-tone';

let { detail }: { detail: ServiceDetail } = $props();

const links = $derived(
	detail.domains
		.filter(({ enabled }) => enabled)
		.map((domain) => ({
			icon: SquareArrowOutUpRight,
			label: domain.host,
			onSelect: () => openNewTab(domainUrl(domain)),
		}))
);
</script>

<ChipMenu label="Links" actions={links} />
