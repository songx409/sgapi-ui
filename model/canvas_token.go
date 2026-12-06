package model

import (
	"errors"
	"sync"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// CanvasTokenPrefix distinguishes a provisioned, relay-scoped token from an
// ordinary token. Its display name can be changed without losing this identity.
const CanvasTokenPrefix = "cv1."

var ErrCanvasTokenLimit = errors.New("canvas token limit reached")

// SQLite has no row locks. Serialize provisioning in this process; competing
// SQLite writers in other processes cannot both commit the same read snapshot.
var canvasTokenSQLiteMu sync.Mutex

func EnsureCanvasToken(userID int) (*Token, bool, error) {
	if common.UsingMainDatabase(common.DatabaseTypeSQLite) {
		canvasTokenSQLiteMu.Lock()
		defer canvasTokenSQLiteMu.Unlock()
	}

	var token Token
	created := false
	err := DB.Session(&gorm.Session{Logger: logger.Discard}).Transaction(func(tx *gorm.DB) error {
		// Lock an existing row even when the user has not created a token yet.
		var user User
		if err := lockForUpdate(tx).Select("id").Take(&user, userID).Error; err != nil {
			return err
		}
		err := tx.Where("user_id = ? AND "+commonKeyCol+" LIKE ?", userID, CanvasTokenPrefix+"%").First(&token).Error
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		var count int64
		if err = tx.Model(&Token{}).Where("user_id = ?", userID).Count(&count).Error; err != nil {
			return err
		}
		if count >= int64(operation_setting.GetMaxUserTokens()) {
			return ErrCanvasTokenLimit
		}
		key, err := common.GenerateKey()
		if err != nil {
			return err
		}
		now := common.GetTimestamp()
		token = Token{
			UserId: userID, Key: CanvasTokenPrefix + key, Name: "Infinite Canvas",
			Status: common.TokenStatusEnabled, CreatedTime: now, AccessedTime: now,
			ExpiredTime: -1, UnlimitedQuota: true,
		}
		if err = tx.Create(&token).Error; err != nil {
			return err
		}
		created = true
		return nil
	})
	if err != nil {
		return nil, false, err
	}
	return &token, created, nil
}
