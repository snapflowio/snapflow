// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
package control

import (
	"context"
	"errors"
	"fmt"

	"github.com/snapflowio/common-go/pkg/apierror"
)

const (
	confirmRevocationOperation  = "confirm the machine revocation"
	completeRevocationOperation = "report the machine erased after its revocation"
	revocationWithdrawnCode     = "machine_revocation_withdrawn"
	revocationEvacuatingCode    = "machine_revocation_evacuating"
)

var (
	ErrRevocationWithdrawn  = errors.New("the revocation of this machine was withdrawn by Snapflow")
	ErrRevocationEvacuating = errors.New("snapflow is still moving workloads and saving volumes off this machine")
)

func ConfirmRevocation(ctx context.Context, client *Client) error {
	_, err := Retry(ctx, nil, func() (struct{}, error) {
		response, err := client.ConfirmMachineRevocationWithResponse(ctx)
		return struct{}{}, apierror.CheckResponse(confirmRevocationOperation, response, err)
	})
	return revocationOutcome(err)
}

func CompleteRevocation(ctx context.Context, client *Client) error {
	_, err := Retry(ctx, nil, func() (struct{}, error) {
		response, err := client.CompleteMachineRevocationWithResponse(ctx)
		return struct{}{}, apierror.CheckResponse(completeRevocationOperation, response, err)
	})
	return revocationOutcome(err)
}

func revocationOutcome(err error) error {
	if apierror.HasCode(err, revocationWithdrawnCode) {
		return fmt.Errorf("%w: %w", ErrRevocationWithdrawn, err)
	}
	if apierror.HasCode(err, revocationEvacuatingCode) {
		return fmt.Errorf("%w: %w", ErrRevocationEvacuating, err)
	}
	return CheckRemoved(err)
}
