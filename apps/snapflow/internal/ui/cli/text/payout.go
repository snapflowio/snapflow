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
		Short: "Approve the wallet this machine's earnings are paid out to, or export them",
		Long: `The escrow pays this machine's earnings only to the payout address its host key
registered on-chain. The machine pins the organization's payout wallet the
first time it sees one and registers exactly that wallet. If the wallet later
changes in the dashboard, the machine registers it only after it is accepted
here, and the change waits out the escrow's payout change delay, during which
the current payout wallet can cancel it. A compromised dashboard account or
control plane therefore cannot redirect earnings.`,
	}
}

func HelpPayoutAccept() Help {
	return Help{
		Use:   "accept <address>",
		Short: "Pin a new payout wallet after changing it in the dashboard",
		Long: `Accept pins the given wallet as this machine's payout wallet. Once the dashboard's
payout wallet matches it, the machine schedules the change on-chain; it takes
effect after the escrow's payout change delay unless the current payout wallet
cancels it. Check the address against the wallet you control before accepting it.`,
		Example: `  sudo snapflow payout accept 0x1234...abcd`,
	}
}

func HelpPayoutExport() Help {
	return Help{
		Use:   "export",
		Short: "Write the calls that claim and pay out this machine's earnings from any wallet",
		Long: `Export writes, as JSON, the escrow calls that claim every voucher this machine
accepted and pay the host key's escrow balance to its registered payout address.
Each call names its chain id and escrow, and vouchers kept for an earlier escrow
or host key are included. Anyone may submit them, so any wallet with gas can settle the earnings when
Snapflow is unreachable and the host key holds no ETH. Claims already made pay
nothing again, and the escrow pays only the registered payout address.`,
		Example: `  sudo snapflow payout export > payout-calls.json`,
	}
}

func PayoutAcceptConfirm(address string) string {
	return "Pay this machine's earnings out to " + address + "? Check it matches a wallet you control. Continue?"
}

func PayoutAccepted(address string) string {
	return "Pinned " + address + " as this machine's payout wallet; once the dashboard's payout wallet matches it, " +
		"the machine schedules it on-chain and it takes effect after the escrow's payout change delay"
}
