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
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/snapflowio/contracts-go/escrowhash"
	apiclient "github.com/snapflowio/snapflow/libs/api-client-go"
)

const registrationRetryInterval = 5 * time.Minute

var errNoPayoutNonce = errors.New("the API cannot read the host key's payout nonce while its chain is unreachable")

func (service *Service) registerPayout(
	ctx context.Context,
	document *apiclient.MachineSettlementDocument,
	payout common.Address,
) error {
	if latest := document.PayoutRegistration; latest != nil && registrationInFlight(latest.Status) {
		return nil
	}
	now := time.Now()
	if now.Before(service.settling.registerAt) {
		return nil
	}
	service.settling.registerAt = now.Add(registrationRetryInterval)
	request, err := service.registrationRequest(document, payout)
	if err != nil {
		return err
	}
	requestContext, cancel := context.WithTimeout(ctx, settleRequestTimeout)
	defer cancel()
	registration, err := registerPayout(requestContext, service.client, request)
	if err != nil {
		return err
	}
	service.log.InfoContext(ctx, "Handed the pinned payout wallet to Snapflow's relayer for on-chain registration",
		"registration_id", registration.Id, "payout", registration.PayoutAddress)
	return nil
}

func (service *Service) registrationRequest(
	document *apiclient.MachineSettlementDocument,
	payout common.Address,
) (apiclient.RegisterPayoutAddress, error) {
	if document.PayoutNonce == nil {
		return apiclient.RegisterPayoutAddress{}, errNoPayoutNonce
	}
	domain, err := decodeDomain(document.Domain)
	if err != nil {
		return apiclient.RegisterPayoutAddress{}, err
	}
	nonce, err := decodeUint("payout nonce", *document.PayoutNonce, uint256Bits)
	if err != nil {
		return apiclient.RegisterPayoutAddress{}, err
	}
	deadline, err := documentSignatureDeadline(document, service.chainNow())
	if err != nil {
		return apiclient.RegisterPayoutAddress{}, err
	}
	change := escrowhash.PayoutAddress{Host: service.host.Address(), Payout: payout, Nonce: nonce, Deadline: deadline}
	signature, err := signPayoutAddress(domain, service.host, change)
	if err != nil {
		return apiclient.RegisterPayoutAddress{}, err
	}
	return apiclient.RegisterPayoutAddress{
		PayoutAddress: payout.Hex(), Nonce: nonce.String(), Deadline: deadline.String(), Signature: hexutil.Encode(signature),
	}, nil
}

func registrationInFlight(status apiclient.HostPayoutRegistrationStatus) bool {
	return status == apiclient.HostPayoutRegistrationStatusQueued || status == apiclient.HostPayoutRegistrationStatusSent
}
