// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package qualification

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/workloads/jobs/canary"
	"github.com/snapflowio/snapflow/internal/workloads/reconcile"
	"github.com/snapflowio/snapflow/internal/workloads/vmruntime"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/tunnel-go/canonicaljson"
)

const (
	reasonPassed = "passed"
	reasonFailed = "failed"
)

type Runtime interface {
	Health(context.Context) []vmruntime.ServiceHealth
	Capabilities(context.Context) (vmruntime.Capabilities, error)
	VerifyConfinement(context.Context, string) error
	Inventory(context.Context) ([]microvm.Observation, error)
	canary.Runtime
}

type Config struct {
	Runtime           Runtime
	LocalRuntimes     *reconcile.LocalRuntimes
	Converger         canary.Converger
	Identity          *state.Identity
	SessionID         string
	SessionGeneration int
	ReleaseDigest     string
	WorkDirectory     string
	ProveIsolation    func(context.Context) (blockedBy string, err error)
	Logger            *slog.Logger
}

func Run(ctx context.Context, cfg Config, challenge Challenge) (*apiclient.MachineQualificationEvidenceEnvelope, error) {
	request := challenge.Request
	if err := validate(cfg, request, time.Now().UTC()); err != nil {
		return nil, err
	}
	digest, err := requestDigest(challenge.RawPayload)
	if err != nil {
		return nil, err
	}
	capabilities, err := cfg.Runtime.Capabilities(ctx)
	if err != nil {
		return nil, fmt.Errorf("inspect the machine environment: %w", err)
	}
	qualificationContext, cancel := context.WithTimeout(
		ctx,
		time.Duration(request.WorkLimits.MaximumDurationSeconds)*time.Second,
	)
	defer cancel()
	checks := make([]apiclient.MachineQualificationCheckResult, 0, len(request.RequestedCheckIds))
	metrics := make(map[string]int)
	for _, checkID := range request.RequestedCheckIds {
		startedAt := time.Now()
		checkErr := executeCheck(qualificationContext, cfg, request, checkID, metrics)
		if checkErr != nil {
			advice := guidance(checkID)
			cfg.Logger.ErrorContext(ctx, "Machine qualification check failed",
				slog.String("check_id", string(checkID)), slog.String("requirement", advice.requirement),
				slog.Any("error", checkErr), slog.String("fix", advice.fix),
				slog.String("challenge_id", request.ChallengeId.String()))
		}
		checks = append(checks, apiclient.MachineQualificationCheckResult{
			CheckId: string(checkID), Passed: checkErr == nil,
			DurationMs: int(time.Since(startedAt).Milliseconds()),
			ReasonCode: checkReason(checkErr),
		})
	}
	return sign(cfg, request, digest, capabilities.Hypervisor.Version, checks, metrics)
}

func sign(
	cfg Config,
	request *apiclient.MachineQualificationRequest,
	requestDigest string,
	hypervisorVersion string,
	checks []apiclient.MachineQualificationCheckResult,
	metrics map[string]int,
) (*apiclient.MachineQualificationEvidenceEnvelope, error) {
	payload := apiclient.MachineQualificationEvidencePayload{
		Audience: request.Audience, ChallengeId: request.ChallengeId, RequestDigest: requestDigest,
		MachineId: request.MachineId, SessionId: request.SessionId,
		SessionGeneration: request.SessionGeneration, MachineKeyId: request.MachineKeyId,
		Nonce: request.Nonce, InputFingerprint: request.InputFingerprint,
		IssuedAt: request.IssuedAt, CompletedAt: time.Now().UTC(),
		ReleaseDigest: cfg.ReleaseDigest, EnvironmentFingerprint: request.InputFingerprint,
		HypervisorVersion: &hypervisorVersion,
		CheckResults:      checks, Metrics: metrics,
	}
	canonical, err := canonicaljson.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("canonicalize machine qualification evidence: %w", err)
	}
	signature, err := cfg.Identity.SignPayload(canonical)
	if err != nil {
		return nil, fmt.Errorf("sign machine qualification evidence: %w", err)
	}
	return &apiclient.MachineQualificationEvidenceEnvelope{Payload: payload, Signature: signature}, nil
}

func checkReason(err error) string {
	if err == nil {
		return reasonPassed
	}
	if blocked, ok := errors.AsType[*isolationError](err); ok && blocked.blockedBy != "" {
		return blocked.blockedBy
	}
	return reasonFailed
}
