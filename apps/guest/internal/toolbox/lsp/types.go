// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package lsp

type ServerRequest struct {
	LanguageID    string `json:"languageId" validate:"required"`
	PathToProject string `json:"pathToProject" validate:"required"`
} //	@name	LspServerRequest

type DocumentRequest struct {
	LanguageID    string `json:"languageId" validate:"required"`
	PathToProject string `json:"pathToProject" validate:"required"`
	URI           string `json:"uri" validate:"required"`
} //	@name	LspDocumentRequest

type CompletionRequest struct {
	LanguageID    string             `json:"languageId" validate:"required"`
	PathToProject string             `json:"pathToProject" validate:"required"`
	URI           string             `json:"uri" validate:"required"`
	Position      Position           `json:"position" binding:"required"`
	Context       *CompletionContext `json:"context,omitempty"`
} //	@name	LspCompletionParams
