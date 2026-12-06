// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package workload

import "fmt"

const InvalidRequestErrorCode = "INVALID_REQUEST_BODY"

type missingPayloadError struct {
	name string
}

func (e *missingPayloadError) Error() string {
	return fmt.Sprintf("the job carries no %s payload", e.name)
}

func (e *missingPayloadError) ErrorCode() string {
	return InvalidRequestErrorCode
}

func RequirePayload[Payload any](payload *Payload, name string) (*Payload, error) {
	if payload == nil {
		return nil, &missingPayloadError{name: name}
	}
	return payload, nil
}
