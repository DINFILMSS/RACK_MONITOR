package main

import (
	"testing"
	"time"
)

func TestRundownTimeDuracao(t *testing.T) {
	h := &Hub{}
	now := time.Now()
	h.rundown = &Rundown{Items: []RItem{{Title: "A", Dur: 600}, {Title: "B", Dur: 300}}, Current: 0, StartedAt: now.Add(-120 * time.Second), BlockAt: now.Add(-120 * time.Second)}
	if _, err := h.RundownTime("add", 120, ""); err != nil { t.Fatal(err) }
	if d := h.rundown.Items[0].Dur; d != 720 { t.Fatalf("dur %d, queria 720", d) }
	if _, err := h.RundownTime("left", 60, ""); err != nil { t.Fatal(err) }
	if d := h.rundown.Items[0].Dur; d < 179 || d > 181 { t.Fatalf("dur %d, queria ~180", d) }
	// cronômetro avulso: sem programa rodando e só com o roteiro sugerido
	h.rundown = &Rundown{Current: -1, Items: []RItem{{Title: "ABERTURA", Dur: 120}, {Title: "BLOCO 1", Dur: 900}, {Title: "INTERVALO", Dur: 300}}}
	if _, err := h.RundownTime("left", 300, ""); err != nil { t.Fatal(err) }
	if r := h.rundown; r.Current != 0 || len(r.Items) != 1 || r.Items[0].Dur != 300 { t.Fatalf("cronômetro avulso errado: %+v", r) }
	// roteiro de verdade parado: não mexe
	h.rundown = &Rundown{Current: -1, Items: []RItem{{Title: "X", Dur: 60}}}
	if _, err := h.RundownTime("add", 60, ""); err == nil { t.Fatal("devia recusar com o programa parado") }
}

func TestRundownTimeHora(t *testing.T) {
	h := &Hub{}
	now := time.Now()
	c := now.Hour()*3600 + now.Minute()*60 + now.Second()
	at := func(off int) string { return fmtClock(c + off) }
	mk := func(fixC bool) {
		it := []RItem{{Title: "A", At: at(-300)}, {Title: "B", At: at(600)}, {Title: "C", At: at(1200)}}
		if fixC { it[2].Fix = it[2].At }
		_, end, items, err := normRundown("hora", at(1800), it)
		if err != nil { t.Fatal(err) }
		h.rundown = &Rundown{Mode: "hora", End: end, Items: items, Current: 0, StartedAt: now.Add(-300 * time.Second), BlockAt: now.Add(-300 * time.Second)}
	}
	mk(false)
	if _, err := h.RundownTime("add", 120, ""); err != nil { t.Fatal(err) }
	r := h.rundown
	if r.Items[1].At != at(720) || r.Items[2].At != at(1320) || r.End != at(1920) { t.Fatalf("horários: %s %s fim %s", r.Items[1].At, r.Items[2].At, r.End) }
	// 📌 em C: B encolhe, C e o fim ficam
	mk(true)
	if _, err := h.RundownTime("add", 120, ""); err != nil { t.Fatal(err) }
	r = h.rundown
	if r.Items[1].At != at(720) || r.Items[2].At != at(1200) || r.End != at(1800) { t.Fatalf("com 📌: %s %s fim %s", r.Items[1].At, r.Items[2].At, r.End) }
	// DEFINIR 3 min no bloco A
	mk(false)
	if _, err := h.RundownTime("left", 180, ""); err != nil { t.Fatal(err) }
	if a := h.rundown.Items[1].At; a != at(180) && a != at(181) { t.Fatalf("definir: %s", h.rundown.Items[1].At) }
	// próximo bloco com 📌: avisa que não mudou
	mk(false)
	h.rundown.Items[1].Fix = h.rundown.Items[1].At
	note, err := h.RundownTime("add", 120, "")
	if err != nil || note == "" || h.rundown.Items[1].At != at(600) { t.Fatalf("📌 seguinte: note=%q at=%s err=%v", note, h.rundown.Items[1].At, err) }
}
