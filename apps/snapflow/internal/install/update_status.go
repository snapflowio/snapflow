// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package install

import (
	"errors"
	"fmt"
	"time"

	"github.com/snapflowio/common-go/pkg/deployment"
	"github.com/snapflowio/common-go/pkg/processlock"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/supplychain/updates"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
)

const (
	maximumFailureRunes    = 2048
	abandonedUpdateFailure = "the update process ended before it finished"
	rolledBackFailure      = "the previous release was restored"
)

type UpdatePhase string

const (
	UpdatePhaseIdle       UpdatePhase = "idle"
	UpdatePhaseStaged     UpdatePhase = "staged"
	UpdatePhaseWaiting    UpdatePhase = "waiting"
	UpdatePhaseActivating UpdatePhase = "activating"
	UpdatePhaseReady      UpdatePhase = "ready"
	UpdatePhaseFailed     UpdatePhase = "failed"
)

type UpdateAttempt struct {
	Phase       UpdatePhase    `json:"phase"`
	Candidate   *ReleaseRecord `json:"candidate,omitempty"`
	LastFailure string         `json:"lastFailure,omitempty"`
	UpdatedAt   time.Time      `json:"updatedAt"`
}

type UpdateStatus struct {
	Channel     string         `json:"channel"`
	Phase       UpdatePhase    `json:"phase"`
	Candidate   *ReleaseRecord `json:"candidate,omitempty"`
	Active      *ReleaseRecord `json:"active,omitempty"`
	Previous    *ReleaseRecord `json:"previous,omitempty"`
	Rejected    *ReleaseRecord `json:"rejected,omitempty"`
	LastFailure string         `json:"lastFailure,omitempty"`
	UpdatedAt   time.Time      `json:"updatedAt"`
}

func RecordUpdate(profile config.Profile, phase UpdatePhase, candidate *ReleaseRecord, failure string) error {
	manager, err := New(ProfileConfig(profile))
	if err != nil {
		return err
	}
	return manager.locked(func() error {
		current, err := manager.load()
		if err != nil {
			return err
		}
		current.Update = UpdateAttempt{
			Phase: phase, Candidate: candidate, LastFailure: workload.BoundedReason(failure, maximumFailureRunes), UpdatedAt: time.Now().UTC(),
		}
		return manager.save(current)
	})
}

func InspectUpdateStatus(profile config.Profile) (UpdateStatus, error) {
	current, err := InspectState(profile)
	if err != nil {
		return UpdateStatus{}, err
	}
	attempt := current.Update
	if attempt.Phase == "" {
		attempt = UpdateAttempt{Phase: UpdatePhaseIdle, UpdatedAt: time.Now().UTC()}
	}
	channel := profile.Channel
	switch {
	case attempt.Candidate != nil:
		channel = attempt.Candidate.Channel
	case current.Active != nil:
		channel = current.Active.Channel
	}
	return UpdateStatus{
		Channel: string(channel), Phase: attempt.Phase,
		Candidate: attempt.Candidate, Active: current.Active, Previous: current.Previous, Rejected: current.Rejected,
		LastFailure: attempt.LastFailure, UpdatedAt: attempt.UpdatedAt,
	}, nil
}

func (status UpdateStatus) Unproven() bool {
	return status.Phase == UpdatePhaseActivating && status.Candidate == nil && status.LastFailure == "" &&
		status.Active != nil && status.Previous != nil
}

type GuestChange struct {
	Reference       string
	ControlProtocol int
	ProtocolChanged bool
}

func InspectGuestChange(profile config.Profile, candidate ReleaseRecord) (GuestChange, error) {
	manager, err := New(ProfileConfig(profile))
	if err != nil {
		return GuestChange{}, err
	}
	current, err := manager.load()
	if err != nil {
		return GuestChange{}, err
	}
	target, err := manager.manifest(candidate.Digest)
	if err != nil {
		return GuestChange{}, err
	}
	changed, err := manager.guestProtocolChanged(current.Active, target)
	if err != nil {
		return GuestChange{}, err
	}
	return GuestChange{
		Reference: target.Guest.Reference, ControlProtocol: target.Guest.ControlProtocolVersion, ProtocolChanged: changed,
	}, nil
}

func ReplacingGuestProtocol(profile config.Profile) (bool, error) {
	status, err := InspectUpdateStatus(profile)
	if err != nil {
		return false, err
	}
	if status.Phase != UpdatePhaseWaiting || status.Candidate == nil {
		return false, nil
	}
	change, err := InspectGuestChange(profile, *status.Candidate)
	return change.ProtocolChanged, err
}

func ReconcileAbandonedUpdate(profile config.Profile, serving bool) (bool, error) {
	if profile.Name != deployment.Production {
		return false, nil
	}
	if pending, err := updateInProgress(profile); err != nil || !pending {
		return false, err
	}
	return withoutRunningUpdate(profile, func() error {
		status, err := InspectUpdateStatus(profile)
		switch {
		case err != nil || !status.inProgress():
			return err
		case !status.Unproven():
			return RecordUpdate(profile, UpdatePhaseFailed, nil, abandonedUpdateFailure)
		case serving:
			return RecordUpdate(profile, UpdatePhaseReady, nil, "")
		default:
			return nil
		}
	})
}

func WhenUpdateSettled(profile config.Profile, action func() error) (settled bool, err error) {
	if profile.Name != deployment.Production {
		return true, action()
	}
	_, err = withoutRunningUpdate(profile, func() error {
		pending, err := updateInProgress(profile)
		if err != nil || pending {
			return err
		}
		settled = true
		return action()
	})
	return settled, err
}

func UnlessUpdating(profile config.Profile, action func() error) error {
	_, err := withoutRunningUpdate(profile, action)
	return err
}

func withoutRunningUpdate(profile config.Profile, action func() error) (updating bool, resultErr error) {
	client, err := releaseClient(profile)
	if err != nil {
		return false, err
	}
	lock, err := client.LockDownloads(updates.ProductRuntime)
	if errors.Is(err, processlock.ErrHeld) {
		return true, nil
	}
	if err != nil {
		return false, err
	}
	defer func() {
		if closeErr := lock.Close(); closeErr != nil {
			resultErr = errors.Join(resultErr, fmt.Errorf("release the Snapflow download lock: %w", closeErr))
		}
	}()
	return false, action()
}

func updateInProgress(profile config.Profile) (bool, error) {
	status, err := InspectUpdateStatus(profile)
	return status.inProgress(), err
}

func (status UpdateStatus) inProgress() bool {
	return status.Phase == UpdatePhaseStaged || status.Phase == UpdatePhaseWaiting || status.Phase == UpdatePhaseActivating
}
