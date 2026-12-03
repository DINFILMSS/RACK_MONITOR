package main

// Acesso pela rede.
//
//   - SENHA DO PAINEL (opcional): com ela definida, os outros aparelhos da rede só
//     veem o painel depois de digitá-la uma vez (o aparelho fica lembrado). O
//     computador do rack (localhost) nunca pede.
//   - LINK DO DIRETOR: http://IP:PORTA/d/<chave> abre só o RELÓGIO/ROTEIRO. O
//     servidor só entrega a esse aparelho o estado do roteiro e só aceita os
//     comandos do roteiro. Gerar um link novo derruba o anterior.
//
// O acesso lembrado é um cookie assinado (HMAC) que inclui a senha do painel ou a
// chave do diretor: trocar a senha ou o link invalida os aparelhos antigos.

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"
)

const (
	roleNone = "login" // precisa da senha do painel
	roleDir  = "diretor"
	roleFull = "painel"
)

const accessCookie = "rackdon_acesso"

func randKey(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return base64.RawURLEncoding.EncodeToString(b)
}

// accessSecrets devolve a chave de assinatura (criada na primeira vez), a senha do
// painel e a chave do diretor.
func (h *Hub) accessSecrets() (sk, panel, dir string) {
	cfgMu.RLock()
	sk, panel, dir = h.cfg.SessionKey, h.cfg.PanelPIN, h.cfg.DirectorKey
	cfgMu.RUnlock()
	if sk != "" { return }
	cfgMu.Lock()
	if h.cfg.SessionKey == "" {
		h.cfg.SessionKey = randKey(32)
		if h.paths.Config != "" { _ = saveConfig(h.paths, h.cfg) }
	}
	sk, panel, dir = h.cfg.SessionKey, h.cfg.PanelPIN, h.cfg.DirectorKey
	cfgMu.Unlock()
	return
}

func accessMAC(sk, role, secret string, iat int64) string {
	m := hmac.New(sha256.New, []byte(sk))
	fmt.Fprintf(m, "%s|%d|%s", role, iat, secret)
	return base64.RawURLEncoding.EncodeToString(m.Sum(nil))
}

func signAccess(sk, role, secret string) string {
	iat := time.Now().Unix()
	return role + "." + strconv.FormatInt(iat, 10) + "." + accessMAC(sk, role, secret, iat)
}

// cookieRole: papel gravado no cookie, se a assinatura ainda vale.
func cookieRole(r *http.Request, sk, panel, dir string) string {
	c, err := r.Cookie(accessCookie)
	if err != nil { return "" }
	p := strings.Split(c.Value, ".")
	if len(p) != 3 { return "" }
	iat, err := strconv.ParseInt(p[1], 10, 64)
	if err != nil { return "" }
	secret := ""
	switch p[0] {
	case roleFull:
		if panel == "" { return "" }
		secret = panel
	case roleDir:
		if dir == "" { return "" }
		secret = dir
	default:
		return ""
	}
	if !hmac.Equal([]byte(p[2]), []byte(accessMAC(sk, p[0], secret, iat))) { return "" }
	return p[0]
}

// roleOf: o que este aparelho pode ver.
func (h *Hub) roleOf(r *http.Request) string {
	if isLocal(r) { return roleFull }
	sk, panel, dir := h.accessSecrets()
	if role := cookieRole(r, sk, panel, dir); role != "" { return role }
	if panel == "" { return roleFull }
	return roleNone
}

func setAccess(w http.ResponseWriter, value string, days int) {
	http.SetCookie(w, &http.Cookie{Name: accessCookie, Value: value, Path: "/", MaxAge: days * 86400, HttpOnly: true, SameSite: http.SameSiteLaxMode})
}

func clearAccess(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{Name: accessCookie, Value: "", Path: "/", MaxAge: -1, HttpOnly: true, SameSite: http.SameSiteLaxMode})
}

// openRoute: liberado sem senha (tela de login e atalhos do Companion/Stream Deck).
func openRoute(r *http.Request) bool {
	p := r.URL.Path
	switch r.Method {
	case http.MethodGet:
		switch {
		case p == "/api/whoami", p == "/api/marker", p == "/api/checklist/run",
			strings.HasPrefix(p, "/api/rundown/"), strings.HasPrefix(p, "/api/recwatch/"):
			return true
		}
	case http.MethodPost:
		return p == "/api/login" || p == "/api/logout"
	}
	return false
}

