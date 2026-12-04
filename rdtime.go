package main

// +/− TEMPO NO BLOCO NO AR: o diretor pede "mais 2 minutos" e o operador (ou o
// próprio diretor, pelo link dele) aperta +1/+5 ou define quanto falta.
// Muda o roteiro de verdade: no modo DURAÇÃO a duração do bloco; no modo HORA DO
// DIA os horários dos blocos seguintes andam juntos (respeitando os 📌).

import (
	"fmt"
	"strings"
	"time"
)

func fmtDelta(s int) string {
	sign := "+"
	if s < 0 { sign, s = "−", -s }
	if s%60 == 0 { return fmt.Sprintf("%s%d min", sign, s/60) }
	return fmt.Sprintf("%s%d:%02d", sign, s/60, s%60)
}

// RundownTime: action "add" soma sec ao que falta no bloco no ar; "left" define
// quanto falta (sec). Sem programa rodando e sem roteiro de verdade, "left" vira
// um cronômetro avulso (bloco TEMPO). Devolve um aviso para mostrar, se houver.
func (h *Hub) RundownTime(action string, sec int, origin string) (string, error) {
	if action != "add" && action != "left" { return "", fmt.Errorf("ação inválida") }
	if sec < -12*3600 || sec > 12*3600 || (action == "left" && sec < 0) { return "", fmt.Errorf("tempo inválido") }
	h.mu.Lock()
	r := h.rundown
	if r == nil { r = &Rundown{Current: -1}; h.rundown = r }
	now := time.Now()
	running := r.Current >= 0 && !r.StartedAt.IsZero() && r.Ended.IsZero() && r.Current < len(r.Items)
	if !running {
		if action == "left" && sec > 0 && (len(r.Items) == 0 || defaultRundown(r.Items)) {
			r.Mode, r.End = "", ""
			r.Items = []RItem{{Title: "TEMPO", Dur: sec}}
			r.Current, r.StartedAt, r.BlockAt, r.Ended = 0, now, now, time.Time{}
			r.Log = []struct {
				Index int       `json:"index"`
				At    time.Time `json:"at"`
			}{{0, now}}
			h.dirty = true
			h.mu.Unlock()
			h.saveRundown()
			h.LogO(origin, "", "RACK MONITOR", "RELÓGIO", "info", "Cronômetro de "+fmtClockDur(sec), nil)
			return "", nil
		}
		h.mu.Unlock()
		return "", fmt.Errorf("o programa não está rodando — aperte ▶ INICIAR primeiro")
	}
	cur := r.Current
	title := r.Items[cur].Title
	elapsed := int(now.Sub(r.BlockAt).Seconds())
	note := ""
	var applied int
	if r.Mode != "hora" {
		it := &r.Items[cur]
		rem := 0
		if it.Dur > 0 { rem = it.Dur - elapsed }
		want := sec
		if action == "add" { want = rem + sec }
		d := elapsed + want
		if d < 1 { d = 1 }
		applied = d - elapsed - rem
		it.Dur = d
	} else {
		var err error
		applied, note, err = rdShiftHora(r, cur, action, sec, now)
		if err != nil { h.mu.Unlock(); return "", err }
	}
	h.dirty = true
	h.mu.Unlock()
	if applied == 0 && note == "" { return "", nil }
	h.saveRundown()
	if applied != 0 {
		h.LogO(origin, "", "RACK MONITOR", "RELÓGIO", "info", fmt.Sprintf("%s no bloco %s", fmtDelta(applied), title), nil)
	}
	return note, nil
}

func fmtClockDur(s int) string {
	if s >= 3600 { return fmt.Sprintf("%d:%02d:%02d", s/3600, s/60%60, s%60) }
	return fmt.Sprintf("%d:%02d", s/60, s%60)
}

// rdShiftHora: modo HORA DO DIA. Estica/encolhe o bloco no ar e refaz os horários
// seguintes com a mesma regra do editor: 📌 volta para a hora fixa sempre que cabe.
// Chamar com h.mu travado.
func rdShiftHora(r *Rundown, cur int, action string, sec int, now time.Time) (int, string, error) {
	n := len(r.Items)
	abs := make([]int, n) // segundos desde a meia-noite do 1º bloco (sem dar a volta)
	for i, it := range r.Items {
		t, ok := parseClock(it.At)
		if !ok { return 0, "", fmt.Errorf("bloco %d sem hora de início", i+1) }
		for i > 0 && t < abs[i-1] { t += 86400 }
		abs[i] = t
	}
	s0 := abs[0]
	endAbs, hasEnd := 0, strings.TrimSpace(r.End) != ""
	if hasEnd {
		e, _ := parseClock(r.End)
		for e < abs[n-1] { e += 86400 }
		endAbs = e
	}
	nowClk := now.Hour()*3600 + now.Minute()*60 + now.Second()
	signed := func(from, to int) int { // diferença na hora do dia, entre −12h e +12h
		d := ((to-from)%86400 + 86400) % 86400
		if d > 43200 { d -= 86400 }
		return d
	}
	last := cur == n-1
	// fim do bloco no ar hoje (hora do próximo, ou o FIM do programa)
	if last && !hasEnd {
		want := sec // conta para cima: +N ou DEFINIR contam a partir de agora
		if want <= 0 { return 0, "", fmt.Errorf("o último bloco não tem hora de fim — use DEFINIR TEMPO") }
		r.End = fmtClock(nowClk + want)
		return want, "", nil
	}
	oldEnd := endAbs
	if !last { oldEnd = abs[cur+1] }
	rem := signed(nowClk, oldEnd%86400)
	want := sec
	if action == "add" { want = rem + sec }
	delta := want - rem
	if delta == 0 { return 0, "", nil }
	durs := make([]int, n)
	for i := range durs {
		switch {
		case i+1 < n: durs[i] = abs[i+1] - abs[i]
		case hasEnd: durs[i] = endAbs - abs[i]
		}
	}
	durs[cur] += delta
	if durs[cur] < 1 { durs[cur] = 1 }
	t := s0
	newAbs := make([]int, n)
	for i, it := range r.Items {
		if i > 0 && it.Fix != "" {
			if fa, ok := parseClock(it.Fix); ok {
				for fa < s0 { fa += 86400 }
				if fa > t-durs[i-1] { t = fa }
			}
		}
		newAbs[i] = t
		t += durs[i]
	}
	for i := range r.Items { r.Items[i].At = fmtClock(newAbs[i]) }
	newEnd := t
	if hasEnd { r.End = fmtClock(t) }
	if !last { newEnd = newAbs[cur+1] }
	applied := newEnd - oldEnd
	note := ""
	if applied != delta && !last {
		nx := r.Items[cur+1]
		if nx.Fix != "" {
			note = fmt.Sprintf("O próximo bloco (%s) tem 📌 hora fixa às %s, então o tempo deste bloco não muda. Tire o 📌 no editor para estender.", nx.Title, nx.Fix)
		}
	}
	if _, end, items, err := normRundown(r.Mode, r.End, r.Items); err == nil { r.End, r.Items = end, items } else { return 0, "", err }
	return applied, note, nil
}
