// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"fmt"
	"math/big"
	"time"

	"github.com/snapflowio/contracts-go/escrow"
	"github.com/snapflowio/contracts-go/escrowhash"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	minimumSignatureLifetime = 2 * time.Minute
	maximumSignatureLifetime = 24 * time.Hour
)

func signatureDeadline(from time.Time, lifetime, payoutChangeDelay time.Duration) (*big.Int, error) {
	if lifetime <= minimumSignatureLifetime || lifetime > maximumSignatureLifetime {
		return nil, fmt.Errorf("invalid signature lifetime %s; it must exceed %s and be at most %s",
			lifetime, minimumSignatureLifetime, maximumSignatureLifetime)
	}
	if lifetime >= payoutChangeDelay {
		return nil, fmt.Errorf("the signature lifetime %s must stay below the payout change delay %s", lifetime, payoutChangeDelay)
	}
	return big.NewInt(from.Add(lifetime).Unix()), nil
}

func documentSignatureDeadline(document *apiclient.MachineSettlementDocument, from time.Time) (*big.Int, error) {
	return signatureDeadline(from, seconds(document.Relayer.SignatureLifetimeSeconds),
		seconds(document.Windows.PayoutChangeDelaySeconds))
}

func seconds(value int) time.Duration {
	return time.Duration(value) * time.Second
}

func signHostWithdrawal(domain escrowhash.Domain, host *state.HostKey, withdrawal escrow.HostWithdrawal) ([]byte, error) {
	digest, err := escrowhash.HostWithdrawalDigest(domain, withdrawal)
	if err != nil {
		return nil, fmt.Errorf("digest the host withdrawal: %w", err)
	}
	return host.SignDigest(digest)
}

func signPayoutAddress(domain escrowhash.Domain, host *state.HostKey, change escrowhash.PayoutAddress) ([]byte, error) {
	digest, err := escrowhash.PayoutAddressDigest(domain, change)
	if err != nil {
		return nil, fmt.Errorf("digest the payout address: %w", err)
	}
	return host.SignDigest(digest)
}
