<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { getWebsiteLinks } from '#lib/api/public-config.ts';
import LegalLink from './legal-link.svelte';

const { accessibilityHref, privacyHref, termsHref } = getWebsiteLinks();
</script>

<p
	class="flex flex-wrap justify-center gap-x-4 gap-y-1 text-(--text-secondary) text-sm leading-relaxed"
>
	<LegalLink href={termsHref}>Terms of Service</LegalLink>
	<LegalLink href={privacyHref}>Privacy Policy</LegalLink>
	<LegalLink href={accessibilityHref}>Accessibility</LegalLink>
</p>
