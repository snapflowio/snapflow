// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package snapshot

import (
	"context"
	"fmt"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	fetchCredentialsOperation = "fetch snapshot registry credentials"
	reportInventoryOperation  = "report snapshot inventory"
)

func registryCredentials(ctx context.Context, client *control.Client, registryID string) (*apiclient.Registry, error) {
	response, err := client.GetMachineSnapshotRegistryCredentialsWithResponse(ctx, registryID)
	credentials, err := apierror.Decode(
		fetchCredentialsOperation, response, err,
		(*apiclient.GetMachineSnapshotRegistryCredentialsResult).GetJSON200,
	)
	if err != nil {
		return nil, err
	}
	if credentials.RegistryId.String() != registryID {
		return nil, fmt.Errorf("%s: API delivered the credentials of another registry", fetchCredentialsOperation)
	}
	return &credentials.Registry, nil
}

func reportInventory(ctx context.Context, client *control.Client, inventory *apiclient.MachineSnapshotInventory) error {
	response, err := client.ReportMachineSnapshotInventoryWithResponse(ctx, *inventory)
	return apierror.CheckResponse(reportInventoryOperation, response, err)
}
