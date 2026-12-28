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
	"slices"
	"strings"
)

const (
	listTablesQuery = "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite!_%' ESCAPE '!' ORDER BY name"
	identifierQuote = `"`
)

func (store *Store) Forget(ctx context.Context) error {
	stored, err := store.metadata(ctx)
	if errors.Is(err, ErrNotRegistered) {
		return nil
	}
	if err != nil {
		return err
	}
	if err := store.vault.Delete(ctx, stored.reference); err != nil {
		return fmt.Errorf("delete the machine keys: %w", err)
	}
	if _, err := store.database.sql.ExecContext(
		ctx, "DELETE FROM machine_identity WHERE singleton_id = ?", identitySingletonID,
	); err != nil {
		return fmt.Errorf("forget the machine identity: %w", err)
	}
	return nil
}

func (store *Store) ForgetWorkloads(ctx context.Context) error {
	return store.database.inTransaction(ctx, "forget the workloads of the revoked machine", func(tx *sql.Tx) error {
		tables, err := workloadTables(ctx, tx)
		if err != nil {
			return err
		}
		for _, table := range tables {
			if _, err := tx.ExecContext(ctx, "DELETE FROM "+quoteIdentifier(table)); err != nil {
				return fmt.Errorf("clear %s: %w", table, err)
			}
		}
		return nil
	})
}

func machineTables() []string {
	return []string{"machine_identity", "machine_payout_address", "machine_payouts_domain", "machine_traffic_month"}
}

func workloadTables(ctx context.Context, tx *sql.Tx) (tables []string, resultErr error) {
	rows, err := tx.QueryContext(ctx, listTablesQuery)
	if err != nil {
		return nil, fmt.Errorf("list the tables of the Snapflow database: %w", err)
	}
	defer func() {
		if err := rows.Close(); err != nil {
			resultErr = errors.Join(resultErr, fmt.Errorf("close the table list of the Snapflow database: %w", err))
		}
	}()
	kept := machineTables()
	for rows.Next() {
		var table string
		if err := rows.Scan(&table); err != nil {
			return nil, fmt.Errorf("read the tables of the Snapflow database: %w", err)
		}
		if !slices.Contains(kept, table) {
			tables = append(tables, table)
		}
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read the tables of the Snapflow database: %w", err)
	}
	return tables, nil
}

func quoteIdentifier(name string) string {
	return identifierQuote + strings.ReplaceAll(name, identifierQuote, identifierQuote+identifierQuote) + identifierQuote
}
