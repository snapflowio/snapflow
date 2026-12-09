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
)

type Inspection struct {
	Registered     bool
	APIURL         string
	MachineID      string
	OrganizationID string
	HostAddress    string
}

func Inspect(ctx context.Context, stateDirectory string) (inspection Inspection, err error) {
	err = inspectState(ctx, stateDirectory, func(database *Database) error {
		scanErr := database.sql.QueryRowContext(ctx, `
			SELECT api_url, machine_id, organization_id, host_address
			FROM machine_identity WHERE singleton_id = 1
		`).Scan(&inspection.APIURL, &inspection.MachineID, &inspection.OrganizationID, &inspection.HostAddress)
		if errors.Is(scanErr, sql.ErrNoRows) {
			return ErrNotRegistered
		}
		if scanErr != nil {
			return fmt.Errorf("inspect machine registration: %w", scanErr)
		}
		return nil
	})
	if errors.Is(err, ErrNotRegistered) {
		return Inspection{}, ErrNotRegistered
	}
	if err != nil {
		return Inspection{}, err
	}
	inspection.Registered = true
	return inspection, nil
}
