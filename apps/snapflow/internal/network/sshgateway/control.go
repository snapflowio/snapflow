// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sshgateway

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	resolveAccessOperation = "resolve SSH access grant"
	sshAccessInvalidCode   = "ssh_access_invalid"
)

type accessGrant struct {
	workloadID string
	expiresAt  time.Time
}

func resolveSSHAccess(ctx context.Context, client *control.Client, token string) (accessGrant, error) {
	response, err := client.ResolveSshAccessRelayWithResponse(ctx, apiclient.ResolveSshRelay{Token: token})
	resolved, err := apierror.Decode(
		resolveAccessOperation, response, err, (*apiclient.ResolveSshAccessRelayResult).GetJSON200,
	)
	if err != nil {
		return accessGrant{}, err
	}
	if resolved.WorkloadId == uuid.Nil {
		return accessGrant{}, errors.New("resolve SSH access grant returned an empty workload")
	}
	if resolved.ExpiresAt.IsZero() || !time.Now().Before(resolved.ExpiresAt) {
		return accessGrant{}, errors.New("resolve SSH access grant returned an expired grant")
	}
	return accessGrant{workloadID: resolved.WorkloadId.String(), expiresAt: resolved.ExpiresAt}, nil
}
