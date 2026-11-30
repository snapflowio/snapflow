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

	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/install"
	"github.com/snapflowio/snapflow/internal/supplychain/updates"
)

const (
	releaseCollectionFailed = "could not remove inactive Snapflow releases:"
	sessionRenewalFailed    = "the update's machine session stopped renewing:"
	drainTimeout            = 30 * time.Minute
	readinessTimeout        = 5 * time.Minute
	pollInterval            = 5 * time.Second
)

type Service interface {
	Start(context.Context) error
	Stop(context.Context) error
}

type ReleaseFilesInUse func(workloadDataDirectory string) ([]string, error)

type Config struct {
	Profile               config.Profile
	Channel               updates.Channel
	StateDirectory        string
	WorkloadDataDirectory string
	ReleaseFilesInUse     ReleaseFilesInUse
	Service               Service
	SystemFiles           func(context.Context) error
	Stderr                io.Writer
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
	controlPlane, err := connectControlPlane(ctx, cfg)
	if err != nil {
		return Result{}, err
	}
	channel, err := install.SelectChannel(cfg.Profile, cfg.Channel)
	if err != nil {
		return Result{}, errors.Join(err, controlPlane.close(context.WithoutCancel(ctx)))
	}
	candidate, err := install.Download(ctx, cfg.Profile, channel)
	if err != nil {
		return Result{}, errors.Join(
			fmt.Errorf("download signed Snapflow update: %w", err),
			controlPlane.close(context.WithoutCancel(ctx)),
		)
	}
	defer func() {
		resultErr = errors.Join(resultErr, candidate.Cleanup())
		resultErr = controlPlane.finish(ctx, cfg.Profile, resultErr)
	}()
	staged, err := install.Stage(cfg.Profile, candidate)
	if err != nil {
		return Result{}, fmt.Errorf("verify signed Snapflow update: %w", err)
	}
	record := &staged
	if err := controlPlane.publishStatus(ctx, cfg.Profile, install.UpdatePhaseStaged, record, ""); err != nil {
		return Result{}, err
	}
	return transact(ctx, cfg, controlPlane, record)
}

func transact(
	ctx context.Context,
	cfg Config,
	controlPlane *controlPlaneConnection,
	record *install.ReleaseRecord,
) (Result, error) {
	if err := controlPlane.drain(ctx, cfg.Profile, record); err != nil {
		return Result{}, err
	}
	if err := cfg.Service.Stop(ctx); err != nil {
		return Result{}, fmt.Errorf("stop drained Snapflow service: %w", err)
	}
	controlPlane.serviceStopped()
	if err := controlPlane.openSession(ctx); err != nil {
		return Result{}, restoreService(ctx, cfg, controlPlane, false, err)
	}
	if err := controlPlane.publishStatus(ctx, cfg.Profile, install.UpdatePhaseActivating, record, ""); err != nil {
		return Result{}, restoreService(ctx, cfg, controlPlane, false, err)
	}
	if err := install.Activate(ctx, cfg.Profile, *record); err != nil {
		return Result{}, restoreService(ctx, cfg, controlPlane, false, fmt.Errorf("install verified Snapflow update: %w", err))
	}
	collectReleases(cfg)
	if err := cfg.SystemFiles(ctx); err != nil {
		return Result{}, restoreService(ctx, cfg, controlPlane, true, err)
	}
	if err := startReady(ctx, cfg, controlPlane); err != nil {
		return Result{}, restoreService(ctx, cfg, controlPlane, true, err)
	}
	if err := install.RecordUpdate(cfg.Profile, install.UpdatePhaseReady, nil, ""); err != nil {
		return Result{}, err
	}
	return Result{Version: record.Version, Digest: record.Digest, Ready: true}, nil
}

func startReady(ctx context.Context, cfg Config, controlPlane *controlPlaneConnection) error {
	if err := controlPlane.handoff(); err != nil {
		fmt.Fprintln(cfg.Stderr, sessionRenewalFailed, err)
	}
	readinessContext, cancelReadiness := context.WithTimeout(ctx, readinessTimeout)
	defer cancelReadiness()
	if err := cfg.Service.Start(readinessContext); err != nil {
		return fmt.Errorf("start updated machine: %w", err)
	}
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
	recoveryContext, cancelRecovery := context.WithTimeout(context.WithoutCancel(ctx), readinessTimeout)
	defer cancelRecovery()
	stopErr := cfg.Service.Stop(recoveryContext)
	controlPlane.serviceStopped()
	var rollbackErr error
	if rollbackRelease {
		rollbackErr = rollback(recoveryContext, cfg)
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
	readinessErr := waitForReadiness(recoveryContext, controlPlane.client, controlPlane.identity.MachineID)
	if readinessErr != nil {
		return errors.Join(cause, fmt.Errorf("verify restored machine readiness: %w", readinessErr))
	}
	if statusErr := install.RecordUpdate(cfg.Profile, install.UpdatePhaseReady, nil, cause.Error()); statusErr != nil {
		return errors.Join(cause, statusErr)
	}
	return fmt.Errorf("the Snapflow update failed and the previous verified release was restored: %w", cause)
}

func rollback(ctx context.Context, cfg Config) error {
	manager, err := install.New(install.ProfileConfig(cfg.Profile))
	if err != nil {
		return err
	}
	if err := manager.Rollback(ctx); err != nil {
		return err
	}
	return cfg.SystemFiles(ctx)
}
