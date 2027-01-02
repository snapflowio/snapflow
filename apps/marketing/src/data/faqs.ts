/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import { PUBLIC_PRICING } from '@snapflow/schemas/billing/constants/public-pricing.constants';
import { formatPublicUsd } from '@snapflow/schemas/billing/utils/format-public-usd.util';

export const FAQS = [
	[
		'What is Snapflow?',
		'A platform for apps, databases and sandboxes built on a compute marketplace. Independent hosts rent out their machines, and you deploy to them from Git, a Docker image or the SDK.',
	],
	[
		'What can I deploy?',
		'Anything that runs in a container: apps from GitHub, GitLab, Gitea or Bitbucket, Docker images, Dockerfiles and Compose files. You can also start Postgres, MySQL, MariaDB, MongoDB, Redis and libSQL databases, more than 600 templates, and sandboxes through the SDK.',
	],
	[
		'How much does it cost?',
		`Every machine shows one Snapflow price per hour for the size you pick. You pay by the second in USDC while it runs and only for disk when stopped. Archived sandboxes pay storage at ${formatPublicUsd(PUBLIC_PRICING.STORAGE_USD_PER_GIB_MONTH)} per GiB-month. The price is the host's rate plus the Snapflow fee: ${PUBLIC_PRICING.FEE_PERCENT}%, or ${PUBLIC_PRICING.GPU_FEE_PERCENT}% for anything with a GPU. Traffic is included and there is no subscription.`,
	],
	[
		'Do I need crypto?',
		`You pay in USDC, a dollar-backed stablecoin. Send it on Base from an exchange or a wallet you already have. If Snapflow suspects fraud, it can suspend an account's payments once, for ${PUBLIC_PRICING.FRAUD_SUSPENSION_DAYS} days. It can also pause the escrow for up to ${PUBLIC_PRICING.ESCROW_MAX_CLAIMS_FREEZE_DAYS} days in an emergency.`,
	],
	[
		"Is my code safe on someone else's machine?",
		"Each workload runs in its own microVM, or in a gVisor container if you allow it, walled off from the host's system and network. Hosts can still technically reach what runs on their machine, so don't run anything that must stay secret from them.",
	],
	[
		'What if a machine goes offline?',
		'Your workload moves to another matching machine from its latest backup. If you picked the machine yourself, you choose whether to wait or move.',
	],
	[
		'How do hosts get paid?',
		`Hosts set their own CPU, memory and disk rates and a lower share of them for interruptible work, and Snapflow pays them those rates in USDC. Earnings are locked for ${PUBLIC_PRICING.SUPPLIER_EARNINGS_LOCK_HOURS} hours, then paid every day to a wallet only the host controls once they reach the payout minimum, currently ${formatPublicUsd(PUBLIC_PRICING.HOST_PAYOUT_MINIMUM_USD)}. Hosts can also withdraw them any time.`,
	],
	[
		'Can my machine be a host?',
		'Any Linux machine (x86_64 or arm64) or Windows 11 PC (x64, Windows is in beta) with virtualization turned on and a solid connection. Renting out NVIDIA GPUs is coming soon. Snapflow checks every machine before customers can rent it, and a Windows PC also has to pass an isolation check.',
	],
	[
		'Can I still use my machine?',
		'Yes. You choose how much of it to share and can pause new work whenever you need it back.',
	],
] as const;
