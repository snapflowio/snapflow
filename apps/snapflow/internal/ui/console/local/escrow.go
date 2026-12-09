// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package local

import (
	"context"
	"fmt"

	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/state"
)

type EscrowAcceptResult struct {
	Pinned   state.EscrowDomain  `json:"pinned"`
	Previous *state.EscrowDomain `json:"previous,omitempty"`
}

func (result *StatusResult) inspectEscrowDomain(ctx context.Context, cfg *config.Config) {
	if !result.Registration.Registered {
		return
	}
	domains, err := state.InspectEscrowDomain(ctx, cfg.Machine.StateDirectory)
	if err != nil {
		result.fail(err)
		return
	}
	result.EscrowDomain = domains
}

type EscrowAcceptConfig struct {
	Domain           state.EscrowDomain
	DiscardUnclaimed bool
}

func AcceptEscrowDomain(ctx context.Context, cfg *config.Config, accept EscrowAcceptConfig) (EscrowAcceptResult, error) {
	domain := accept.Domain
	result := EscrowAcceptResult{Pinned: domain}
	stateDirectory := cfg.Machine.StateDirectory
	err := state.PinEscrowDomain(ctx, stateDirectory, func(current *state.EscrowDomainPin) (*state.EscrowDomainPin, error) {
		if current != nil && current.Pinned != domain {
			if !accept.DiscardUnclaimed {
				if err := requireNoVouchers(ctx, stateDirectory); err != nil {
					return nil, err
				}
			}
			previous := current.Pinned
			result.Previous = &previous
		}
		return &state.EscrowDomainPin{Pinned: domain}, nil
	})
	if err != nil {
		return EscrowAcceptResult{}, fmt.Errorf("pin the escrow: %w", err)
	}
	return result, nil
}
