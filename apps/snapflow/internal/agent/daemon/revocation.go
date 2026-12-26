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
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/workloads/vmruntime"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	evacuationCheckInterval = 15 * time.Second
	evacuatingStatus        = "moving workloads off and saving volumes before the machine stops for good"
	erasingStatus           = "erasing workloads, volumes, images, caches and keys after a final revocation"
)

var errMachineRevoked = errors.New("snapflow is required by law to stop service on this machine")

type revocationRuntime interface {
	Inventory(context.Context) ([]microvm.Observation, error)
	Destroy(ctx context.Context, id string) error
	ListVolumes(context.Context) ([]microvm.Volume, error)
	DeleteVolume(ctx context.Context, id string) error
	Shutdown(ctx context.Context) error
}

type revokedState interface {
	ForgetWorkloads(context.Context) error
	Forget(context.Context) error
}

type identityEraser interface {
	Forget(context.Context) error
}

type revocationControl interface {
	Confirm(context.Context) error
	Complete(context.Context) error
}

type controlPlaneRevocation struct {
	client *control.Client
}

func (plane controlPlaneRevocation) Confirm(ctx context.Context) error {
	return control.ConfirmRevocation(ctx, plane.client)
}

func (plane controlPlaneRevocation) Complete(ctx context.Context) error {
	return control.CompleteRevocation(ctx, plane.client)
}

type revocationWatcher struct {
	daemon       *Daemon
	revocation   *control.Section[apiclient.MachineRevocation]
	controlPlane revocationControl
}

func (watcher *revocationWatcher) Run(ctx context.Context) error {
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-watcher.revocation.Changed():
		}
		revocation := watcher.revocation.Latest()
		if revocation == nil {
			continue
		}
		err := watcher.awaitEraseOrder(ctx, *revocation)
		switch {
		case ctx.Err() != nil:
			return nil
		case errors.Is(err, control.ErrRevocationWithdrawn):
			watcher.daemon.logger.WarnContext(ctx, "Snapflow withdrew the revocation of this machine; "+
				"nothing was erased and the machine goes on serving", "detail", err)
			watcher.daemon.reportStatus(servingStatus)
		default:
			return err
		}
	}
}

func (watcher *revocationWatcher) awaitEraseOrder(ctx context.Context, revocation apiclient.MachineRevocation) error {
	daemon := watcher.daemon
	daemon.logger.ErrorContext(ctx, "Snapflow revoked this machine: it is required by law to stop service here. "+
		"Snapflow moves workloads to other machines and saves volumes while this machine keeps serving; "+
		"once Snapflow orders it, the service restarts and erases everything before anything else starts",
		"reason", revocation.Reason, "final", revocation.Final)
	if !revocation.Final {
		daemon.reportStatus(evacuatingStatus)
		if err := watcher.awaitConfirmation(ctx); err != nil {
			return err
		}
	}
	return fmt.Errorf("%w: Snapflow ordered this machine to erase; the erase runs first at the next start", control.ErrRestartRequired)
}

func (watcher *revocationWatcher) awaitConfirmation(ctx context.Context) error {
	ticker := time.NewTicker(evacuationCheckInterval)
	defer ticker.Stop()
	for {
		if watcher.revocation.Latest() == nil {
			return control.ErrRevocationWithdrawn
		}
		err := watcher.controlPlane.Confirm(ctx)
		switch {
		case err == nil:
			return nil
		case !errors.Is(err, control.ErrRevocationEvacuating):
			return fmt.Errorf("confirm the revocation before erasing: %w", err)
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-watcher.revocation.Changed():
		case <-ticker.C:
		}
	}
}

type revokedMachine struct {
	daemon        *Daemon
	openRuntime   func(context.Context) (revocationRuntime, error)
	state         revokedState
	controlPlane  revocationControl
	dataDirectory string
}

