// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package state

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strconv"
	"time"

	"github.com/ethereum/go-ethereum/common"
)

const (
	escrowDomainSingletonID = 1
	chainIDBits             = 64
)

type EscrowDomain struct {
	ChainID           int64          `json:"chainId"`
	VerifyingContract common.Address `json:"verifyingContract"`
}

type EscrowDomainPin struct {
	Pinned  EscrowDomain  `json:"pinned"`
	Offered *EscrowDomain `json:"offered,omitempty"`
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

func InspectEscrowDomain(ctx context.Context, stateDirectory string) (pin *EscrowDomainPin, err error) {
	err = inspectState(ctx, stateDirectory, func(database *Database) error {
		pin, err = database.LoadEscrowDomain(ctx)
		return err
	})
	return pin, err
}

func PinEscrowDomain(
	ctx context.Context,
	stateDirectory string,
	update func(current *EscrowDomainPin) (*EscrowDomainPin, error),
) error {
	return updateState(ctx, stateDirectory, func(database *Database) error {
		return database.UpdateEscrowDomain(ctx, update)
	})
}

func (database *Database) LoadEscrowDomain(ctx context.Context) (*EscrowDomainPin, error) {
	return loadEscrowDomain(ctx, database.sql)
}

func (database *Database) UpdateEscrowDomain(
	ctx context.Context,
	update func(current *EscrowDomainPin) (*EscrowDomainPin, error),
) error {
	return database.inTransaction(ctx, "update of the pinned escrow", func(transaction *sql.Tx) error {
		current, err := loadEscrowDomain(ctx, transaction)
		if err != nil {
			return err
		}
		next, err := update(current)
		if err != nil || next == nil {
			return err
		}
		return saveEscrowDomain(ctx, transaction, *next)
	})
}

func loadEscrowDomain(ctx context.Context, querier rowQuerier) (*EscrowDomainPin, error) {
	var (
		pin             EscrowDomainPin
		pinnedContract  string
		offeredChainID  sql.NullInt64
		offeredContract sql.NullString
	)
	err := querier.QueryRowContext(ctx, `
		SELECT pinned_chain_id, pinned_contract, offered_chain_id, offered_contract
		FROM machine_escrow_domain WHERE singleton_id = ?
	`, escrowDomainSingletonID).Scan(&pin.Pinned.ChainID, &pinnedContract, &offeredChainID, &offeredContract)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("load the pinned escrow: %w", err)
	}
	pin.Pinned.VerifyingContract = common.HexToAddress(pinnedContract)
	if offeredChainID.Valid {
		pin.Offered = &EscrowDomain{ChainID: offeredChainID.Int64, VerifyingContract: common.HexToAddress(offeredContract.String)}
	}
	return &pin, nil
}

func saveEscrowDomain(ctx context.Context, transaction *sql.Tx, pin EscrowDomainPin) error {
	if err := pin.Pinned.Validate(); err != nil {
		return fmt.Errorf("save the pinned escrow: %w", err)
	}
	var (
		offeredChainID  sql.NullInt64
		offeredContract sql.NullString
	)
	if pin.Offered != nil {
		offeredChainID = sql.NullInt64{Int64: pin.Offered.ChainID, Valid: true}
		offeredContract = addressText(&pin.Offered.VerifyingContract)
	}
	if _, err := transaction.ExecContext(ctx, `
		INSERT INTO machine_escrow_domain (
			singleton_id, pinned_chain_id, pinned_contract, offered_chain_id, offered_contract, updated_at
		) VALUES (?, ?, ?, ?, ?, ?)
		ON CONFLICT(singleton_id) DO UPDATE SET
			pinned_chain_id = excluded.pinned_chain_id,
			pinned_contract = excluded.pinned_contract,
			offered_chain_id = excluded.offered_chain_id,
			offered_contract = excluded.offered_contract,
			updated_at = excluded.updated_at
	`, escrowDomainSingletonID, pin.Pinned.ChainID, pin.Pinned.VerifyingContract.Hex(), offeredChainID, offeredContract,
		time.Now().UnixMilli(),
	); err != nil {
		return fmt.Errorf("save the pinned escrow: %w", err)
	}
	return nil
}
