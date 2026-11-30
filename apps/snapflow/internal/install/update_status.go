// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package install

import (
	"strings"
	"time"

	"github.com/snapflowio/snapflow/internal/foundation/config"
)

const maximumFailureRunes = 2048

type UpdatePhase string

const (
	UpdatePhaseIdle       UpdatePhase = "idle"
	UpdatePhaseStaged     UpdatePhase = "staged"
	UpdatePhaseDraining   UpdatePhase = "draining"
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
			Phase: phase, Candidate: candidate, LastFailure: truncateFailure(failure), UpdatedAt: time.Now().UTC(),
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
		Candidate: attempt.Candidate, Active: current.Active, Previous: current.Previous,
		LastFailure: attempt.LastFailure, UpdatedAt: attempt.UpdatedAt,
	}, nil
}

func truncateFailure(failure string) string {
	runes := []rune(strings.TrimSpace(failure))
	if len(runes) > maximumFailureRunes {
		runes = runes[:maximumFailureRunes]
	}
	return string(runes)
}
