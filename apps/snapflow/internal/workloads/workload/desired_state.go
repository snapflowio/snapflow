// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package workload

import (
	"errors"
	"fmt"

	machinev1alpha1 "github.com/snapflowio/snapflow/libs/machine-proto/gen/go/machine/v1alpha1"
	"google.golang.org/protobuf/proto"
)

func validateDigests(message proto.Message) error {
	document, ok := message.(*machinev1alpha1.MachineDesiredState)
	if !ok {
		return nil
	}
	errs := []error{validateDocumentDigest(document)}
	for index, sandbox := range document.GetSandboxes() {
		if sandbox.GetSpec() != nil {
			field := fmt.Sprintf("sandboxes[%d].specDigest", index)
			errs = append(errs, matchingDigest(field, sandbox.GetSpecDigest(), sandbox.GetSpec()))
		}
	}
	return errors.Join(errs...)
}

func validateDocumentDigest(document *machinev1alpha1.MachineDesiredState) error {
	unsigned, ok := proto.Clone(document).(*machinev1alpha1.MachineDesiredState)
	if !ok {
		return errors.New("clone desired-state document")
	}
	unsigned.Digest = ""
	return matchingDigest("digest", document.GetDigest(), unsigned)
}
