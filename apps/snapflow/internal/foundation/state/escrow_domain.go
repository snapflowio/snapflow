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
	"strconv"

	"github.com/ethereum/go-ethereum/common"
)

const (
	escrowDomainSchema       = "snapflow.escrow-domain.v1"
	escrowDomainFilename     = "escrow-domain.json"
	escrowDomainLockFilename = "escrow-domain.lock"
	escrowDomainSubject      = "escrow domain"
	maximumEscrowDomainBytes = 1024
	chainIDBits              = 64
)

type EscrowDomain struct {
	ChainID           int64          `json:"chainId"`
	VerifyingContract common.Address `json:"verifyingContract"`
}

type EscrowDomainPin struct {
	Pinned  EscrowDomain  `json:"pinned"`
	Offered *EscrowDomain `json:"offered,omitempty"`
}

type escrowDomainFile struct {
	Schema  string          `json:"schema"`
	Domains EscrowDomainPin `json:"domains"`
}

func ParseEscrowDomain(chainID, contract string) (EscrowDomain, error) {
	parsed, err := strconv.ParseInt(chainID, chainIDBase, chainIDBits)
	if err != nil {
		return EscrowDomain{}, fmt.Errorf("%q is not a chain id: %w", chainID, err)
	}
	if !common.IsHexAddress(contract) {
		return EscrowDomain{}, fmt.Errorf("%q is not an Ethereum address", contract)
	}
	domain := EscrowDomain{ChainID: parsed, VerifyingContract: common.HexToAddress(contract)}
	return domain, domain.Validate()
}

func (domain EscrowDomain) Validate() error {
	if domain.ChainID <= 0 {
		return fmt.Errorf("the escrow chain id %d must be positive", domain.ChainID)
	}
	if domain.VerifyingContract == (common.Address{}) {
		return errors.New("the escrow contract cannot be the zero address")
	}
	return nil
}

func LoadEscrowDomain(stateDirectory string) (*EscrowDomainPin, error) {
	var stored escrowDomainFile
	found, err := ReadJSONFile(filepath.Join(stateDirectory, escrowDomainFilename), maximumEscrowDomainBytes, &stored)
	if err != nil {
		return nil, fmt.Errorf("load the pinned escrow: %w", err)
	}
	if !found {
		return nil, nil
	}
	if stored.Schema != escrowDomainSchema {
		return nil, fmt.Errorf("load the pinned escrow: unknown schema %q", stored.Schema)
	}
	if err := stored.Domains.Pinned.Validate(); err != nil {
		return nil, fmt.Errorf("load the pinned escrow: %w", err)
	}
	return &stored.Domains, nil
}

func UpdateEscrowDomain(stateDirectory string, update func(current *EscrowDomainPin) (*EscrowDomainPin, error)) error {
	return withPinLock(stateDirectory, escrowDomainLockFilename, escrowDomainSubject, func() error {
		current, err := LoadEscrowDomain(stateDirectory)
		if err != nil {
			return err
		}
		next, err := update(current)
		if err != nil || next == nil {
			return err
		}
		if err := next.Pinned.Validate(); err != nil {
			return fmt.Errorf("save the pinned escrow: %w", err)
		}
		return saveEscrowDomain(stateDirectory, *next)
	})
}

func saveEscrowDomain(stateDirectory string, domains EscrowDomainPin) error {
	err := WriteJSONFile(
		filepath.Join(stateDirectory, escrowDomainFilename),
		escrowDomainFile{Schema: escrowDomainSchema, Domains: domains},
		directoryMode, pinFileMode,
	)
	if err != nil {
		return fmt.Errorf("save the pinned escrow: %w", err)
	}
	return nil
}
