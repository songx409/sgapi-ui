package model

import (
	"context"
	"database/sql"

	"github.com/QuantumNous/new-api/common"
)

// GetCacheHitRate calculates the percentage of input tokens read from cache
// in the available consume logs. A nil userID is for administrator queries.
func GetCacheHitRate(ctx context.Context, startTime, endTime int64, username string, userID *int) (*float64, error) {
	query := LOG_DB.WithContext(ctx).Model(&Log{}).
		Select("prompt_tokens", "other").
		Where("type = ? AND created_at >= ? AND created_at <= ?", LogTypeConsume, startTime, endTime)
	if userID != nil {
		query = query.Where("user_id = ?", *userID)
	} else if username != "" {
		query = query.Where("username = ?", username)
	}
	rows, err := query.Rows()
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var totalCached, totalInput float64
	for rows.Next() {
		var prompt sql.NullInt64
		var other sql.NullString
		if err := rows.Scan(&prompt, &other); err != nil {
			return nil, err
		}
		if !prompt.Valid || prompt.Int64 < 0 || !other.Valid {
			continue
		}

		var usage struct {
			CachedTokens        *int64 `json:"cache_tokens"`
			InputTokensTotal    *int64 `json:"input_tokens_total"`
			CacheWriteTokens    *int64 `json:"cache_write_tokens"`
			CacheCreationTokens int64  `json:"cache_creation_tokens"`
			CacheCreation5m     int64  `json:"cache_creation_tokens_5m"`
			CacheCreation1h     int64  `json:"cache_creation_tokens_1h"`
			Semantic            string `json:"usage_semantic"`
			Claude              bool   `json:"claude"`
			AdminInfo           struct {
				UsageBillingPath string `json:"usage_billing_path"`
			} `json:"admin_info"`
		}
		if common.UnmarshalJsonStr(other.String, &usage) != nil || usage.CachedTokens == nil ||
			*usage.CachedTokens < 0 || usage.AdminInfo.UsageBillingPath == "local" {
			continue
		}
		cached := float64(*usage.CachedTokens)
		input := float64(prompt.Int64)
		if usage.InputTokensTotal != nil {
			input = float64(*usage.InputTokensTotal)
		} else if usage.Semantic == "anthropic" || (usage.Semantic == "" && usage.Claude) {
			// Anthropic prompt_tokens excludes cache reads and writes. Its
			// older logs can report writes as a total, a breakdown, or both.
			var writes float64
			if usage.CacheWriteTokens != nil {
				writes = float64(*usage.CacheWriteTokens)
			} else {
				if usage.CacheCreationTokens < 0 || usage.CacheCreation5m < 0 || usage.CacheCreation1h < 0 {
					continue
				}
				writes = max(float64(usage.CacheCreationTokens), float64(usage.CacheCreation5m)+float64(usage.CacheCreation1h))
			}
			if writes < 0 {
				continue
			}
			input += cached + writes
		}
		if input <= 0 || cached > input {
			continue
		}
		totalCached += cached
		totalInput += input
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if totalInput == 0 {
		return nil, nil
	}
	rate := totalCached / totalInput * 100
	return &rate, nil
}
