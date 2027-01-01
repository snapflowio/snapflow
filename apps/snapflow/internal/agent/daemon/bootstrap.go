// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/snapflowio/common-go/pkg/deployment"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/preflight"
	"github.com/snapflowio/snapflow/internal/foundation/hostservice"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/foundation/state/vault"
	"github.com/snapflowio/snapflow/internal/install"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
	"go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp"
)

type foundation struct {
	release   release.VerifiedRelease
	isolation microvm.Isolation
	preflight preflight.Report
	database  *state.Database
	store     *state.Store
	identity  *state.Identity
	session   *control.Session
}

func (daemon *Daemon) bootstrap(ctx context.Context) (*foundation, error) {
	ready := &foundation{}
	steps := []startupStep{
		{PhaseAcquireLease, daemon.acquireLease},
		{PhaseReadStopTimeout, func() error {
			var err error
			daemon.stopTimeout, err = hostservice.StopTimeout(ctx)
			return err
		}},
		{PhaseApplySettings, daemon.applyHostSettings},
		{PhaseLoadRelease, func() error {
			var err error
			ready.release, err = loadActiveRelease(daemon.cfg.Runtime.ReleaseRoot)
			return err
		}},
		{PhasePreflight, func() error {
			var err error
			ready.isolation, err = daemon.selectIsolation(ctx)
			if err != nil {
				return err
			}
			ready.preflight, err = daemon.preflight(ctx, ready.isolation)
			return err
		}},
		{PhaseOpenState, func() error { return daemon.openState(ctx, ready) }},
		{PhaseLoadIdentity, func() error { return daemon.loadIdentity(ctx, ready) }},
		{PhaseCreateSession, func() error {
			if err := daemon.openSession(ctx, ready); err != nil {
				return err
			}
			daemon.reportUpdateStatus(ctx, false)
			return nil
		}},
	}
	if err := daemon.runSteps(steps); err != nil {
		return nil, err
	}
	return ready, nil
}

func (daemon *Daemon) acquireLease() error {
	lease, err := install.AcquireMachineLease(daemon.cfg.Runtime.ManagementRuntimeRoot)
	if err != nil {
		return fmt.Errorf("acquire the single Snapflow process lease: %w", err)
	}
	daemon.closers.push("Snapflow process lease", lease.Close)
	return nil
}

func (daemon *Daemon) selectIsolation(ctx context.Context) (microvm.Isolation, error) {
	isolation, err := state.SelectIsolation(daemon.cfg.Machine.StateDirectory, daemon.cfg.Runtime.DataDirectory)
	if err != nil || daemon.cfg.Profile.Name != deployment.Production {
		return isolation, err
	}
	changed, err := hostservice.ApplyIsolation(ctx, isolation == microvm.IsolationGVisor)
	if err != nil {
		return "", fmt.Errorf("match the service settings to the isolation of this machine: %w", err)
	}
	if changed {
		return "", fmt.Errorf("%w: the isolation of this machine changed to %s", control.ErrRestartRequired, isolation)
	}
	return isolation, nil
}

func (daemon *Daemon) preflight(ctx context.Context, isolation microvm.Isolation) (preflight.Report, error) {
	report, err := preflight.Run(ctx, preflight.Config{DataDir: daemon.cfg.Runtime.DataDirectory, Isolation: isolation})
	if err != nil {
		return preflight.Report{}, err
	}
	report.Requirements = append(report.Requirements, hostservice.IsolationRequirements(
		hostservice.RunningService,
		state.PrivateDirectories(daemon.cfg.Machine.StateDirectory, daemon.cfg.Runtime.ManagementRuntimeRoot)...,
	)...)
	if err := requireMachineSupport(report); err != nil {
		return preflight.Report{}, err
	}
	if isolation == microvm.IsolationMicroVM && !report.TemplateAvailable {
		daemon.logger.Warn(
			"Prepared workload templates are unavailable; workloads will use cold boot",
			"reason", strings.Join(report.Warnings, preflightWarningSeparator),
		)
	}
	return report, nil
}

func (daemon *Daemon) openState(ctx context.Context, ready *foundation) error {
	stateDirectory := daemon.cfg.Machine.StateDirectory
	database, err := state.OpenDatabase(ctx, stateDirectory)
	if err != nil {
		return err
	}
	closeContext := context.WithoutCancel(ctx)
	daemon.closers.push("Snapflow state", func() error { return database.Close(closeContext) })
	keyVault, err := vault.NewPlatform(stateDirectory)
	if err != nil {
		return fmt.Errorf("open machine credential vault: %w", err)
	}
	ready.database, ready.store = database, state.NewStore(state.StoreConfig{Database: database, Vault: keyVault})
	return nil
}

func (daemon *Daemon) loadIdentity(ctx context.Context, ready *foundation) error {
	identity, err := ready.store.Load(ctx)
	if secret := daemon.developmentEnrollmentSecret(); secret != "" {
		identity, err = daemon.enrollDevelopmentIdentity(ctx, ready.store, secret, identity, err)
	}
	if err != nil {
		return fmt.Errorf("load machine identity; enroll with the same profile or state directory: %w", err)
	}
	if err := daemon.cfg.Profile.ValidateAPIURL(identity.APIURL); err != nil {
		return fmt.Errorf("registered control plane does not match the selected profile: %w", err)
	}
	ready.identity = identity
	return nil
}

func (daemon *Daemon) openSession(ctx context.Context, ready *foundation) error {
	client, err := control.NewForIdentity(ready.identity, instrumentTransport, daemon.version)
	if err != nil {
		return fmt.Errorf("configure control-plane client: %w", err)
	}
	machineSession, err := control.CreateSession(ctx, client, ready.identity.MachineID, daemon.extendStartupWhileRetrying)
	if errors.Is(err, control.ErrMachineRevoked) {
		return forgetRevoked(ctx, ready.store, err)
	}
	if err != nil {
		return err
	}
	daemon.client, ready.session = client, machineSession
	closeContext := context.WithoutCancel(ctx)
	daemon.closers.push("machine session", func() error {
		return machineSession.Close(closeContext)
	})
	guest := ready.release.Manifest.Guest
	if err := daemon.cfg.Profile.ValidateGuestRegistry(machineSession.RuntimePolicy().GuestRegistryUrl, guest.Reference); err != nil {
		return fmt.Errorf("the guest registry of this session does not match the installed release: %w", err)
	}
	return nil
}

func (daemon *Daemon) extendStartupWhileRetrying(delay time.Duration) {
	daemon.extendStartup(delay + startupFailureGrace)
}

func instrumentTransport(transport http.RoundTripper) http.RoundTripper {
	return otelhttp.NewTransport(transport)
}
