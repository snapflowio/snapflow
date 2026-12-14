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
	"time"

	"github.com/ethereum/go-ethereum/common"
)

const payoutAddressSingletonID = 1

type PayoutAddress struct {
	Pinned   common.Address  `json:"pinned"`
	Offered  *common.Address `json:"offered,omitempty"`
	Proposed *common.Address `json:"proposed,omitempty"`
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

func InspectPayoutAddress(ctx context.Context, stateDirectory string) (payouts *PayoutAddress, err error) {
	err = inspectState(ctx, stateDirectory, func(database *Database) error {
		payouts, err = database.LoadPayoutAddress(ctx)
		return err
	})
	return payouts, err
}

func PinPayoutAddress(
	ctx context.Context,
	stateDirectory string,
	update func(current *PayoutAddress) (*PayoutAddress, error),
) error {
	return updateState(ctx, stateDirectory, func(database *Database) error {
		return database.UpdatePayoutAddress(ctx, update)
	})
}

func (database *Database) LoadPayoutAddress(ctx context.Context) (*PayoutAddress, error) {
	return loadPayoutAddress(ctx, database.sql)
}

func (database *Database) UpdatePayoutAddress(
	ctx context.Context,
	update func(current *PayoutAddress) (*PayoutAddress, error),
) error {
	return database.inTransaction(ctx, "update of the pinned payout address", func(transaction *sql.Tx) error {
		current, err := loadPayoutAddress(ctx, transaction)
		if err != nil {
			return err
		}
		next, err := update(current)
		if err != nil || next == nil {
			return err
		}
		return savePayoutAddress(ctx, transaction, *next)
	})
}

func loadPayoutAddress(ctx context.Context, querier rowQuerier) (*PayoutAddress, error) {
	var (
		pinned   string
		offered  sql.NullString
		proposed sql.NullString
	)
	err := querier.QueryRowContext(
		ctx, "SELECT pinned, offered, proposed FROM machine_payout_address WHERE singleton_id = ?", payoutAddressSingletonID,
	).Scan(&pinned, &offered, &proposed)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("load the pinned payout address: %w", err)
	}
	return &PayoutAddress{
		Pinned: common.HexToAddress(pinned), Offered: optionalAddress(offered), Proposed: optionalAddress(proposed),
	}, nil
}

func savePayoutAddress(ctx context.Context, transaction *sql.Tx, payouts PayoutAddress) error {
	if payouts.Pinned == (common.Address{}) {
		return errors.New("save the pinned payout address: the pinned address is the zero address")
	}
	if _, err := transaction.ExecContext(ctx, `
		INSERT INTO machine_payout_address (singleton_id, pinned, offered, proposed, updated_at) VALUES (?, ?, ?, ?, ?)
		ON CONFLICT(singleton_id) DO UPDATE SET
			pinned = excluded.pinned, offered = excluded.offered, proposed = excluded.proposed, updated_at = excluded.updated_at
	`, payoutAddressSingletonID, payouts.Pinned.Hex(), addressText(payouts.Offered), addressText(payouts.Proposed),
		time.Now().UnixMilli(),
	); err != nil {
		return fmt.Errorf("save the pinned payout address: %w", err)
	}
	return nil
}

func optionalAddress(value sql.NullString) *common.Address {
	if !value.Valid {
		return nil
	}
	address := common.HexToAddress(value.String)
	return &address
}

func addressText(address *common.Address) sql.NullString {
	if address == nil {
		return sql.NullString{}
	}
	return sql.NullString{String: address.Hex(), Valid: true}
}
