// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package update

import (
	"context"
	"errors"
	"fmt"
	"io"
	"path/filepath"
	"time"

	"github.com/snapflowio/common-go/pkg/processlock"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/install"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/supplychain/updates"
)

const (
	releaseCollectionFailed = "could not remove inactive Snapflow releases:"
	sessionRenewalFailed    = "the update's machine session stopped renewing:"
	jobWaitTimeout          = 15 * time.Minute
	readinessReports        = 2
	readinessWindow         = readinessReports * control.ReportInterval
	pollInterval            = 5 * time.Second
)

type Service interface {
	Start(context.Context) error
	Stop(context.Context) error
}

type ReleaseFilesInUse func(workloadDataDirectory string) ([]string, error)

type Config struct {
	Profile               config.Profile
	Release               updates.ChannelRelease
	StateDirectory        string
	WorkloadDataDirectory string
	ReleaseFilesInUse     ReleaseFilesInUse
	Service               Service
	SystemFiles           func(context.Context) error
	PrepareEngine         func(context.Context, install.ReleaseRecord) error
	Stderr                io.Writer
	Progress              Progress
	Version               string
}

type Result struct {
	Version string `json:"version"`
	Digest  string `json:"digest"`
	Ready   bool   `json:"ready"`
}

func Apply(ctx context.Context, cfg Config) (result Result, resultErr error) {
	if err := cfg.validate(); err != nil {
		return Result{}, err
	}
	cfg.Progress.StepStarted(StepRelease)
	candidate, err := install.Download(ctx, cfg.Profile, cfg.Release, &releaseDownload{total: cfg.Release.Length, progress: cfg.Progress})
	if errors.Is(err, processlock.ErrHeld) {
		return Result{}, err
	}
	if err != nil {
		return Result{}, recordFailure(cfg.Profile, fmt.Errorf("download signed Snapflow update: %w", err))
	}
	defer func() { resultErr = errors.Join(resultErr, candidate.Cleanup()) }()
	staged, err := install.Stage(cfg.Profile, candidate)
	if err != nil {
		return Result{}, recordFailure(cfg.Profile, fmt.Errorf("verify signed Snapflow update: %w", err))
	}
	if err := cfg.PrepareEngine(ctx, staged); err != nil {
		return Result{}, recordFailure(cfg.Profile, err)
	}
	controlPlane, err := connectControlPlane(ctx, cfg)
	if err != nil {
		return Result{}, recordFailure(cfg.Profile, err)
	}
	defer func() { resultErr = controlPlane.finish(ctx, cfg.Profile, resultErr) }()
	record := &staged
	if err := controlPlane.publishStatus(ctx, cfg.Profile, install.UpdatePhaseStaged, record, ""); err != nil {
		return Result{}, err
	}
	cfg.Progress.StepStarted(StepGuest)
	guest, err := install.InspectGuestChange(cfg.Profile, staged)
	if err != nil {
		return Result{}, err
	}
	if err := controlPlane.prepareGuest(ctx, guest, cfg); err != nil {
		return Result{}, err
	}
	return transact(ctx, cfg, controlPlane, record)
}

func FinishInterrupted(ctx context.Context, cfg Config) error {
	controlPlane, err := newControlPlaneConnection(ctx, cfg)
	if err != nil {
		return err
	}
	err = startReady(ctx, cfg, controlPlane)
	switch {
	case err == nil:
		return install.RecordUpdate(cfg.Profile, install.UpdatePhaseReady, nil, "")
	case rollbackReason(ctx, err) == install.RollbackUpdateInterrupted:
		return fmt.Errorf("finish the interrupted Snapflow update: %w", err)
	default:
		return restoreService(ctx, cfg, controlPlane, true, err)
	}
}

func recordFailure(profile config.Profile, cause error) error {
	return errors.Join(cause, install.RecordUpdate(profile, install.UpdatePhaseFailed, nil, cause.Error()))
}

func transact(
	ctx context.Context,
	cfg Config,
	controlPlane *controlPlaneConnection,
	record *install.ReleaseRecord,
) (Result, error) {
	cfg.Progress.StepStarted(StepJobs)
	if err := controlPlane.publishStatus(ctx, cfg.Profile, install.UpdatePhaseWaiting, record, ""); err != nil {
		return Result{}, err
	}
	resumeJobs, err := controlPlane.drainJobs(ctx, cfg.Stderr)
	if err != nil {
		return Result{}, err
	}
	defer resumeJobs()
	cfg.Progress.StepStarted(StepRestart)
	if err := cfg.Service.Stop(ctx); err != nil {
		return Result{}, fmt.Errorf("stop the Snapflow service: %w", err)
	}
	controlPlane.serviceStopped()
	if err := controlPlane.openSession(ctx); err != nil {
		return Result{}, restoreService(ctx, cfg, controlPlane, false, err)
	}
	if err := controlPlane.publishStatus(ctx, cfg.Profile, install.UpdatePhaseActivating, record, ""); err != nil {
		return Result{}, restoreService(ctx, cfg, controlPlane, false, err)
	}
	if err := install.Activate(ctx, cfg.Profile, *record); err != nil {
		activated, inspectErr := candidateActive(cfg.Profile, record)
		cause := errors.Join(fmt.Errorf("install verified Snapflow update: %w", err), inspectErr)
		return Result{}, restoreService(ctx, cfg, controlPlane, activated, cause)
	}
	collectReleases(cfg)
	if err := startReady(ctx, cfg, controlPlane); err != nil {
		return Result{}, restoreService(ctx, cfg, controlPlane, true, err)
	}
	if err := install.RecordUpdate(cfg.Profile, install.UpdatePhaseReady, nil, ""); err != nil {
		return Result{}, err
	}
	return Result{Version: record.Version, Digest: record.Digest, Ready: true}, nil
}

