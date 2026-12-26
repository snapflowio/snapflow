// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"errors"
	"fmt"
	"math/big"

	"github.com/ethereum/go-ethereum/common"
	"github.com/snapflowio/contracts-go/payouts"
	"github.com/snapflowio/contracts-go/payoutshash"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	decimalBase = 10
	uint128Bits = 128
	uint256Bits = 256
)

type earnings struct {
	accruedUnposted *big.Int
	held            *big.Int
	locked          *big.Int
	available       *big.Int
	postedTotal     *big.Int
	withdrawnTotal  *big.Int
}

func decodeEarnings(listed apiclient.MachineEarnings) (earnings, error) {
	var (
		decoded earnings
		err     error
	)
	if decoded.accruedUnposted, err = decodeAmount("unposted earnings", listed.AccruedUnpostedMicroUsd); err != nil {
		return earnings{}, err
	}
	if decoded.held, err = decodeAmount("held earnings", listed.HeldMicroUsd); err != nil {
		return earnings{}, err
	}
	if decoded.locked, err = decodeAmount("locked earnings", listed.LockedMicroUsd); err != nil {
		return earnings{}, err
	}
	if decoded.available, err = decodeAmount("available earnings", listed.AvailableMicroUsd); err != nil {
		return earnings{}, err
	}
	if decoded.postedTotal, err = decodeUint("posted total", listed.PostedTotalMicroUsd, uint256Bits); err != nil {
		return earnings{}, err
	}
	if decoded.withdrawnTotal, err = decodeUint("withdrawn total", listed.WithdrawnTotalMicroUsd, uint256Bits); err != nil {
		return earnings{}, err
	}
	return decoded, nil
}

func (amounts earnings) owed() *big.Int {
	owed := new(big.Int).Add(amounts.accruedUnposted, amounts.held)
	owed.Add(owed, amounts.locked)
	return owed.Add(owed, amounts.available)
}

func decodeDomain(domain apiclient.PayoutsDomain) (payoutshash.Domain, error) {
	if domain.Name != payoutshash.DomainName || domain.Version != payoutshash.DomainVersion {
		return payoutshash.Domain{}, fmt.Errorf("unexpected payouts domain %s version %s", domain.Name, domain.Version)
	}
	if domain.ChainId <= 0 {
		return payoutshash.Domain{}, fmt.Errorf("invalid payouts chain id %d", domain.ChainId)
	}
	contract, err := decodeAddress("verifying contract", domain.VerifyingContract)
	if err != nil {
		return payoutshash.Domain{}, err
	}
	return payoutshash.Domain{ChainID: big.NewInt(int64(domain.ChainId)), VerifyingContract: contract}, nil
}

func decodePayoutPin(listed apiclient.MachinePayoutPin) (payouts.PayoutPin, error) {
	var (
		pin payouts.PayoutPin
		err error
	)
	if pin.Current, err = decodeOptionalAddress("current payout", listed.Current); err != nil {
		return payouts.PayoutPin{}, err
	}
	if pin.Pending, err = decodeOptionalAddress("pending payout", listed.Pending); err != nil {
		return payouts.PayoutPin{}, err
	}
	if listed.EffectiveAt != nil {
		pin.EffectiveAt = uint64(listed.EffectiveAt.Unix())
	}
	if (pin.Pending == common.Address{}) != (pin.EffectiveAt == 0) {
		return payouts.PayoutPin{}, errors.New("the payout pin lists a pending change without its effective time")
	}
	return pin, nil
}

func decodePayout(value string) (common.Address, error) {
	payout, err := decodeAddress("payout", value)
	if err != nil {
		return common.Address{}, err
	}
	if payout == (common.Address{}) {
		return common.Address{}, errors.New("the payout wallet is the zero address")
	}
	return payout, nil
}

func decodeOptionalAddress(name string, value *string) (common.Address, error) {
	if value == nil {
		return common.Address{}, nil
	}
	return decodeAddress(name, *value)
}

func decodeAddress(name, value string) (common.Address, error) {
	if !common.IsHexAddress(value) {
		return common.Address{}, fmt.Errorf("invalid %s address %q", name, value)
	}
	return common.HexToAddress(value), nil
}

func decodeAmount(name, value string) (*big.Int, error) {
	return decodeUint(name, value, uint128Bits)
}

func decodeUint(name, value string, bits int) (*big.Int, error) {
	amount, valid := new(big.Int).SetString(value, decimalBase)
	if !valid || amount.Sign() < 0 || amount.BitLen() > bits {
		return nil, fmt.Errorf("invalid %s %q", name, value)
	}
	return amount, nil
}
