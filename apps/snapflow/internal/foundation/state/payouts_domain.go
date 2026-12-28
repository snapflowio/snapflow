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
	payoutsDomainSingletonID = 1
	chainIDBits              = 64
)

type PayoutsDomain struct {
	ChainID           int64          `json:"chainId"`
	VerifyingContract common.Address `json:"verifyingContract"`
}

type PayoutsDomainPin struct {
	Pinned  PayoutsDomain  `json:"pinned"`
	Offered *PayoutsDomain `json:"offered,omitempty"`
}

func ParsePayoutsDomain(chainID, contract string) (PayoutsDomain, error) {
	parsed, err := strconv.ParseInt(chainID, chainIDBase, chainIDBits)
	if err != nil {
		return PayoutsDomain{}, fmt.Errorf("%q is not a chain id: it must be a whole number", chainID)
	}
	if !common.IsHexAddress(contract) {
		return PayoutsDomain{}, fmt.Errorf("%q is not an Ethereum address", contract)
	}
	domain := PayoutsDomain{ChainID: parsed, VerifyingContract: common.HexToAddress(contract)}
	return domain, domain.Validate()
}

func (domain PayoutsDomain) Validate() error {
	if domain.ChainID <= 0 {
		return fmt.Errorf("the payouts chain id %d must be positive", domain.ChainID)
	}
	if domain.VerifyingContract == (common.Address{}) {
		return errors.New("the payouts contract cannot be the zero address")
	}
	return nil
}

func InspectPayoutsDomain(ctx context.Context, stateDirectory string) (pin *PayoutsDomainPin, err error) {
	err = inspectState(ctx, stateDirectory, func(database *Database) error {
		pin, err = database.LoadPayoutsDomain(ctx)
		return err
	})
	return pin, err
}

func PinPayoutsDomain(
	ctx context.Context,
	stateDirectory string,
	update func(current *PayoutsDomainPin) (*PayoutsDomainPin, error),
) error {
	return updateState(ctx, stateDirectory, func(database *Database) error {
		return database.UpdatePayoutsDomain(ctx, update)
	})
}

func (database *Database) LoadPayoutsDomain(ctx context.Context) (*PayoutsDomainPin, error) {
	return loadPayoutsDomain(ctx, database.sql)
}

func (database *Database) UpdatePayoutsDomain(
	ctx context.Context,
	update func(current *PayoutsDomainPin) (*PayoutsDomainPin, error),
) error {
	return database.inTransaction(ctx, "update of the pinned payouts contract", func(transaction *sql.Tx) error {
		current, err := loadPayoutsDomain(ctx, transaction)
		if err != nil {
			return err
		}
		next, err := update(current)
		if err != nil || next == nil {
			return err
		}
		return savePayoutsDomain(ctx, transaction, *next)
	})
}

func loadPayoutsDomain(ctx context.Context, querier rowQuerier) (*PayoutsDomainPin, error) {
	var (
		pin             PayoutsDomainPin
		pinnedContract  string
		offeredChainID  sql.NullInt64
		offeredContract sql.NullString
	)
	err := querier.QueryRowContext(ctx, `
		SELECT pinned_chain_id, pinned_contract, offered_chain_id, offered_contract
		FROM machine_payouts_domain WHERE singleton_id = ?
	`, payoutsDomainSingletonID).Scan(&pin.Pinned.ChainID, &pinnedContract, &offeredChainID, &offeredContract)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("load the pinned payouts contract: %w", err)
	}
	pin.Pinned.VerifyingContract = common.HexToAddress(pinnedContract)
	if offeredChainID.Valid {
		pin.Offered = &PayoutsDomain{ChainID: offeredChainID.Int64, VerifyingContract: common.HexToAddress(offeredContract.String)}
	}
	return &pin, nil
}

func savePayoutsDomain(ctx context.Context, transaction *sql.Tx, pin PayoutsDomainPin) error {
	if err := pin.Pinned.Validate(); err != nil {
		return fmt.Errorf("save the pinned payouts contract: %w", err)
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
		INSERT INTO machine_payouts_domain (
			singleton_id, pinned_chain_id, pinned_contract, offered_chain_id, offered_contract, updated_at
		) VALUES (?, ?, ?, ?, ?, ?)
		ON CONFLICT(singleton_id) DO UPDATE SET
			pinned_chain_id = excluded.pinned_chain_id,
			pinned_contract = excluded.pinned_contract,
			offered_chain_id = excluded.offered_chain_id,
			offered_contract = excluded.offered_contract,
			updated_at = excluded.updated_at
	`, payoutsDomainSingletonID, pin.Pinned.ChainID, pin.Pinned.VerifyingContract.Hex(), offeredChainID, offeredContract,
		time.Now().UnixMilli(),
	); err != nil {
		return fmt.Errorf("save the pinned payouts contract: %w", err)
	}
	return nil
}
