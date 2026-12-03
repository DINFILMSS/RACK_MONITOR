package main

// ROTEIRO POR FOTO: manda a foto do roteiro impresso para o Claude (API da Anthropic)
// e recebe os blocos já separados (título, hora de início, duração). O painel mostra
// o resultado para conferir antes de usar. Precisa de internet e de uma chave da API
// (CONFIGURAÇÃO → ROTEIRO POR FOTO, ou a variável de ambiente ANTHROPIC_API_KEY).

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/anthropics/anthropic-sdk-go/v2"
	"github.com/anthropics/anthropic-sdk-go/v2/option"
)

const photoModel = "claude-opus-5-5"

type photoBlock struct {
	Title string `json:"title"`
	At    string `json:"at"`
	Dur   string `json:"dur"`
}

type photoRundown struct {
	Mode   string       `json:"mode"`
	End    string       `json:"end"`
	Blocks []photoBlock `json:"blocks"`
	Note   string       `json:"note"`
}

var photoSchema = map[string]any{
	"type":                 "object",
	"additionalProperties": false,
	"required":             []string{"mode", "end", "blocks", "note"},
	"properties": map[string]any{
		"mode": map[string]any{"type": "string", "enum": []string{"hora", "duracao"},
			"description": `"hora" se o roteiro organiza os blocos pela hora do dia em que entram; "duracao" se só tem a duração de cada bloco.`},
		"end": map[string]any{"type": "string", "description": `Hora do fim do programa (HH:MM) se aparecer na folha; senão "".`},
		"blocks": map[string]any{"type": "array", "items": map[string]any{
			"type":                 "object",
			"additionalProperties": false,
			"required":             []string{"title", "at", "dur"},
			"properties": map[string]any{
				"title": map[string]any{"type": "string", "description": "Nome do bloco como está na folha."},
				"at":    map[string]any{"type": "string", "description": `Hora do dia em que o bloco entra, HH:MM ou HH:MM:SS; "" se a folha não mostra.`},
				"dur":   map[string]any{"type": "string", "description": `Duração do bloco, M:SS ou H:MM:SS; "" se a folha não mostra.`},
			},
		}},
		"note": map[string]any{"type": "string", "description": `Aviso curto em português sobre algo ilegível ou duvidoso; "" se estiver tudo claro.`},
	},
}

const photoPrompt = `Você lê fotos de roteiros (rundown / espelho) impressos de programas de TV, eventos e transmissões ao vivo, e devolve os blocos para o relógio do operador.

Cada linha da grade que representa um momento do programa vira um bloco, na ordem da folha. Ignore cabeçalhos, logotipos, rodapés, totais e colunas técnicas (câmera, VT, GC, áudio, observações), a não ser que o nome do bloco dependa delas. Use no título o nome do momento como está escrito, sem inventar nem completar palavras; se houver numeração do bloco, deixe-a de fora do título.

Preencha "at" quando a folha mostra a hora do dia em que o bloco entra, e "dur" quando mostra quanto o bloco dura. Se a folha tem as duas, preencha as duas. Não calcule valores que não estão escritos. Se algo estiver ilegível, deixe o campo vazio e diga em "note". Se a foto não for de um roteiro, devolva blocks vazio e explique em "note".`

func (h *Hub) photoKey() string {
	cfgMu.RLock(); k := h.cfg.AIKey; cfgMu.RUnlock()
	if k != "" { return k }
	return os.Getenv("ANTHROPIC_API_KEY")
}

