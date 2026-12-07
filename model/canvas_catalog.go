package model

import (
	"cmp"
	"net/http"
	"slices"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/dto"
	"github.com/QuantumNous/new-api/pkg/jsplugin"
)

type CanvasModel struct {
	Model string `json:"model"`
	Group string `json:"group"`
	Kind  string `json:"kind"`
}

// GetCanvasModels keeps capabilities scoped to each actual channel group;
// the shared model-square catalog merges endpoints across all groups.
func GetCanvasModels(groups map[string]bool) ([]CanvasModel, error) {
	connections, err := GetModelConnections()
	if err != nil {
		return nil, err
	}
	allowed := make([]AbilityWithChannel, 0, len(connections))
	names := make([]string, 0, len(connections))
	for _, connection := range connections {
		if groups[connection.Group] {
			allowed = append(allowed, connection.AbilityWithChannel)
			names = append(names, connection.Model)
		}
	}
	result := make([]CanvasModel, 0)
	if len(allowed) == 0 {
		return result, nil
	}
	var models []Model
	if err := DB.Select("model_name", "name_rule", "endpoints").Find(&models).Error; err != nil {
		return nil, err
	}
	metadata := resolveModelMetadata(models, names)
	configs := loadPricingAdvancedCustomConfigs(allowed)
	generation := jsplugin.DefaultRegistry.Generation()
	channels := make(map[int]*Channel)
	mappings := make(map[int]map[string]string)
	declaredEndpoints := make(map[string][]string)
	seen := make(map[CanvasModel]bool)
	for _, ability := range allowed {
		endpoints := getPricingEndpointTypesForAbility(ability, configs)
		declared, cached := declaredEndpoints[ability.Model]
		if !cached {
			if meta := metadata[ability.Model]; meta != nil {
				declared, _ = declaredEndpointNames(meta.Endpoints)
			}
			declaredEndpoints[ability.Model] = declared
		}
		channel, loaded := channels[ability.ChannelId]
		if !loaded {
			channel, err = CacheGetChannel(ability.ChannelId)
			if err != nil {
				return nil, err
			}
			channels[ability.ChannelId] = channel
			if raw := channel.GetModelMapping(); raw != "" {
				var mapping map[string]string
				if common.UnmarshalJsonStr(raw, &mapping) == nil {
					mappings[ability.ChannelId] = mapping
				}
			}
		}
		modelName, hasPlugin := generation.CanonicalModel(ability.Model)
		if !hasPlugin {
			if alias, found := ResolveTaskModelAlias(generation, ability.Model); found && alias.Declared != "" {
				modelName = alias.Declared
			}
		}
		supportsPlugin := func(path string) bool {
			return slices.ContainsFunc(generation.LookupEndpointCandidates(http.MethodPost, path, modelName), func(binding jsplugin.ProtocolBinding) bool {
				pass, _ := ChannelSatisfiesFilters(channel, ability.Model, []dto.ChannelFilter{{
					Kind: dto.FilterTaskPluginIdentity, TaskPluginKey: binding.Plugin.Meta.Key, TaskPluginChannelTypes: binding.Plugin.Meta.ChannelTypes,
				}})
				return pass
			})
		}
		upstreamName := ability.Model
		var cyclic bool
		if mapping := mappings[ability.ChannelId]; mapping[ability.Model] != "" {
			upstreamName, cyclic = followChannelModelMapping(mapping, ability.Model)
		}
		imageModel := isCanvasImageModel(ability.Model) || (!cyclic && isCanvasImageModel(upstreamName))
		imageEndpoint := slices.Contains(declared, string(constant.EndpointTypeImageGeneration)) || slices.Contains(endpoints, constant.EndpointTypeImageGeneration)
		kinds := make([]string, 0, 2)
		for _, spec := range []struct {
			kind, path string
			endpoint   constant.EndpointType
		}{
			{"image", "/v1/images/generations", constant.EndpointTypeImageGeneration},
			{"video", "/v1/videos", constant.EndpointTypeOpenAIVideo},
		} {
			if supportsPlugin(spec.path) {
				kinds = append(kinds, spec.kind)
				continue
			}
			isDeclared := slices.Contains(declared, string(spec.endpoint)) || slices.Contains(endpoints, spec.endpoint)
			if spec.kind == "image" {
				switch channel.Type {
				case constant.ChannelTypeGemini, constant.ChannelTypeVertexAi:
					// These native adapters only accept Imagen on the OpenAI Images route.
					isDeclared = !cyclic && strings.HasPrefix(upstreamName, "imagen")
				case constant.ChannelTypeOpenAI, constant.ChannelTypeNewAPI, constant.ChannelTypeAzure:
					isDeclared = isDeclared || imageModel
				}
			}
			allowedPath, _ := ChannelSatisfiesFilters(channel, ability.Model, []dto.ChannelFilter{
				{Kind: dto.FilterRequestPath, RequestPath: spec.path},
				{Kind: dto.FilterTaskPluginIdentity, RequestPath: spec.path},
			})
			if isDeclared && allowedPath {
				kinds = append(kinds, spec.kind)
			}
		}
		if len(kinds) == 0 && !imageModel && !imageEndpoint {
			if supports, _ := ChannelSatisfiesFilters(channel, ability.Model, []dto.ChannelFilter{{Kind: dto.FilterTaskPluginIdentity, RequestPath: "/v1/chat/completions"}}); supports && slices.Contains(endpoints, constant.EndpointTypeOpenAI) {
				// Speech has no shared endpoint type. Match conventional model names or an explicit declaration.
				lower := strings.ToLower(ability.Model)
				if slices.Contains(declared, "audio-speech") || strings.HasPrefix(lower, "tts-") || strings.HasSuffix(lower, "-tts") || strings.Contains(lower, "-tts-") {
					kinds = append(kinds, "audio")
				} else {
					kinds = append(kinds, "text")
				}
			}
		}
		for _, kind := range kinds {
			item := CanvasModel{Model: ability.Model, Group: ability.Group, Kind: kind}
			if !seen[item] {
				seen[item] = true
				result = append(result, item)
			}
		}
	}
	slices.SortFunc(result, func(a, b CanvasModel) int {
		return cmp.Or(cmp.Compare(a.Kind, b.Kind), cmp.Compare(a.Group, b.Group), cmp.Compare(a.Model, b.Model))
	})
	return result, nil
}

// Canvas also recognizes Gemini image aliases on OpenAI-compatible channels.
// This must not change the gateway's shared endpoint or pricing inference.
func isCanvasImageModel(name string) bool {
	name = strings.ToLower(strings.TrimSpace(name))
	for strings.HasPrefix(name, "[") {
		_, rest, found := strings.Cut(name, "]")
		if !found {
			break
		}
		name = strings.TrimSpace(rest)
	}
	if common.IsImageGenerationModel(name) || strings.HasPrefix(name, "nano-banana") {
		return true
	}
	return strings.HasPrefix(name, "gemini-") && (slices.Contains(strings.Split(name, "-"), "image") || strings.Contains(name, "nano-banana"))
}
