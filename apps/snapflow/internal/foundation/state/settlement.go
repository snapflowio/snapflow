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
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const settlementDocumentSingletonID = 1

type SettlementSnapshot struct {
	Document   apiclient.MachineSettlementDocument
	ReceivedAt time.Time
}

type PaymentHold struct {
	HeldAt time.Time `json:"heldAt"`
	Reason string    `json:"reason"`
	Detail string    `json:"detail"`
}

type WorkloadPaymentHold struct {
	WorkloadID string `json:"workloadId"`
	PaymentHold
}

func (database *Database) SaveSettlementSnapshot(ctx context.Context, snapshot SettlementSnapshot) error {
	if snapshot.ReceivedAt.IsZero() {
		return errors.New("the settlement document requires the time it was received")
	}
	encoded, err := json.Marshal(snapshot.Document)
	if err != nil {
		return fmt.Errorf("encode the settlement document: %w", err)
	}
	if _, err := database.sql.ExecContext(ctx, `
		INSERT INTO machine_settlement_document (singleton_id, document, received_at) VALUES (?, ?, ?)
		ON CONFLICT(singleton_id) DO UPDATE SET document = excluded.document, received_at = excluded.received_at
	`, settlementDocumentSingletonID, string(encoded), snapshot.ReceivedAt.UnixMilli()); err != nil {
		return fmt.Errorf("save the settlement document: %w", err)
	}
	return nil
}

func (database *Database) LoadSettlementSnapshot(ctx context.Context) (*SettlementSnapshot, error) {
	var (
		encoded    string
		receivedAt int64
	)
	err := database.sql.QueryRowContext(ctx,
		"SELECT document, received_at FROM machine_settlement_document WHERE singleton_id = ?",
		settlementDocumentSingletonID,
	).Scan(&encoded, &receivedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("load the settlement document: %w", err)
	}
	snapshot := SettlementSnapshot{ReceivedAt: time.UnixMilli(receivedAt)}
	if err := json.Unmarshal([]byte(encoded), &snapshot.Document); err != nil {
		return nil, fmt.Errorf("decode the settlement document: %w", err)
	}
	return &snapshot, nil
}

func InspectSettlementSnapshot(ctx context.Context, stateDirectory string) (snapshot *SettlementSnapshot, err error) {
	err = inspectState(ctx, stateDirectory, func(database *Database) error {
		snapshot, err = database.LoadSettlementSnapshot(ctx)
		return err
	})
	return snapshot, err
}

func (database *Database) SetPaymentHold(ctx context.Context, workloadID string, hold PaymentHold) error {
	var err error
	if hold.HeldAt.IsZero() {
		_, err = database.sql.ExecContext(ctx, "DELETE FROM machine_payment_hold WHERE workload_id = ?", workloadID)
	} else {
		_, err = database.sql.ExecContext(ctx, `
			INSERT INTO machine_payment_hold (workload_id, held_at, reason, detail) VALUES (?, ?, ?, ?)
			ON CONFLICT(workload_id) DO UPDATE SET
				held_at = excluded.held_at, reason = excluded.reason, detail = excluded.detail
		`, workloadID, hold.HeldAt.UnixMilli(), hold.Reason, hold.Detail)
	}
	if err != nil {
		return fmt.Errorf("set the payment hold of workload %s: %w", workloadID, err)
	}
	return nil
}

func (database *Database) LoadPaymentHolds(ctx context.Context) ([]WorkloadPaymentHold, error) {
	holds, err := queryAll(ctx, database, "payment holds",
		"SELECT workload_id, held_at, reason, detail FROM machine_payment_hold ORDER BY workload_id", scanPaymentHold)
	if err != nil {
		return nil, err
	}
	if holds == nil {
		holds = []WorkloadPaymentHold{}
	}
	return holds, nil
}

func InspectPaymentHolds(ctx context.Context, stateDirectory string) (holds []WorkloadPaymentHold, err error) {
	err = inspectState(ctx, stateDirectory, func(database *Database) error {
		holds, err = database.LoadPaymentHolds(ctx)
		return err
	})
	return holds, err
}

func scanPaymentHold(rows *sql.Rows) (WorkloadPaymentHold, error) {
	var (
		hold   WorkloadPaymentHold
		heldAt int64
	)
	if err := rows.Scan(&hold.WorkloadID, &heldAt, &hold.Reason, &hold.Detail); err != nil {
		return WorkloadPaymentHold{}, fmt.Errorf("read payment hold: %w", err)
	}
	hold.HeldAt = time.UnixMilli(heldAt)
	return hold, nil
}
