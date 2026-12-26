// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package reconcile

import (
	"context"
	"errors"
	"fmt"
	"maps"
	"net/http"
	"strings"
	"time"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/workloads/vmruntime"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/snapflow/libs/api-client-go/apivalidation"
)

const (
	convergenceResultSchema = "ConvergenceResult"
	diagnosticProperty      = "diagnostic"
)

var (
	errSuperseded = errors.New("workload generation was superseded")
	errRetry      = errors.New("workload convergence must be retried")
)

type runtimeMissingError struct{}

func (runtimeMissingError) Error() string     { return "the workload runtime no longer exists" }
func (runtimeMissingError) ErrorCode() string { return workload.ErrorCodeRuntimeMissing }

type ConvergerConfig struct {
	RuntimeIdentity string
	ReleaseIdentity string
}

type ConvergerDependencies struct {
	Runtime Runtime
	Client  *control.Client
	Images  ImageSource
	Meter   UsageMeter
	Metrics *Metrics
}

type Converger struct {
	runtime         Runtime
	client          *control.Client
	images          ImageSource
	meter           UsageMeter
	metrics         *Metrics
	runtimeIdentity string
	releaseIdentity string
	diagnosticLimit int
}

func NewConverger(cfg ConvergerConfig, deps ConvergerDependencies) (*Converger, error) {
	if strings.TrimSpace(cfg.RuntimeIdentity) == "" || strings.TrimSpace(cfg.ReleaseIdentity) == "" {
		return nil, errors.New("converger runtime and release identities are required")
	}
	diagnosticLimit, err := apivalidation.MaximumLength(convergenceResultSchema, diagnosticProperty)
	if err != nil {
		return nil, err
	}
	return &Converger{
		runtime: deps.Runtime, client: deps.Client, images: deps.Images, meter: deps.Meter, metrics: deps.Metrics,
		runtimeIdentity: cfg.RuntimeIdentity, releaseIdentity: cfg.ReleaseIdentity, diagnosticLimit: diagnosticLimit,
	}, nil
}

type Target struct {
	Desired     *apiclient.DesiredWorkload
	Record      *state.WorkloadConvergence
	Local       *LocalWorkload
	PaymentHeld bool
}

type LocalWorkload struct {
	Env map[string]string
}

func (converger *Converger) Converge(ctx context.Context, target Target) (state.WorkloadConvergence, error) {
	run := converger.newRun(target)
	observation, err := converger.observe(ctx, run.assignment.WorkloadID)
	if err != nil {
		return state.WorkloadConvergence{}, fmt.Errorf("%w: inspect workload runtime: %w", errRetry, err)
	}
	actErr := run.act(ctx, observation)
	if errors.Is(actErr, errSuperseded) || errors.Is(actErr, errRetry) {
		return state.WorkloadConvergence{}, actErr
	}
	if ctx.Err() != nil {
		return state.WorkloadConvergence{}, errors.Join(actErr, ctx.Err())
	}
	return run.finish(actErr), nil
}

func (converger *Converger) observe(ctx context.Context, workloadID string) (*microvm.Observation, error) {
	observation, err := converger.runtime.Observe(ctx, workloadID)
	if errors.Is(err, microvm.ErrNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if !observation.ControlPlaneManaged {
		return nil, nil
	}
	return &observation, nil
}

type run struct {
	converger  *Converger
	desired    *apiclient.DesiredWorkload
	record     state.WorkloadConvergence
	local      *LocalWorkload
	held       bool
	assignment vmruntime.Assignment
	recovery   *apiclient.WorkloadRecovery
	startedAt  time.Time
	timings    map[string]float64
	prefetched *prefetchedSecrets
}

type prefetchedSecrets struct {
	secrets *apiclient.WorkloadSecrets
}

func (converger *Converger) newRun(target Target) *run {
	record := state.WorkloadConvergence{}
	if target.Record != nil {
		record = *target.Record
	}
	record.WorkloadID = target.Desired.WorkloadId.String()
	return &run{
		converger: converger, desired: target.Desired, record: record, local: target.Local, held: target.PaymentHeld,
		assignment: vmruntime.Assignment{
			WorkloadID: record.WorkloadID, Generation: target.Desired.AssignmentGeneration,
		},
		recovery:  pendingRecovery(target),
		startedAt: time.Now(),
		timings:   make(map[string]float64),
	}
}

func pendingRecovery(target Target) *apiclient.WorkloadRecovery {
	desired, record := target.Desired, target.Record
	if desired.Directives == nil {
		return nil
	}
	if record != nil && record.FailureReason == "" && !pending(*record, desired) {
		return nil
	}
	return desired.Directives.Recovery
}

func (run *run) step(operation string, action func() error) error {
	startedAt := time.Now()
	err := action()
	elapsed := time.Since(startedAt)
	run.timings[operation] = milliseconds(elapsed)
	run.converger.metrics.observe(operation, string(run.desired.Spec.Mode), elapsed, err)
	return err
}

func (run *run) secrets(ctx context.Context) (*apiclient.WorkloadSecrets, error) {
	if !run.desired.HasSecrets {
		return nil, nil
	}
	if run.local != nil {
		return &apiclient.WorkloadSecrets{
			WorkloadId: run.desired.WorkloadId, AssignmentGeneration: run.assignment.Generation,
			SpecGeneration: run.desired.SpecGeneration, Env: maps.Clone(run.local.Env), Managed: true,
		}, nil
	}
	secrets, err := fetchSecrets(ctx, run.converger.client, run.assignment, run.desired.SpecGeneration)
	switch {
	case err == nil:
		return secrets, nil
	case apierror.HasStatus(err, http.StatusConflict):
		return nil, fmt.Errorf("%w: %w", errSuperseded, err)
	case apierror.IsRetryable(err), apierror.HasStatus(err, http.StatusUnauthorized):
		return nil, fmt.Errorf("%w: %w", errRetry, err)
	default:
		return nil, err
	}
}

func (run *run) finish(err error) state.WorkloadConvergence {
	record := run.record
	record.AssignmentGeneration = run.assignment.Generation
	record.ObservedSpecGeneration = run.desired.SpecGeneration
	record.FailureReason = ""
	run.timings[workload.TimingTotal] = milliseconds(time.Since(run.startedAt))
	record.Result = run.converger.result(err, run.timings)
	var missing runtimeMissingError
	switch {
	case err == nil:
		record.SpecDigest = run.desired.SpecDigest
		record.PaymentHeld = run.held
	case errors.As(err, &missing):
		record.PaymentHeld = run.held
	default:
		record.FailureReason = workload.BoundedReason(err.Error(), workload.MaximumReasonLength)
	}
	return record
}

func (converger *Converger) result(err error, timings map[string]float64) *apiclient.ConvergenceResult {
	classification := workload.Classify(err)
	result := &apiclient.ConvergenceResult{
		Phase: classification.Phase, ErrorCode: classification.Code, Retryable: classification.Retryable,
		RuntimeIdentity: converger.runtimeIdentity, ReleaseIdentity: converger.releaseIdentity,
		TimingsMs: &timings,
	}
	if err != nil {
		diagnostic := workload.BoundedReason(err.Error(), converger.diagnosticLimit)
		result.Diagnostic = &diagnostic
	}
	return result
}

func discardSecrets(secrets *apiclient.WorkloadSecrets) {
	if secrets == nil {
		return
	}
	workload.ClearSecrets(secrets.Env)
}

func milliseconds(duration time.Duration) float64 {
	return workload.DurationMilliseconds(duration)
}