// RundownFromPhoto lê uma foto (data URL ou base64) e devolve os blocos encontrados.
func (h *Hub) RundownFromPhoto(ctx context.Context, image string) (*photoRundown, error) {
	key := h.photoKey()
	if key == "" {
		return nil, fmt.Errorf("Falta a CHAVE DA API em CONFIGURAÇÃO → ROTEIRO POR FOTO. Sem ela, use COLAR TEXTO.")
	}
	media, data := "image/jpeg", image
	if strings.HasPrefix(image, "data:") {
		i := strings.Index(image, ",")
		if i < 0 { return nil, fmt.Errorf("imagem inválida") }
		media = strings.TrimSuffix(strings.TrimPrefix(image[:i], "data:"), ";base64")
		data = image[i+1:]
	}
	switch media {
	case "image/jpeg", "image/png", "image/webp", "image/gif":
	default:
		return nil, fmt.Errorf("formato de imagem não aceito (%s): use JPG ou PNG", media)
	}
	if _, err := base64.StdEncoding.DecodeString(data); err != nil { return nil, fmt.Errorf("imagem inválida") }

	client := anthropic.NewClient(option.WithAPIKey(key))
	ctx, cancel := context.WithTimeout(ctx, 3*time.Minute)
	defer cancel()
	resp, err := client.Beta.Messages.New(ctx, anthropic.BetaMessageNewParams{
		Model:     photoModel,
		MaxTokens: 16000,
		// se a IA recusar por engano, o servidor da Anthropic tenta de novo com outro modelo
		Betas:     []anthropic.AnthropicBeta{anthropic.AnthropicBetaServerSideFallback2026_07_01},
		Fallbacks: anthropic.BetaFallbacksParamOfDefault(),
		OutputConfig: anthropic.BetaOutputConfigParam{
			Effort: anthropic.BetaOutputConfigEffortMedium,
			Format: anthropic.BetaJSONOutputFormatParam{Schema: photoSchema},
		},
		System: []anthropic.BetaTextBlockParam{{Text: photoPrompt}},
		Messages: []anthropic.BetaMessageParam{anthropic.NewBetaUserMessage(
			anthropic.NewBetaImageBlock(anthropic.BetaBase64ImageSourceParam{Data: data, MediaType: anthropic.BetaBase64ImageSourceMediaType(media)}),
			anthropic.NewBetaTextBlock("Monte o roteiro desta foto."),
		)},
	})
	if err != nil { return nil, photoErr(err) }
	switch resp.StopReason {
	case anthropic.BetaStopReasonRefusal:
		return nil, fmt.Errorf("a IA não quis ler esta imagem. Tente outra foto ou use COLAR TEXTO")
	case anthropic.BetaStopReasonMaxTokens:
		return nil, fmt.Errorf("o roteiro é grande demais para uma foto só: fotografe em partes e use ADICIONAR NO FIM")
	}
	var txt strings.Builder
	for _, b := range resp.Content {
		if t, ok := b.AsAny().(anthropic.BetaTextBlock); ok { txt.WriteString(t.Text) }
	}
	var out photoRundown
	if err := json.Unmarshal([]byte(txt.String()), &out); err != nil {
		return nil, fmt.Errorf("a IA respondeu num formato inesperado; tente de novo")
	}
	if out.Blocks == nil { out.Blocks = []photoBlock{} }
	return &out, nil
}

// photoErr traduz os erros da API para o operador.
func photoErr(err error) error {
	var apierr *anthropic.Error
	if errors.As(err, &apierr) {
		switch apierr.StatusCode {
		case 401, 403:
			return fmt.Errorf("CHAVE DA API recusada pela Anthropic: confira a chave em CONFIGURAÇÃO → ROTEIRO POR FOTO")
		case 413:
			return fmt.Errorf("foto grande demais")
		case 429:
			return fmt.Errorf("limite de uso da API atingido; tente de novo em um minuto")
		case 400:
			return fmt.Errorf("a API recusou o pedido: %s", apierr.Error())
		default:
			if apierr.StatusCode >= 500 { return fmt.Errorf("o serviço da Anthropic está instável agora; tente de novo") }
		}
		return fmt.Errorf("erro da API (%d)", apierr.StatusCode)
	}
	if errors.Is(err, context.DeadlineExceeded) { return fmt.Errorf("a IA demorou demais para responder; tente de novo") }
	return fmt.Errorf("não consegui falar com a Anthropic: este computador está na internet?")
}

func (h *Hub) rundownPhoto(w http.ResponseWriter, r *http.Request) {
	var b struct{ Image string `json:"image"` }
	if !readJSON(w, r, &b) { return }
	res, err := h.RundownFromPhoto(r.Context(), b.Image)
	if err != nil {
		h.LogO(originOf(r), "", "RACK MONITOR", "ROTEIRO POR FOTO", "warn", err.Error(), nil)
		httpErr(w, 400, err.Error())
		return
	}
	h.LogO(originOf(r), "", "RACK MONITOR", "ROTEIRO POR FOTO", "info", fmt.Sprintf("%d blocos lidos da foto", len(res.Blocks)), nil)
	writeJSON(w, res)
}
