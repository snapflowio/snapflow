// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package text

import "fmt"

func HelpEscrow() Help {
	return Help{
		Use:   "escrow",
		Short: "Approve the escrow contract this machine settles its earnings with",
		Long: `This machine accepts vouchers only for the escrow it pinned the first time it
saw one: the chain id and contract address the vouchers are signed for. If
Snapflow moves to another escrow, for example on a chain change, the machine
stops accepting vouchers until the new escrow is accepted here, so a
compromised control plane cannot switch it to a contract nobody announced.`,
	}
}

func HelpEscrowAccept() Help {
	return Help{
		Use:   "accept <chain-id> <contract>",
		Short: "Pin a new escrow after Snapflow announced it",
		Long: `Accept pins the given escrow. The machine accepts vouchers for it from the next
settlement document on. Vouchers it holds for the old escrow stay stored with
that escrow until the old escrow shows them claimed or past their claim
deadline: the machine settles them on-chain itself when its chain RPC serves
the old escrow's chain, and ` + "`snapflow payout export`" + ` keeps writing the calls
that claim them. Check the chain id and address against Snapflow's
announcement.`,
		Example: `  sudo snapflow escrow accept 8453 0x1234...abcd`,
	}
}

func EscrowAcceptConfirm(chainID int64, contract string) string {
	return fmt.Sprintf("Settle this machine's earnings with escrow %s on chain %d? "+
		"Check it matches Snapflow's announcement. Continue?", contract, chainID)
}

func EscrowAccepted(chainID int64, contract string) string {
	return fmt.Sprintf("Pinned escrow %s on chain %d; the machine accepts its vouchers from the next settlement document",
		contract, chainID)
}
