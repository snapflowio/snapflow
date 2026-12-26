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

	"github.com/google/uuid"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type WorkloadConvergence struct {
	WorkloadID             string
	AssignmentGeneration   int
	Materialized           bool
	ObservedSpecGeneration int
	SpecDigest             string
	FailureReason          string
	DaemonVersion          string
	Result                 *apiclient.ConvergenceResult
	PaymentHeld            bool
}

func (record WorkloadConvergence) validate() error {
	if err := uuid.Validate(record.WorkloadID); err != nil {
		return fmt.Errorf("workload convergence record requires a workload UUID: %w", err)
	}
	if record.AssignmentGeneration == 0 {
		return errors.New("workload convergence record requires an assignment generation")
	}
	return nil
}

func (database *Database) SaveWorkloadConvergence(ctx context.Context, record WorkloadConvergence) error {
	if err := record.validate(); err != nil {
		return err
	}
	var result sql.NullString
	if record.Result != nil {
		encoded, err := json.Marshal(record.Result)
		if err != nil {
			return fmt.Errorf("encode workload %s convergence result: %w", record.WorkloadID, err)
		}
		result = sql.NullString{String: string(encoded), Valid: true}
	}
	if _, err := database.sql.ExecContext(
		ctx, `
		INSERT INTO machine_workload_convergence (
			workload_id, assignment_generation, materialized, observed_spec_generation,
			spec_digest, failure_reason, daemon_version, result, payment_held, updated_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(workload_id) DO UPDATE SET
			assignment_generation = excluded.assignment_generation,
			materialized = excluded.materialized,
			observed_spec_generation = excluded.observed_spec_generation,
			spec_digest = excluded.spec_digest,
			failure_reason = excluded.failure_reason,
			daemon_version = excluded.daemon_version,
			result = excluded.result,
			payment_held = excluded.payment_held,
			updated_at = excluded.updated_at
	`,
		record.WorkloadID, int64(record.AssignmentGeneration), record.Materialized,
		int64(record.ObservedSpecGeneration), record.SpecDigest, record.FailureReason,
		record.DaemonVersion, result, record.PaymentHeld, time.Now().UTC().Format(time.RFC3339Nano),
	); err != nil {
		return fmt.Errorf("save workload %s convergence record: %w", record.WorkloadID, err)
	}
	return nil
}

func (database *Database) DeleteWorkloadConvergence(ctx context.Context, workloadID string) error {
	if _, err := database.sql.ExecContext(ctx, "DELETE FROM machine_workload_convergence WHERE workload_id = ?", workloadID); err != nil {
		return fmt.Errorf("delete workload %s convergence record: %w", workloadID, err)
	}
	return nil
}

func (database *Database) LoadWorkloadConvergences(ctx context.Context) ([]WorkloadConvergence, error) {
	return queryAll(ctx, database, "workload convergence records", `
		SELECT workload_id, assignment_generation, materialized, observed_spec_generation,
			spec_digest, failure_reason, daemon_version, result, payment_held
		FROM machine_workload_convergence ORDER BY workload_id
	`, scanWorkloadConvergence)
}

func scanWorkloadConvergence(rows *sql.Rows) (WorkloadConvergence, error) {
	var (
		record                 WorkloadConvergence
		assignmentGeneration   int64
		observedSpecGeneration int64
		result                 sql.NullString
	)
	if err := rows.Scan(
		&record.WorkloadID, &assignmentGeneration, &record.Materialized, &observedSpecGeneration,
		&record.SpecDigest, &record.FailureReason, &record.DaemonVersion, &result, &record.PaymentHeld,
	); err != nil {
		return WorkloadConvergence{}, fmt.Errorf("read workload convergence record: %w", err)
	}
	record.AssignmentGeneration = int(assignmentGeneration)
	record.ObservedSpecGeneration = int(observedSpecGeneration)
	if result.Valid {
		record.Result = &apiclient.ConvergenceResult{}
		if err := json.Unmarshal([]byte(result.String), record.Result); err != nil {
			return WorkloadConvergence{}, fmt.Errorf("decode workload %s convergence result: %w", record.WorkloadID, err)
		}
	}
	return record, nil
}
