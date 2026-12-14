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

	"github.com/ethereum/go-ethereum/core/types"
)

const selfSettlementSingletonID = 1

func (database *Database) LoadSelfSettlement(ctx context.Context) (*types.Transaction, error) {
	var encoded []byte
	err := database.sql.QueryRowContext(
		ctx, "SELECT transaction_binary FROM machine_self_settlement WHERE singleton_id = ?", selfSettlementSingletonID,
	).Scan(&encoded)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("load the pending self-settlement transaction: %w", err)
	}
	transaction := new(types.Transaction)
	if err := transaction.UnmarshalBinary(encoded); err != nil {
		return nil, fmt.Errorf("decode the pending self-settlement transaction: %w", err)
	}
	return transaction, nil
}

func (database *Database) SaveSelfSettlement(ctx context.Context, transaction *types.Transaction) error {
	if transaction == nil {
		if _, err := database.sql.ExecContext(
			ctx, "DELETE FROM machine_self_settlement WHERE singleton_id = ?", selfSettlementSingletonID,
		); err != nil {
			return fmt.Errorf("clear the pending self-settlement transaction: %w", err)
		}
		return nil
	}
	encoded, err := transaction.MarshalBinary()
	if err != nil {
		return fmt.Errorf("encode the pending self-settlement transaction %s: %w", transaction.Hash().Hex(), err)
	}
	if _, err := database.sql.ExecContext(ctx, `
		INSERT INTO machine_self_settlement (singleton_id, transaction_binary, updated_at) VALUES (?, ?, ?)
		ON CONFLICT(singleton_id) DO UPDATE SET
			transaction_binary = excluded.transaction_binary, updated_at = excluded.updated_at
	`, selfSettlementSingletonID, encoded, time.Now().UnixMilli()); err != nil {
		return fmt.Errorf("save the pending self-settlement transaction %s: %w", transaction.Hash().Hex(), err)
	}
	return nil
}
