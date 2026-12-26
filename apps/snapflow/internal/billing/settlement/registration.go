// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"context"
	"errors"
	"fmt"
	"math/big"
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/snapflowio/contracts-go/payouts"
	"github.com/snapflowio/contracts-go/payoutshash"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	registrationRetryInterval = 5 * time.Minute
	payoutSignatureLifetime   = 10 * time.Minute
)

var errNoPayoutNonce = errors.New("the API cannot read the host key's payouts nonce while its chain is unreachable")

func (service *Service) registerPayout(ctx context.Context, current *acceptedDocument, payout common.Address) error {
	if latest := current.document.PayoutRegistration; latest != nil && registrationInFlight(latest.Status) {
		return nil
	}
	now := time.Now()
	if now.Before(service.registerAt) {
		return nil
	}
	service.registerAt = now.Add(registrationRetryInterval)
	request, err := service.registrationRequest(current, payout, now)
	if err != nil {
		return err
	}
	registration, err := registerPayout(ctx, service.client, request)
	if err != nil {
		return err
	}
	service.log.InfoContext(ctx, "Handed the pinned payout wallet to Snapflow's relayer for on-chain registration",
		"registration_id", registration.Id, "payout", registration.PayoutAddress)
	return nil
}

func (service *Service) registrationRequest(
	current *acceptedDocument,
	payout common.Address,
	now time.Time,
) (apiclient.RegisterPayoutAddress, error) {
	nonce, err := payoutsNonce(current.document)
	if err != nil {
		return apiclient.RegisterPayoutAddress{}, err
	}
	deadline := big.NewInt(now.Add(payoutSignatureLifetime).Unix())
	change := payouts.PayoutAddress{Host: service.host.Address(), Payout: payout, Nonce: nonce, Deadline: deadline}
	digest, err := payoutshash.PayoutAddressDigest(current.domain, change)
	if err != nil {
		return apiclient.RegisterPayoutAddress{}, err
	}
	signature, err := service.host.SignDigest(digest)
	if err != nil {
		return apiclient.RegisterPayoutAddress{}, fmt.Errorf("sign the payout address: %w", err)
	}
	return apiclient.RegisterPayoutAddress{
		PayoutAddress: payout.Hex(), Nonce: nonce.String(), Deadline: deadline.String(), Signature: hexutil.Encode(signature),
	}, nil
}

func payoutsNonce(document *apiclient.MachineSettlementDocument) (*big.Int, error) {
	if document.PayoutNonce == nil {
		return nil, errNoPayoutNonce
	}
	return decodeUint("payouts nonce", *document.PayoutNonce, uint256Bits)
}

func registrationInFlight(status apiclient.HostPayoutRegistrationStatus) bool {
	return status == apiclient.HostPayoutRegistrationStatusQueued || status == apiclient.HostPayoutRegistrationStatusSent
}
