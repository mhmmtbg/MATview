package main

import (
	"bytes"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// parça parça ekleyerek yazma ve izin dışı yolların reddi
func TestFsBridgeWrite(t *testing.T) {
	b := startFsBridge()
	dir := t.TempDir()
	if !b.allow(dir) {
		t.Fatal("klasöre izin verilmedi")
	}
	p := filepath.Join(dir, "a.mat")
	put := func(path string, a int, body []byte) int {
		u := fmt.Sprintf("http://127.0.0.1:%d/write?t=%s&a=%d&p=%s", b.port, b.token, a, path)
		req, _ := http.NewRequest(http.MethodPut, u, bytes.NewReader(body))
		r, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		r.Body.Close()
		return r.StatusCode
	}
	big := bytes.Repeat([]byte{7}, 3<<20)
	if put(p, 0, []byte("abc")) != 204 || put(p, 1, big) != 204 || put(p, 1, []byte("z")) != 204 {
		t.Fatal("yazma başarısız")
	}
	got, _ := os.ReadFile(p)
	if len(got) != 3+len(big)+1 || string(got[:3]) != "abc" || got[len(got)-1] != 'z' {
		t.Fatalf("içerik yanlış: %d", len(got))
	}
	rm := func(path string) int {
		r, err := http.Post(fmt.Sprintf("http://127.0.0.1:%d/remove?t=%s&p=%s", b.port, b.token, path), "", nil)
		if err != nil {
			t.Fatal(err)
		}
		r.Body.Close()
		return r.StatusCode
	}
	if rm(p) != 204 {
		t.Fatal("silme başarısız")
	}
	if _, err := os.Stat(p); !os.IsNotExist(err) {
		t.Fatal("dosya silinmedi")
	}
	if rm(dir) != 204 {
		t.Fatal("klasör isteği")
	}
	if _, err := os.Stat(dir); err != nil {
		t.Fatal("klasör silinmemeli")
	}
	if rm(filepath.Join(filepath.Dir(dir), "x")) != 403 {
		t.Fatal("izin dışı silme kabul edildi")
	}
	if put(filepath.Join(filepath.Dir(dir), "x.mat"), 0, []byte("x")) != 403 {
		t.Fatal("izin dışı yol kabul edildi")
	}
}

// MATVIEW_FS_SERVE=<klasör> ile çalıştırılınca yazıcı açık kalır (Playwright uçtan uca testi için): "FS PORT TOKEN" yazar
func TestFsServe(t *testing.T) {
	d := os.Getenv("MATVIEW_FS_SERVE")
	if d == "" {
		t.Skip()
	}
	b := startFsBridge()
	b.allow(d)
	fmt.Printf("FS %d %s\n", b.port, b.token)
	os.Stdout.Sync()
	time.Sleep(10 * time.Minute)
}

// izinli klasörün içindeki sembolik bağ (Windows'ta junction) üzerinden dışarıya yazılamaz; yanlış anahtar reddedilir
func TestFsBridgeSymlinkEscape(t *testing.T) {
	b := startFsBridge()
	root, out := t.TempDir(), t.TempDir()
	if !b.allow(root) {
		t.Fatal("izin")
	}
	if err := os.Symlink(out, filepath.Join(root, "bag")); err != nil {
		t.Skip("sembolik bağ oluşturulamadı:", err)
	}
	if err := os.Symlink(filepath.Join(out, "hedef.mat"), filepath.Join(root, "dosyabag.mat")); err != nil {
		t.Skip(err)
	}
	put := func(path, tok string) int {
		u := fmt.Sprintf("http://127.0.0.1:%d/write?t=%s&p=%s", b.port, tok, path)
		req, _ := http.NewRequest(http.MethodPut, u, bytes.NewReader([]byte("x")))
		r, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		r.Body.Close()
		return r.StatusCode
	}
	if c := put(filepath.Join(root, "bag", "a.mat"), b.token); c != 403 {
		t.Fatal("bağ klasörü üzerinden dışarı yazıldı:", c)
	}
	if c := put(filepath.Join(root, "bag", "alt", "b.mat"), b.token); c != 403 {
		t.Fatal("bağ altındaki yeni klasöre yazıldı:", c)
	}
	if c := put(filepath.Join(root, "dosyabag.mat"), b.token); c != 403 {
		t.Fatal("dosya bağı üzerinden dışarı yazıldı:", c)
	}
	if _, err := os.Stat(filepath.Join(out, "a.mat")); err == nil {
		t.Fatal("dışarıda dosya oluştu")
	}
	if c := put(filepath.Join(root, "yeni", "c.mat"), b.token); c != 204 {
		t.Fatal("izinli yeni alt klasöre yazılamadı:", c)
	}
	last := "0" // gerçek anahtar 0 ile bitiyorsa farklı bir karakter: aksi hâlde anahtar aynı kalır
	if b.token[len(b.token)-1] == '0' {
		last = "1"
	}
	if c := put(filepath.Join(root, "d.mat"), b.token[:len(b.token)-1]+last); c != 403 {
		t.Fatal("yanlış anahtar kabul edildi")
	}
}