func (daemon *Daemon) checkStanding(ctx context.Context, ready *foundation) error {
	standing := ready.session.Revocation()
	if standing == nil || !standing.Final {
		return nil
	}
	daemon.logger.ErrorContext(ctx, "Snapflow ordered this machine to erase: it is required by law to stop service here. "+
		"Nothing is started; once Snapflow confirms the order still stands, every workload, volume, image and cache is erased, then the keys",
		"reason", standing.Reason)
	revoked := revokedMachine{
		daemon: daemon, state: ready.store,
		openRuntime: func(ctx context.Context) (revocationRuntime, error) {
			opened := &services{}
			if err := daemon.openRuntime(ctx, ready, opened); err != nil {
				return nil, err
			}
			return opened.runtime, nil
		},
		controlPlane:  controlPlaneRevocation{client: daemon.client},
		dataDirectory: daemon.cfg.Runtime.DataDirectory,
	}
	return revoked.retire(ctx)
}

func (revoked revokedMachine) retire(ctx context.Context) error {
	revoked.daemon.reportStatus(erasingStatus)
	erased, err := vmruntime.DataErased(revoked.dataDirectory)
	if err != nil {
		return fmt.Errorf("inspect the data of the revoked machine: %w", err)
	}
	var runtime revocationRuntime
	if !erased {
		if runtime, err = revoked.openRuntime(ctx); err != nil {
			return fmt.Errorf("open the microVM runtime to erase the revoked machine: %w", err)
		}
	}
	if err := revoked.controlPlane.Confirm(ctx); err != nil {
		return eraseRefused("ask Snapflow whether the erase order still stands", err)
	}
	if runtime != nil {
		if err := revoked.erase(ctx, runtime); err != nil {
			return fmt.Errorf("erase the revoked machine: %w", err)
		}
	}
	if err := revoked.state.ForgetWorkloads(ctx); err != nil {
		return fmt.Errorf("erase stored workload records: %w", err)
	}
	if err := revoked.controlPlane.Complete(ctx); err != nil && !alreadyRetired(err) {
		return eraseRefused("report the erased machine", err)
	}
	if err := revoked.state.Forget(ctx); err != nil {
		return fmt.Errorf("erase the keys of the revoked machine: %w", err)
	}
	return errMachineRevoked
}

func eraseRefused(operation string, err error) error {
	if errors.Is(err, control.ErrRevocationWithdrawn) || errors.Is(err, control.ErrRevocationEvacuating) {
		return fmt.Errorf("%w: Snapflow no longer orders this machine to erase; nothing more is erased, the keys stay "+
			"and the service starts again with a new session: %w", control.ErrRestartRequired, err)
	}
	return fmt.Errorf("%s: %w", operation, err)
}

func alreadyRetired(err error) bool {
	return errors.Is(err, control.ErrMachineRemoved) || errors.Is(err, control.ErrMachineRevoked)
}

func forgetRevoked(ctx context.Context, identity identityEraser, cause error) error {
	if err := identity.Forget(ctx); err != nil {
		return fmt.Errorf("erase the keys of the revoked machine: %w", errors.Join(err, cause))
	}
	return fmt.Errorf("%w: %w", errMachineRevoked, cause)
}

func (revoked revokedMachine) erase(ctx context.Context, runtime revocationRuntime) error {
	if err := destroyWorkloads(ctx, runtime); err != nil {
		return err
	}
	if err := runtime.Shutdown(ctx); err != nil {
		return fmt.Errorf("shut down the microVM runtime: %w", err)
	}
	if err := vmruntime.EraseData(revoked.dataDirectory); err != nil {
		return fmt.Errorf("erase images, caches, staged backups and logs: %w", err)
	}
	return nil
}

func destroyWorkloads(ctx context.Context, runtime revocationRuntime) error {
	inventory, err := runtime.Inventory(ctx)
	if err != nil {
		return fmt.Errorf("list workloads: %w", err)
	}
	var failures error
	for index := range inventory {
		if err := runtime.Destroy(ctx, inventory[index].ID); err != nil {
			failures = errors.Join(failures, fmt.Errorf("delete workload %s: %w", inventory[index].ID, err))
		}
	}
	volumes, err := runtime.ListVolumes(ctx)
	if err != nil {
		return errors.Join(failures, fmt.Errorf("list volumes: %w", err))
	}
	for _, volume := range volumes {
		if err := runtime.DeleteVolume(ctx, volume.ID); err != nil {
			failures = errors.Join(failures, fmt.Errorf("delete volume %s: %w", volume.ID, err))
		}
	}
	return failures
}
