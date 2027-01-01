#!/bin/bash
# Tüm testleri çalıştırır (yalnız sentetik veri; kullanıcı verisi gerekmez).
#   bash test/run_tests.sh            tümü (paralel: JOBS=çekirdek sayısı)
#   bash test/run_tests.sh hizli      yalnız birim + çözüm (binary → .mat) testleri, tarayıcı testleri yok (~1-2 dk)
#   JOBS=1 bash test/run_tests.sh     sıralı
#   TEST_TIMEOUT=600                  test başına süre sınırı (sn); aşan test HATA sayılır (takılan test tüm koşuyu bekletmez)
# Tarayıcı (Playwright) testleri zamanlamaya duyarlıdır: başarısız olan bir kez yeniden denenir; yeniden denemede geçen
# "KARARSIZ" olarak raporlanır (başarısızlık sayılmaz, ama listelenir).
cd "$(dirname "$0")/.." || exit 1
python3 build.py >/dev/null || { echo "HATA  build"; exit 1; }
MODE="${1:-tum}"; JOBS="${JOBS:-$(nproc 2>/dev/null || echo 2)}"
OUT=$(mktemp -d /tmp/_mvtest.XXXX); fail=0; flaky=""

python3 - <<'PY'
h=open('dist/matview.html').read(); i=h.rindex('<script>')+8; j=h.rindex('</script>'); open('/tmp/_bundle.js','w').write(h[i:j])
PY
seq_run() { local n="$1"; shift; if out=$("$@" 2>&1); then echo "OK    $n"; else echo "HATA  $n"; echo "$out" | tail -5 | sed 's/^/      /'; fail=$((fail+1)); fi; }
seq_run sozdizimi node --check /tmp/_bundle.js
seq_run global_adlar python3 test/lint_globals.py
if command -v go >/dev/null 2>&1; then seq_run baslatici bash -c 'cd launcher && GOFLAGS=-mod=vendor go test ./... && GOOS=windows GOARCH=amd64 GOFLAGS=-mod=vendor go build -o /dev/null .'; fi

# test verileri (sentetik)
for m in make_h5 make_tdms make_nest make_unvb make_tdms_daq make_mdf make_frame make_tree make_mdf3; do python3 test/$m.py >/dev/null 2>&1; done
node test/make_tlm.js /tmp/_mv_tlm >/dev/null 2>&1

# paralel koşucu: "ad komut…" satırları; her testin çıktısı ayrı dosyada, sonuçlar listedeki sırayla yazılır
par_run() {   # $1 = yeniden deneme (0/1), stdin: "ad<TAB>komut"
  local retry="$1"
  cat > "$OUT/list"
  awk -F'\t' '{print NR"\t"$0}' "$OUT/list" | xargs -P "$JOBS" -d '\n' -I{} bash -c '
    IFS=$'"'"'\t'"'"' read -r i n c <<< "{}"
    if timeout '"${TEST_TIMEOUT:-600}"' bash -c "$c" > "'"$OUT"'/$i.out" 2>&1; then echo ok > "'"$OUT"'/$i.st"
    elif [ '"$retry"' = 1 ] && timeout '"${TEST_TIMEOUT:-600}"' bash -c "$c" > "'"$OUT"'/$i.out2" 2>&1; then echo kararsiz > "'"$OUT"'/$i.st"
    else echo hata > "'"$OUT"'/$i.st"; fi'
  local i=0
  while IFS=$'\t' read -r n c; do i=$((i+1)); st=$(cat "$OUT/$i.st" 2>/dev/null || echo hata)
    case $st in
      ok) echo "OK    $n" ;;
      kararsiz) echo "OK    $n  (KARARSIZ: ilk denemede başarısız, yeniden denemede geçti)"; flaky="$flaky $n" ;;
      *) echo "HATA  $n"; tail -5 "$OUT/$i.out" | sed 's/^/      /'; fail=$((fail+1)) ;;
    esac
  done < "$OUT/list"
}