func candidateActive(profile config.Profile, record *install.ReleaseRecord) (bool, error) {
	current, err := install.InspectState(profile)
	if err != nil {
		return false, fmt.Errorf("inspect the Snapflow release after a failed activation: %w", err)
	}
	return current.Active != nil && current.Active.Digest == record.Digest, nil
}

func startReady(ctx context.Context, cfg Config, controlPlane *controlPlaneConnection) error {
	if err := cfg.SystemFiles(ctx); err != nil {
		return err
	}
	if err := controlPlane.handoff(); err != nil {
		fmt.Fprintln(cfg.Stderr, sessionRenewalFailed, err)
	}
	if err := cfg.Service.Start(ctx); err != nil {
		return fmt.Errorf("start updated machine: %w", err)
	}
	cfg.Progress.StepStarted(StepReady)
	return awaitReadiness(ctx, controlPlane)
}

func awaitReadiness(ctx context.Context, controlPlane *controlPlaneConnection) error {
	readinessContext, cancelReadiness := context.WithTimeout(ctx, readinessWindow)
	defer cancelReadiness()
	return waitForReadiness(readinessContext, controlPlane.client, controlPlane.identity.MachineID)
}

func collectReleases(cfg Config) {
	if err := garbageCollectReleases(cfg); err != nil {
		fmt.Fprintln(cfg.Stderr, releaseCollectionFailed, err)
	}
}

func garbageCollectReleases(cfg Config) error {
	inUse, err := cfg.ReleaseFilesInUse(cfg.WorkloadDataDirectory)
	if err != nil {
		return fmt.Errorf("read the release files sandboxes use: %w", err)
	}
	manager, err := install.New(install.ProfileConfig(cfg.Profile))
	if err != nil {
		return err
	}
	return manager.GarbageCollect(inUse)
}

func (cfg Config) validate() error {
	if !filepath.IsAbs(cfg.WorkloadDataDirectory) {
		return errors.New("the Snapflow workload data directory must be absolute")
	}
	return nil
}

func restoreService(
	ctx context.Context,
	cfg Config,
	controlPlane *controlPlaneConnection,
	rollbackRelease bool,
	cause error,
) error {
	cfg.Progress.StepStarted(StepRestore)
	recoveryContext := context.WithoutCancel(ctx)
	stopErr := cfg.Service.Stop(recoveryContext)
	controlPlane.serviceStopped()
	var rollbackErr error
	if rollbackRelease {
		rollbackErr = rollback(recoveryContext, cfg, rollbackReason(ctx, cause))
	}
	controlErr := controlPlane.openSession(recoveryContext)
	if controlErr == nil {
		controlErr = controlPlane.publishStatus(recoveryContext, cfg.Profile, install.UpdatePhaseActivating, nil, cause.Error())
	}
	controlErr = errors.Join(controlErr, controlPlane.handoff())
	startErr := cfg.Service.Start(recoveryContext)
	if recoveryErr := errors.Join(stopErr, rollbackErr, controlErr, startErr); recoveryErr != nil {
		return errors.Join(cause, fmt.Errorf("restore previous Snapflow service: %w", recoveryErr))
	}
	readinessErr := awaitReadiness(recoveryContext, controlPlane)
	if readinessErr != nil {
		return errors.Join(cause, fmt.Errorf("verify restored machine readiness: %w", readinessErr))
	}
	if statusErr := install.RecordUpdate(cfg.Profile, install.UpdatePhaseReady, nil, cause.Error()); statusErr != nil {
		return errors.Join(cause, statusErr)
	}
	return fmt.Errorf("the Snapflow update failed and the previous verified release was restored: %w", cause)
}

func rollbackReason(ctx context.Context, cause error) install.RollbackReason {
	if ctx.Err() != nil || errors.Is(cause, errControlPlaneSilent) {
		return install.RollbackUpdateInterrupted
	}
	return install.RollbackReleaseFailed
}

func rollback(ctx context.Context, cfg Config, reason install.RollbackReason) error {
	if err := requireRollbackReadsState(ctx, cfg); err != nil {
		return err
	}
	manager, err := install.New(install.ProfileConfig(cfg.Profile))
	if err != nil {
		return err
	}
	if err := manager.Rollback(ctx, reason); err != nil {
		return err
	}
	return cfg.SystemFiles(ctx)
}

func requireRollbackReadsState(ctx context.Context, cfg Config) error {
	current, err := install.InspectState(cfg.Profile)
	if err != nil {
		return err
	}
	if current.Previous == nil || current.Previous.Version != cfg.Version {
		return nil
	}
	if err := state.RequireReadableSchema(ctx, cfg.StateDirectory); err != nil {
		return fmt.Errorf("keep the updated Snapflow release because the previous release cannot read the machine state: %w", err)
	}
	return nil
}