// directorRoute: o que o link do diretor pode usar.
func directorRoute(r *http.Request) bool {
	p := r.URL.Path
	switch r.Method {
	case http.MethodGet:
		return p == "/sse"
	case http.MethodPut:
		return p == "/api/rundown"
	case http.MethodPost:
		return strings.HasPrefix(p, "/api/rundown/")
	}
	return false
}

func (h *Hub) login(w http.ResponseWriter, r *http.Request) {
	var b struct{ Pin string `json:"pin"` }
	if !readJSON(w, r, &b) { return }
	sk, panel, _ := h.accessSecrets()
	if panel == "" { writeJSON(w, ok()); return }
	if msg := checkSecret(r, panel, strings.TrimSpace(b.Pin), "Senha do painel incorreta."); msg != "" {
		h.LogO(originOf(r), "", "RACK MONITOR", "SENHA DO PAINEL", "warn", msg, nil)
		httpErr(w, 401, msg)
		return
	}
	setAccess(w, signAccess(sk, roleFull, panel), 365)
	h.LogO(originOf(r), "", "RACK MONITOR", "ACESSO AO PAINEL", "info", "Aparelho "+clientName(r)+" entrou com a senha do painel", nil)
	writeJSON(w, ok())
}

// GET /d/{chave}: abre o relógio no aparelho do diretor.
func (h *Hub) directorLink(w http.ResponseWriter, r *http.Request) {
	sk, _, dir := h.accessSecrets()
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	if dir == "" {
		w.WriteHeader(403)
		fmt.Fprint(w, accessPage("Link do diretor desligado", "Peça um link novo ao operador do RACK MONITOR."))
		return
	}
	if msg := checkSecret(r, dir, r.PathValue("key"), "x"); msg != "" {
		w.WriteHeader(403)
		fmt.Fprint(w, accessPage("Link do diretor inválido", "Este link foi trocado ou desligado. Peça o link novo ao operador do RACK MONITOR."))
		return
	}
	setAccess(w, signAccess(sk, roleDir, dir), 30)
	h.LogO(originOf(r), "", "RACK MONITOR", "LINK DO DIRETOR", "info", "Relógio aberto pelo link do diretor ("+clientName(r)+")", nil)
	http.Redirect(w, r, "/#/relogio", http.StatusFound)
}

func accessPage(title, msg string) string {
	return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RACK MONITOR</title>
<body style="background:#050607;color:#eee;font:16px system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;text-align:center">
<div><img src="/logo.png" alt="" style="width:160px"><h2 style="color:#2bf026">` + title + `</h2><p>` + msg + `</p></div>`
}

// POST /api/director {action: "get" | "new" | "off"} — rota de administrador.
func (h *Hub) directorAdmin(w http.ResponseWriter, r *http.Request) {
	var b struct{ Action string `json:"action"` }
	if !readJSON(w, r, &b) { return }
	h.accessSecrets() // garante a chave de assinatura
	cfgMu.Lock()
	switch b.Action {
	case "new":
		h.cfg.DirectorKey = randKey(18)
	case "off":
		h.cfg.DirectorKey = ""
	case "get", "":
	default:
		cfgMu.Unlock(); httpErr(w, 400, "ação inválida"); return
	}
	var err error
	if b.Action == "new" || b.Action == "off" { err = saveConfig(h.paths, h.cfg) }
	key, lock := h.cfg.DirectorKey, h.cfg.PanelPIN != ""
	cfgMu.Unlock()
	if err != nil { httpErr(w, 500, err.Error()); return }
	switch b.Action {
	case "new": h.LogO(originOf(r), "", "RACK MONITOR", "LINK DO DIRETOR", "info", "Link do diretor novo (o anterior parou de funcionar)", nil)
	case "off": h.LogO(originOf(r), "", "RACK MONITOR", "LINK DO DIRETOR", "info", "Link do diretor desligado", nil)
	}
	writeJSON(w, map[string]any{"key": key, "ips": localIPs(), "panelLock": lock})
}
