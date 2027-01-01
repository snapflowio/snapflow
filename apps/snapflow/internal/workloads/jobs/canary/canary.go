// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package canary

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/workloads/reconcile"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const initialGeneration = 1

type Runtime interface {
	Destroy(context.Context, string) error
	GuestServiceTarget(context.Context, string, string) (microvm.ProxyTarget, error)
}

type Converger interface {
	Converge(context.Context, reconcile.Target) (state.WorkloadConvergence, error)
}

type Config struct {
	Runtime       Runtime
	LocalRuntimes *reconcile.LocalRuntimes
	Converger     Converger
	Environment   map[string]string
}

type Body func(context.Context, *Session) error

type instance struct {
	converger Converger
	local     *reconcile.LocalWorkload
	desired   *apiclient.DesiredWorkload
	record    *state.WorkloadConvergence
}

func Run(ctx context.Context, cfg Config, spec *apiclient.WorkloadSpec, body Body) (resultErr error) {
	defer workload.ClearSecrets(cfg.Environment)
	canary, err := newInstance(cfg, spec)
	if err != nil {
		return err
	}
	release := cfg.LocalRuntimes.Hold(canary.desired.WorkloadId.String())
	defer release()
	defer func() {
		if cleanupErr := canary.cleanup(ctx, cfg.Runtime); cleanupErr != nil {
			resultErr = errors.Join(resultErr, cleanupErr)
		}
	}()
	if err := canary.converge(ctx, apiclient.WorkloadLifecycleStarted); err != nil {
		return err
	}
	if strings.TrimSpace(canary.record.DaemonVersion) == "" {
		return errors.New("canary workload toolbox did not become ready")
	}
	if err := body(ctx, &Session{runtime: cfg.Runtime, workloadID: canary.desired.WorkloadId.String()}); err != nil {
		return err
	}
	if err := canary.converge(ctx, apiclient.WorkloadLifecycleStopped); err != nil {
		return err
	}
	return canary.converge(ctx, apiclient.WorkloadLifecycleDestroyed)
}

func newInstance(cfg Config, spec *apiclient.WorkloadSpec) (*instance, error) {
	specDigest, err := workload.CanonicalDigest(spec)
	if err != nil {
		return nil, fmt.Errorf("digest canary workload spec: %w", err)
	}
	return &instance{converger: cfg.Converger, local: &reconcile.LocalWorkload{Env: cfg.Environment}, desired: &apiclient.DesiredWorkload{
		WorkloadId: uuid.New(), Kind: apiclient.WorkloadOwnerKindSandbox, AssignmentGeneration: initialGeneration, Spec: *spec, SpecDigest: specDigest,
		HasSecrets: len(cfg.Environment) > 0,
	}}, nil
}

func (canary *instance) converge(ctx context.Context, lifecycle apiclient.WorkloadLifecycle) error {
	canary.desired.SpecGeneration++
	canary.desired.Lifecycle = lifecycle
	record, err := canary.converger.Converge(ctx, reconcile.Target{Desired: canary.desired, Record: canary.record, Local: canary.local})
	if err != nil {
		return fmt.Errorf("converge canary workload to %s: %w", lifecycle, err)
	}
	canary.record = &record
	if record.FailureReason != "" {
		return fmt.Errorf("converge canary workload to %s: %w", lifecycle,
			workload.ConvergenceFailure{Result: record.Result, Reason: record.FailureReason})
	}
	return nil
}

func (canary *instance) cleanup(ctx context.Context, vmRuntime Runtime) error {
	destroyed := canary.desired.Lifecycle == apiclient.WorkloadLifecycleDestroyed &&
		canary.record != nil && canary.record.ObservedSpecGeneration == canary.desired.SpecGeneration &&
		canary.record.FailureReason == ""
	if destroyed {
		return nil
	}
	if err := vmRuntime.Destroy(context.WithoutCancel(ctx), canary.desired.WorkloadId.String()); err != nil {
		return fmt.Errorf("destroy canary workload: %w", err)
	}
	return nil
}
