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

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/internal/network/control"
	apiclient "github.com/snapflowio/snapflow/libs/api-client-go"
)

const resolveAccessOperation = "resolve SSH access grant"

func resolveSSHAccess(ctx context.Context, client *control.Client, token string) (string, error) {
	response, err := client.ResolveSshAccessRelayWithResponse(ctx, apiclient.ResolveSshRelayDto{Token: token})
	resolved, err := apierror.Decode(
		resolveAccessOperation, response, err, (*apiclient.ResolveSshAccessRelayResult).GetJSON200,
	)
	if err != nil {
		return "", err
	}
	if resolved.SandboxId == "" {
		return "", errors.New("resolve SSH access grant returned an empty sandbox")
	}
	return resolved.SandboxId, nil
}
