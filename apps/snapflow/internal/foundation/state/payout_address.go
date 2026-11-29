// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package state

import (
	"errors"
	"fmt"
	"path/filepath"

	"github.com/ethereum/go-ethereum/common"
	"github.com/gofrs/flock"
)

const (
	payoutAddressSchema   = "snapflow.payout-address.v1"
	payoutAddressFilename = "payout-address.json"
	payoutLockFilename    = "payout-address.lock"
	payoutAddressFileMode = 0o600
	maximumPayoutBytes    = 1024
)

type PayoutAddress struct {
	Pinned  common.Address  `json:"pinned"`
	Offered *common.Address `json:"offered,omitempty"`
}

type payoutAddressFile struct {
	Schema  string        `json:"schema"`
	Payouts PayoutAddress `json:"payouts"`
}

func ParsePayoutAddress(value string) (common.Address, error) {
	if !common.IsHexAddress(value) {
		return common.Address{}, fmt.Errorf("%q is not an Ethereum address", value)
	}
	address := common.HexToAddress(value)
	if address == (common.Address{}) {
		return common.Address{}, errors.New("the payout address cannot be the zero address")
	}
	return address, nil
}

func LoadPayoutAddress(stateDirectory string) (*PayoutAddress, error) {
	var stored payoutAddressFile
	found, err := ReadJSONFile(filepath.Join(stateDirectory, payoutAddressFilename), maximumPayoutBytes, &stored)
	if err != nil {
		return nil, fmt.Errorf("load the pinned payout address: %w", err)
	}
	if !found {
		return nil, nil
	}
	if stored.Schema != payoutAddressSchema {
		return nil, fmt.Errorf("load the pinned payout address: unknown schema %q", stored.Schema)
	}
	if stored.Payouts.Pinned == (common.Address{}) {
		return nil, errors.New("load the pinned payout address: the pinned address is the zero address")
	}
	return &stored.Payouts, nil
}

func UpdatePayoutAddress(stateDirectory string, update func(current *PayoutAddress) (*PayoutAddress, error)) (err error) {
	lock := flock.New(filepath.Join(stateDirectory, payoutLockFilename))
	if err := lock.Lock(); err != nil {
		return fmt.Errorf("lock the pinned payout address: %w", err)
	}
	defer func() {
		if unlockErr := lock.Unlock(); unlockErr != nil && err == nil {
			err = fmt.Errorf("unlock the pinned payout address: %w", unlockErr)
		}
	}()
	current, err := LoadPayoutAddress(stateDirectory)
	if err != nil {
		return err
	}
	next, err := update(current)
	if err != nil || next == nil {
		return err
	}
	return savePayoutAddress(stateDirectory, *next)
}

func savePayoutAddress(stateDirectory string, payouts PayoutAddress) error {
	if payouts.Pinned == (common.Address{}) {
		return errors.New("save the pinned payout address: the pinned address is the zero address")
	}
	err := WriteJSONFile(
		filepath.Join(stateDirectory, payoutAddressFilename),
		payoutAddressFile{Schema: payoutAddressSchema, Payouts: payouts},
		directoryMode, payoutAddressFileMode,
	)
	if err != nil {
		return fmt.Errorf("save the pinned payout address: %w", err)
	}
	return nil
}