# 1) çözüm (binary → .mat) güvencesi: altın çıktı, 2.86 ile çapraz karşılaştırma, tarayıcı bulanık testi, hız eşiği
JOBS_SAVE=$JOBS; JOBS=1   # hız ölçümü tek başına koşar
par_run 0 < <(
  printf 't_golden\tnode test/t_golden.js\n'
  printf 't_scanfuzz\tnode test/t_scanfuzz.js\n'
  printf 't_perf\tnode --expose-gc --max-old-space-size=6000 test/t_perf.js\n'
)
JOBS=$JOBS_SAVE

# 2) birim testleri (node / python)
par_run 0 < <(
  for t in t_dsp t_val t_auto t_an t_bin t_unv t_tdms t_h5 t_mat t_store t_nest t_unvb t_tdmsq t_mdf t_frm t_cset t_txt t_hampel t_spike t_tlmsel t_pyr t_mlab t_mlab2 t_mlab3 t_tree t_mdf3 t_gui t_tlm t_vid t_tlmcnt t_mlab5 t_mlab6 t_tlmdisc t_matstream t_matlazy t_bigstruct t_timemap t_tlmmono t_tlmburst t_tlmref t_tlmloss t_matsplit t_matjoin t_mllang t_mlcls t_mlnum t_mlopt t_mlpkg t_sim t_sim2 t_slx t_prog t_sim3 t_simkod t_sf t_simc t_slout; do
    [ -f test/$t.js ] && printf '%s\tnode test/%s.js\n' "$t" "$t"
  done
  for v in t_ana2 val_sim val_scipy val_mlab val_tlm val_faz4 t_mlsci t_mlcx; do printf '%s\tpython3 test/%s.py\n' "$v" "$v"; done
)

# 3) tarayıcı testleri (Playwright)
if [ "$MODE" != hizli ]; then
  par_run 1 < <(
    for p in pw_qual pw_cp pw_ctl pw_rez pw_tdms pw_clr pw_unv pw_an pw_lv pw_tools pw_shth pw_batch pw_nest pw_mdf pw_frm pw_swap pw_code pw_code2 pw_gui pw_wsp pw_tsel pw_tlm pw_tlm2 pw_faz2 pw_faz3 pw_faz4 pw_faz5 pw_faz6 pw_hover pw_layout pw_grid pw_ac3 pw_ac4 pw_tlmout pw_ui1 pw_faz7 pw_faz8 pw_lint pw_ide pw_faz9 pw_faz10 pw_faz11 pw_faz12 pw_faz13 pw_faz14 pw_faz15 pw_faz16 pw_faz17 pw_faz18 pw_faz19 pw_faz20 pw_faz21 pw_faz22 pw_faz23 pw_faz24 pw_faz25 pw_faz26 pw_faz27 pw_faz28 pw_faz29 pw_faz30 pw_faz31 pw_faz32 pw_sparse pw_widemat pw_restore pw_vidmat pw_timemap pw_axrange pw_tlmmono pw_dxd pw_specall pw_rename pw_fig pw_ref pw_tlmdesc pw_tlmmiss pw_matsplit pw_mobil pw_ofset pw_zamanav pw_izleme pw_lejant pw_rapor pw_achiz pw_etiket pw_kisaad pw_adyer pw_yatay pw_figx pw_bildirim pw_guven pw_ana2 pw_kanalkod pw_model pw_yuzde pw_analiz pw_sema; do
      [ -f test/$p.py ] && printf '%s\tpython3 test/%s.py\n' "$p" "$p"
    done
  )
  [ -f test/extra_tests.sh ] && source test/extra_tests.sh
fi
rm -rf "$OUT"
echo; [ -n "$flaky" ] && echo "Kararsız (yeniden denemede geçen):$flaky"
[ $fail = 0 ] && echo "TÜM TESTLER GEÇTİ" || echo "$fail test BAŞARISIZ"; exit $fail
