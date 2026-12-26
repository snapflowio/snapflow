// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package state

import (
	"context"
	"errors"
	"fmt"

	"github.com/snapflowio/snapflow/internal/foundation/state/vault"
)

func inspectState(ctx context.Context, stateDirectory string, work func(*Database) error) error {
	database, err := openDatabaseReadOnly(ctx, stateDirectory)
	return useDatabase(ctx, database, err, work)
}

func updateState(ctx context.Context, stateDirectory string, work func(*Database) error) error {
	database, err := OpenDatabase(ctx, stateDirectory)
	return useDatabase(ctx, database, err, work)
}

func useDatabase(ctx context.Context, database *Database, openErr error, work func(*Database) error) (resultErr error) {
	if openErr != nil {
		return fmt.Errorf("open Snapflow state: %w", openErr)
	}
	defer func() {
		if closeErr := database.Close(ctx); closeErr != nil {
			resultErr = errors.Join(resultErr, fmt.Errorf("close Snapflow state: %w", closeErr))
		}
	}()
	return work(database)
}

func LoadIdentity(ctx context.Context, stateDirectory string) (identity *Identity, err error) {
	err = inspectState(ctx, stateDirectory, func(database *Database) error {
		store, err := platformStore(database, stateDirectory)
		if err != nil {
			return err
		}
		if identity, err = store.Load(ctx); err != nil {
			return fmt.Errorf("load machine identity: %w", err)
		}
		return nil
	})
	return identity, err
}

func SaveIdentity(ctx context.Context, stateDirectory string, identity *Identity) error {
	return updateState(ctx, stateDirectory, func(database *Database) error {
		store, err := platformStore(database, stateDirectory)
		if err != nil {
			return err
		}
		if err := store.Save(ctx, identity); err != nil {
			return fmt.Errorf("save machine identity: %w", err)
		}
		return nil
	})
}

func platformStore(database *Database, stateDirectory string) (*Store, error) {
	keyVault, err := vault.NewPlatform(stateDirectory)
	if err != nil {
		return nil, fmt.Errorf("open machine key vault: %w", err)
	}
	return NewStore(StoreConfig{Database: database, Vault: keyVault}), nil
}
