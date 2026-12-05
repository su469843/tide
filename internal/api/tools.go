package api

import (
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"

	"golang.org/x/net/idna"
	"golang.org/x/net/publicsuffix"
)

var errUnexpectedStatus = errors.New("unexpected rdap status")

type whoisResult struct {
	Domain      string   `json:"domain"`
	Registrar   string   `json:"registrar,omitempty"`
	Registrant  string   `json:"registrant,omitempty"`
	Statuses    []string `json:"statuses"`
	Registered  string   `json:"registered,omitempty"`
	Updated     string   `json:"updated,omitempty"`
	Expires     string   `json:"expires,omitempty"`
	Nameservers []string `json:"nameservers"`
	Source      string   `json:"source"`
	LookedUpAt  string   `json:"lookedUpAt"`
}

type rdapEvent struct {
	EventAction string `json:"eventAction"`
	EventDate   string `json:"eventDate"`
}

type rdapNameserver struct {
	LDHName string `json:"ldhName"`
}

type rdapEntity struct {
	Roles      []string          `json:"roles"`
	VCardArray []json.RawMessage `json:"vcardArray"`
	Entities   []rdapEntity      `json:"entities,omitempty"`
}

type rdapResponse struct {
	LDHName     string           `json:"ldhName"`
	Status      []string         `json:"status"`
	Events      []rdapEvent      `json:"events"`
	Nameservers []rdapNameserver `json:"nameservers"`
	Entities    []rdapEntity     `json:"entities"`
}

func (s *Server) whoisLookup(w http.ResponseWriter, r *http.Request) {
	domain, okDomain := normalizeWhoisDomain(r.URL.Query().Get("domain"))
	if !okDomain {
		fail(w, http.StatusBadRequest, "请输入有效的域名")
		return
	}

	cacheKey := "whois:" + domain
	var cached whoisResult
	if s.cacheGetJSON(r.Context(), cacheKey, &cached) {
		ok(w, cached)
		return
	}

	result, err := fetchRDAP(r, domain)
	if err != nil {
		fail(w, http.StatusBadGateway, "暂时无法查询该域名的 WHOIS 信息")
		return
	}
	result.LookedUpAt = time.Now().UTC().Format(time.RFC3339)
	s.cacheSetJSON(r.Context(), cacheKey, result, 10*time.Minute)
	ok(w, result)
}

func normalizeWhoisDomain(raw string) (string, bool) {
	value := strings.TrimSpace(raw)
	if value == "" {
		return "", false
	}
	if strings.Contains(value, "://") {
		u, err := url.Parse(value)
		if err != nil {
			return "", false
		}
		value = u.Hostname()
	}
	value = strings.TrimSuffix(strings.ToLower(value), ".")
	value = strings.TrimPrefix(value, "www.")
	if value == "" || net.ParseIP(value) != nil {
		return "", false
	}
	ascii, err := idna.Lookup.ToASCII(value)
	if err != nil || ascii == "" || len(ascii) > 253 {
		return "", false
	}
	ascii = strings.ToLower(ascii)
	if strings.ContainsAny(ascii, "/\\?#@: ") {
		return "", false
	}
	domain, err := publicsuffix.EffectiveTLDPlusOne(ascii)
	if err != nil {
		return "", false
	}
	if !validDomainLabels(domain) {
		return "", false
	}
	return domain, true
}

func validDomainLabels(domain string) bool {
	labels := strings.Split(domain, ".")
	if len(labels) < 2 {
		return false
	}
	for _, label := range labels {
		if label == "" || len(label) > 63 {
			return false
		}
		for i, ch := range label {
			if ch >= 'a' && ch <= 'z' || ch >= '0' && ch <= '9' || ch == '-' {
				if ch == '-' && (i == 0 || i == len(label)-1) {
					return false
				}
				continue
			}
			return false
		}
	}
	return true
}

func fetchRDAP(r *http.Request, domain string) (whoisResult, error) {
	ctx := r.Context()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://rdap.org/domain/"+url.PathEscape(domain), nil)
	if err != nil {
		return whoisResult{}, err
	}
	req.Header.Set("Accept", "application/rdap+json, application/json")
	req.Header.Set("User-Agent", "Tide/"+appVersion+" WHOIS")

	client := &http.Client{Timeout: 8 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return whoisResult{}, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return whoisResult{}, errUnexpectedStatus
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return whoisResult{}, err
	}
	var data rdapResponse
	if err := json.Unmarshal(body, &data); err != nil {
		return whoisResult{}, err
	}
	return shapeWhois(domain, data), nil
}

func shapeWhois(domain string, data rdapResponse) whoisResult {
	result := whoisResult{Domain: domain, Source: "RDAP", Statuses: make([]string, 0, len(data.Status)), Nameservers: make([]string, 0, len(data.Nameservers))}
	for _, status := range data.Status {
		if trimmed := strings.TrimSpace(status); trimmed != "" {
			result.Statuses = append(result.Statuses, trimmed)
		}
	}
	for _, event := range data.Events {
		switch strings.ToLower(event.EventAction) {
		case "registration":
			result.Registered = event.EventDate
		case "last changed", "last update":
			if result.Updated == "" {
				result.Updated = event.EventDate
			}
		case "expiration":
			result.Expires = event.EventDate
		}
	}
	for _, ns := range data.Nameservers {
		if name := strings.TrimSpace(ns.LDHName); name != "" {
			result.Nameservers = append(result.Nameservers, strings.ToLower(name))
		}
	}
	result.Registrar, result.Registrant = whoisEntities(data.Entities)
	return result
}

func whoisEntities(entities []rdapEntity) (registrar, registrant string) {
	for _, entity := range entities {
		name := vcardName(entity.VCardArray)
		for _, role := range entity.Roles {
			switch strings.ToLower(role) {
			case "registrar":
				if registrar == "" {
					registrar = name
				}
			case "registrant":
				if registrant == "" {
					registrant = name
				}
			}
		}
		childRegistrar, childRegistrant := whoisEntities(entity.Entities)
		if registrar == "" {
			registrar = childRegistrar
		}
		if registrant == "" {
			registrant = childRegistrant
		}
	}
	return registrar, registrant
}

func vcardName(raw []json.RawMessage) string {
	if len(raw) < 2 {
		return ""
	}
	var entries []json.RawMessage
	if err := json.Unmarshal(raw[1], &entries); err != nil {
		return ""
	}
	var org, fn string
	for _, entryRaw := range entries {
		var entry []json.RawMessage
		if err := json.Unmarshal(entryRaw, &entry); err != nil || len(entry) < 4 {
			continue
		}
		var key, value string
		if json.Unmarshal(entry[0], &key) != nil {
			continue
		}
		if json.Unmarshal(entry[3], &value) != nil {
			if arr := vcardValueList(entry[3]); len(arr) > 0 {
				value = arr[0]
			} else {
				continue
			}
		}
		switch strings.ToLower(key) {
		case "fn":
			fn = strings.TrimSpace(value)
		case "org":
			org = strings.TrimSpace(value)
		}
	}
	if org != "" {
		return org
	}
	return fn
}

func vcardValueList(raw json.RawMessage) []string {
	var list []any
	if err := json.Unmarshal(raw, &list); err != nil {
		return nil
	}
	out := make([]string, 0, len(list))
	for _, item := range list {
		if text, ok := item.(string); ok && strings.TrimSpace(text) != "" {
			out = append(out, strings.TrimSpace(text))
		}
	}
	return out
}
