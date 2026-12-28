// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package text

import (
	"fmt"

	"github.com/snapflowio/common-go/pkg/elevation"
)

func HelpPayout() Help {
	return Help{
		Use:   "payout",
		Short: "Approve where this machine's earnings are paid out, or export the withdrawal call",
		Long: `Snapflow posts this machine's earnings to its payouts contract, where each posting
stays locked for 48 hours and is then paid to the payout address its host key
registered on-chain. Snapflow withdraws unlocked earnings to that address every
day once they reach the payout minimum, at its own gas. To be paid sooner, use
Withdraw on the dashboard's Earnings page.

The machine pins the organization's payout wallet the first time it sees one
and registers exactly that wallet. If the wallet later changes in the dashboard,
the machine registers it only after it is accepted here, and the change waits
out the contract's payout change delay, during which the current payout wallet
can cancel it. A compromised dashboard account or control plane therefore
cannot redirect earnings.`,
	}
}

func HelpPayoutAccept() Help {
	return Help{
		Use:   "accept <address>",
		Short: "Pin a new payout wallet after changing it in the dashboard",
		Long: `Accept pins the given wallet as this machine's payout wallet. Once the dashboard's
payout wallet matches it, the machine schedules the change on-chain; it takes
effect after the payouts contract's change delay unless the current payout wallet
cancels it. Check the address against the wallet you control before accepting it.`,
		Example: `  ` + elevation.CommandPrefix + `snapflow payout accept 0x1234...abcd`,
	}
}

func HelpPayoutContract() Help {
	return Help{
		Use:   "contract <chain-id> <contract>",
		Short: "Pin a new payouts contract after Snapflow announced it",
		Long: `This machine trusts only the payouts contract it pinned the first time it saw one:
the chain id and contract address its earnings and payout signatures are bound
to. If Snapflow moves to another payouts contract, the machine stops accepting
settlement documents, and pauses its work once its earnings go unchecked, until
the new contract is pinned here. A compromised control plane therefore cannot
switch it to a contract nobody announced. Check the chain id and address against
Snapflow's announcement.`,
		Example: `  ` + elevation.CommandPrefix + `snapflow payout contract 8453 0x1234...abcd`,
	}
}

func HelpPayoutExport() Help {
	return Help{
		Use:   "export",
		Short: "Write the call that pays out this machine's unlocked earnings from any wallet",
		Long: `Export writes, as JSON, the payouts contract call that pays the host key's
unlocked earnings to its pinned payout address. It names the chain id and the
contract. Anyone may submit it, so any wallet with gas can pay the earnings out
when Snapflow is unreachable, and the contract pays only the pinned payout address.`,
		Example: `  ` + elevation.CommandPrefix + `snapflow payout export > withdraw-call.json`,
	}
}

func PayoutAcceptConfirm(address string) string {
	return "Pay this machine's earnings out to " + address + "? Check it matches a wallet you control. Continue?"
}

func PayoutAccepted(address string) string {
	return "Pinned " + address + " as this machine's payout wallet; once the dashboard's payout wallet matches it, " +
		"the machine registers it on-chain; the first wallet takes effect at once, a later change after the payouts contract's change delay"
}

func PayoutsContractConfirm(chainID int64, contract string) string {
	return fmt.Sprintf("Trust payouts contract %s on chain %d for this machine's earnings? "+
		"Check it matches Snapflow's announcement. Continue?", contract, chainID)
}

func PayoutsContractAccepted(chainID int64, contract string) string {
	return fmt.Sprintf("Pinned payouts contract %s on chain %d; the machine accepts settlement documents for it from the next one",
		contract, chainID)
}
