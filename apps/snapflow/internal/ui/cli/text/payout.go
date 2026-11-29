// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package text

func HelpPayout() Help {
	return Help{
		Use:   "payout",
		Short: "Approve the wallet this machine's earnings are paid out to",
		Long: `This machine signs every payout of its earnings, and it signs payouts only to
the wallet pinned on the machine. The first payout pins the organization's
payout wallet. If the wallet later changes in the dashboard, payouts pause and
earnings stay in escrow until the wallet is accepted here, so a compromised
dashboard account or control plane cannot redirect them.`,
	}
}

func HelpPayoutAccept() Help {
	return Help{
		Use:   "accept <address>",
		Short: "Pin a new payout wallet after changing it in the dashboard",
		Long: `Accept pins the given wallet as this machine's payout wallet. Paused payouts
resume on the next settlement when the dashboard's payout wallet matches it.
Check the address against the wallet you control before accepting it.`,
		Example: `  sudo snapflow payout accept 0x1234...abcd`,
	}
}

func PayoutAcceptConfirm(address string) string {
	return "Pay this machine's earnings out to " + address + "? Check it matches a wallet you control. Continue?"
}

func PayoutAccepted(address string) string {
	return "Pinned " + address + " as this machine's payout wallet; payouts resume once the dashboard's payout wallet matches it"
}
