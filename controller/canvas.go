package controller

import (
	"errors"
	"net/http"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/gin-gonic/gin"
)

func GetCanvasModels(c *gin.Context) {
	userGroup := common.GetContextKeyString(c, constant.ContextKeyUserGroup)
	groups := make(map[string]bool)
	for group := range service.GetUserUsableGroups(userGroup) {
		if service.IsUserSelectableGroup(userGroup, group) {
			groups[group] = true
		}
	}
	items, err := model.GetCanvasModels(groups)
	if err != nil {
		common.ApiErrorStatus(c, http.StatusInternalServerError, errors.New("Failed to load"))
		return
	}
	common.ApiSuccess(c, items)
}

func EnsureCanvasToken(c *gin.Context) {
	token, created, err := model.EnsureCanvasToken(c.GetInt("id"))
	if errors.Is(err, model.ErrCanvasTokenLimit) {
		common.ApiErrorT(c, "Maximum number of tokens reached ({{max}})", map[string]any{"max": operation_setting.GetMaxUserTokens()})
		return
	}
	if err != nil {
		// SQL/driver errors are not sent back or logged here; they can contain
		// the credential if an INSERT failed.
		common.ApiErrorStatus(c, http.StatusInternalServerError, errors.New("Unable to prepare the canvas token"))
		return
	}
	params := tokenAuditParams(c)
	params["id"], params["created"] = token.Id, created
	if token.Status != common.TokenStatusEnabled || (token.ExpiredTime != -1 && token.ExpiredTime <= common.GetTimestamp()) {
		common.ApiErrorStatus(c, http.StatusConflict, errors.New("The canvas token is disabled or expired"))
		return
	}
	common.SetContextKey(c, constant.ContextKeyTokenAuditSucceeded, true)
	common.ApiSuccess(c, gin.H{"key": "sk-" + token.GetFullKey()})
}
