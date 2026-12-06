// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package workload

import (
	"encoding/json"
	"errors"
	"fmt"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const documentDigestField = "digest"

type rawDesiredSandbox struct {
	SpecDigest string          `json:"specDigest"`
	Spec       json.RawMessage `json:"spec"`
}

type rawDesiredState struct {
	Digest    string              `json:"digest"`
	Sandboxes []rawDesiredSandbox `json:"sandboxes"`
}

func DecodeDesiredState(raw json.RawMessage) (*apiclient.MachineSandboxDesiredState, error) {
	if err := verifyDesiredStateDigests(raw); err != nil {
		return nil, err
	}
	var document apiclient.MachineSandboxDesiredState
	if err := json.Unmarshal(raw, &document); err != nil {
		return nil, fmt.Errorf("decode the machine desired state: %w", err)
	}
	if err := validateDesiredState(&document); err != nil {
		return nil, fmt.Errorf("invalid machine desired state: %w", err)
	}
	return &document, nil
}

func validateDesiredState(document *apiclient.MachineSandboxDesiredState) error {
	errs := []error{
		requireUnique("sandboxes", sandboxIDs(document), func(sandboxID *string) string {
			return *sandboxID
		}),
		requireUnique("snapshots", document.Snapshots, func(snapshot *apiclient.DesiredSnapshot) string {
			return snapshot.Ref
		}),
	}
	if !document.ExpiresAt.After(document.GeneratedAt) {
		errs = append(errs, errors.New("expiresAt must be after generatedAt"))
	}
	for index := range document.Sandboxes {
		errs = append(errs, validateDesiredSandbox(fmt.Sprintf("sandboxes[%d]", index), &document.Sandboxes[index]))
	}
	for index := range document.Snapshots {
		snapshot := &document.Snapshots[index]
		errs = append(errs, requireExactlyOne(fmt.Sprintf("snapshots[%d]", index), map[string]bool{
			"registry": snapshot.Registry != nil,
			"local":    snapshot.Local != nil,
		}))
	}
	return errors.Join(errs...)
}

func sandboxIDs(document *apiclient.MachineSandboxDesiredState) []string {
	ids := make([]string, 0, len(document.Sandboxes)+len(document.WithheldSandboxes))
	for index := range document.Sandboxes {
		ids = append(ids, document.Sandboxes[index].SandboxId.String())
	}
	for index := range document.WithheldSandboxes {
		ids = append(ids, document.WithheldSandboxes[index].SandboxId.String())
	}
	return ids
}

func validateDesiredSandbox(field string, sandbox *apiclient.DesiredSandbox) error {
	spec := &sandbox.Spec
	errs := []error{requireExactlyOne(field+".spec", map[string]bool{
		"image":  spec.Image != nil,
		"backup": spec.Backup != nil,
		"fork":   spec.Fork != nil,
	})}
	if restore := sandbox.RestoreFromBackup; restore != nil && (spec.Backup == nil || *restore != spec.Backup.Ref) {
		errs = append(errs, fmt.Errorf("%s.restoreFromBackup must be the backup source of its spec", field))
	}
	return errors.Join(errs...)
}

func verifyDesiredStateDigests(raw json.RawMessage) error {
	var document rawDesiredState
	if err := json.Unmarshal(raw, &document); err != nil {
		return fmt.Errorf("decode the machine desired state digests: %w", err)
	}
	var members map[string]json.RawMessage
	if err := json.Unmarshal(raw, &members); err != nil {
		return fmt.Errorf("decode the machine desired state members: %w", err)
	}
	delete(members, documentDigestField)
	unsigned, err := json.Marshal(members)
	if err != nil {
		return fmt.Errorf("encode the unsigned machine desired state: %w", err)
	}
	errs := []error{matchingDigest(documentDigestField, document.Digest, unsigned)}
	for index, sandbox := range document.Sandboxes {
		errs = append(errs, matchingDigest(fmt.Sprintf("sandboxes[%d].specDigest", index), sandbox.SpecDigest, sandbox.Spec))
	}
	return errors.Join(errs...)
}
