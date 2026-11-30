package mailer

import (
	"bytes"
	"crypto/tls"
	"encoding/base64"
	"fmt"
	"mime"
	"net"
	"net/smtp"
	"strings"
	"time"
)

// Config describes an SMTP server. Encryption accepts "ssl", "starttls" or
// "none"; SSL uses an implicit TLS connection, usually on port 465.
type Config struct {
	Host       string
	Port       int
	Username   string
	Password   string
	From       string
	FromName   string
	Encryption string
	Timeout    time.Duration
}

func (c Config) addr() string {
	port := c.Port
	if port <= 0 {
		port = 587
	}
	return net.JoinHostPort(c.Host, fmt.Sprintf("%d", port))
}

func (c Config) tlsConfig() *tls.Config {
	host := c.Host
	return &tls.Config{ServerName: host, MinVersion: tls.VersionTLS12}
}

// Send delivers one HTML message to all recipients.
func Send(cfg Config, to []string, subject, html string) error {
	if strings.TrimSpace(cfg.Host) == "" {
		return fmt.Errorf("SMTP 服务器未配置")
	}
	if cfg.From == "" {
		cfg.From = cfg.Username
	}
	if cfg.From == "" {
		return fmt.Errorf("发件人地址未配置")
	}
	to = cleanRecipients(to)
	if len(to) == 0 {
		return fmt.Errorf("收件人地址为空")
	}
	timeout := cfg.Timeout
	if timeout <= 0 {
		timeout = 12 * time.Second
	}
	dialer := &net.Dialer{Timeout: timeout}

	var client *smtp.Client
	var err error
	switch strings.ToLower(cfg.Encryption) {
	case "ssl", "tls":
		var conn *tls.Conn
		conn, err = tls.DialWithDialer(dialer, "tcp", cfg.addr(), cfg.tlsConfig())
		if err != nil {
			return err
		}
		_ = conn.SetDeadline(time.Now().Add(timeout))
		client, err = smtp.NewClient(conn, cfg.Host)
	default:
		var conn net.Conn
		conn, err = dialer.Dial("tcp", cfg.addr())
		if err != nil {
			return err
		}
		_ = conn.SetDeadline(time.Now().Add(timeout))
		client, err = smtp.NewClient(conn, cfg.Host)
		if err == nil && strings.ToLower(cfg.Encryption) != "none" {
			if ok, _ := client.Extension("STARTTLS"); ok {
				err = client.StartTLS(cfg.tlsConfig())
			}
		}
	}
	if err != nil {
		return err
	}
	defer client.Close()

	if cfg.Username != "" {
		auth := smtp.PlainAuth("", cfg.Username, cfg.Password, cfg.Host)
		if err := client.Auth(auth); err != nil {
			return err
		}
	}
	if err := client.Mail(cfg.From); err != nil {
		return err
	}
	for _, rcpt := range to {
		if err := client.Rcpt(rcpt); err != nil {
			return err
		}
	}
	w, err := client.Data()
	if err != nil {
		return err
	}
	if _, err := w.Write(buildMessage(cfg, to, subject, html)); err != nil {
		return err
	}
	if err := w.Close(); err != nil {
		return err
	}
	return client.Quit()
}

func cleanRecipients(in []string) []string {
	seen := map[string]bool{}
	out := make([]string, 0, len(in))
	for _, raw := range in {
		addr := strings.TrimSpace(raw)
		if addr == "" || !strings.Contains(addr, "@") || seen[addr] {
			continue
		}
		seen[addr] = true
		out = append(out, addr)
	}
	return out
}

func buildMessage(cfg Config, to []string, subject, html string) []byte {
	var b bytes.Buffer
	from := cfg.From
	if cfg.FromName != "" {
		from = fmt.Sprintf("%s <%s>", mime.BEncoding.Encode("UTF-8", cfg.FromName), cfg.From)
	}
	fmt.Fprintf(&b, "From: %s\r\n", from)
	fmt.Fprintf(&b, "To: %s\r\n", strings.Join(to, ", "))
	fmt.Fprintf(&b, "Subject: %s\r\n", mime.QEncoding.Encode("UTF-8", subject))
	fmt.Fprintf(&b, "Date: %s\r\n", time.Now().Format(time.RFC1123Z))
	fmt.Fprintf(&b, "MIME-Version: 1.0\r\n")
	fmt.Fprintf(&b, "Content-Type: text/html; charset=UTF-8\r\n")
	fmt.Fprintf(&b, "Content-Transfer-Encoding: base64\r\n")
	fmt.Fprintf(&b, "Auto-Submitted: auto-generated\r\n\r\n")

	encoded := base64.StdEncoding.EncodeToString([]byte(html))
	for len(encoded) > 76 {
		b.WriteString(encoded[:76])
		b.WriteString("\r\n")
		encoded = encoded[76:]
	}
	b.WriteString(encoded)
	b.WriteString("\r\n")
	return b.Bytes()
}
