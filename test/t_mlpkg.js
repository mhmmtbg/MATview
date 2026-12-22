// Paketler (+pk), import, grafik tutamaçları, yazılan dosyayı geri okuma, kitaplık hatası satırı, kitaplığın tamamı ayrıştırılabilir
const ML = require('./ml_load.js')([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(i => 'mlab' + i + '.js')); let bad = 0, n = 0;
const mk = () => { const it = new ML.Interp({out: s => { it.o += s; }, ctx: {notify() {}}}); it.o = ''; return it; };
const T = (nm, src, exp, pre) => { n++; const it = mk(); if (pre) pre(it); try { it.run(src); } catch (e) { it.o += 'ERR:' + e.message + '@' + e.mline; } const o = it.o.replace(/\s+/g, ' ').trim(); if (o !== exp) { bad++; console.log('HATA', nm, '\n  ', o, '\n  ', exp); } };
const pk = it => { it.loadFile('function r=f(x)\nr=g(x);\nend\nfunction r=g(x)\nr=x*2;\nend', '+pk/f.m'); it.loadFile('classdef C\nproperties\nv=3\nend\nend', '+pk/C.m'); };
T('paket', 'disp(pk.f(4)); c=pk.C; disp(c.v)\nimport pk.*\ndisp(f(5)); h=@pk.f; disp(h(6))', '8 3 10 12', pk);
T('dosya geri okuma', "fid=fopen('q.txt','w'); fprintf(fid,'%d;',1:3); fclose(fid); disp(fileread('q.txt')); writelines([\"a\",\"b\"],'z.txt'); disp(numel(readlines('z.txt')))", '1;2;3; 3');
T('kitaplık hata satırı', "x=1;\ny=2;\nz=cheby1(3,1,5);", "ERR:Kesim frekansı 0 ile 1 arasında olmalı (Nyquist'e göre).@3");
T('çizgi tutamacı', "h=plot(1:3,'r--','LineWidth',2); h.Marker='s'; set(h,'DisplayName','q'); disp(h.LineWidth); disp(get(h,'Marker')); disp(h.LineStyle); disp(h.DisplayName); disp(h.YData)", '2 square -- q 1 2 3'.replace('square', 's'));
T('çoklu tutamaç', "h=plot([1 2;3 4]); set(h,'LineWidth',3); disp(numel(h)); disp(h(2).LineWidth); delete(h(1)); ax=gca; disp(numel(ax.Children))", '2 3 1');
T('eksen', "plot(1:3); ax=gca; ax.XLim=[0 5]; ax.YScale='log'; ax.Title.String='t'; disp(xlim); disp(ax.YScale); t=title('b'); disp(t.String)", '0 5 log b');
T('histogram tutamacı', 'h=histogram([1 2 2 3],[0 1.5 2.5 4]); disp(h.Values); disp(h.NumBins)', '1 2 1 3');
T('çizim türleri', "surf(peaks(10)); mesh(peaks(5)); contour(peaks(9)); contourf(peaks(9),5); imagesc(magic(4)); pcolor(magic(4)); bar([1 2;3 4],'stacked'); barh([1 2]); pie([1 2]); polarplot(1:3,1:3); quiver(1:3,1:3,1:3,1:3); area([1 2;3 4]); errorbar(1:3,1:3,[1 1 1]); fill([0 1 1],[0 0 1],'r'); fplot(@sin,[0 3]); stairs(1:3); boxplot(rand(9,2)); heatmap(magic(3)); scatter3(1:3,1:3,1:3); plot3(1:3,1:3,1:3); stem3(magic(3)); patch([0 1 1],[0 0 1],'g'); rectangle('Position',[0 0 1 1]); xline(1); yline(2); text(1,1,'a'); freqz([1 1],1); bode(tf(1,[1 1])); step(tf(1,[1 1])); nyquist(tf(1,[1 1])); rlocus(tf(1,[1 2 1])); pzmap(tf(1,[1 1])); spectrogram(rand(1,999)); zplane([1 2],[1 .5]); sphere; tiledlayout(2,2); nexttile([1 2]); plot(1); disp(1)", '1');
T('format', 'format long; x=pi, format short; x', 'x = 3.141592653589793 x = 3.1416');
for (const g of ML.libNames) if (!ML.libSource(g)) { bad++; console.log('kaynak yok', g); }
console.log('mlpkg:', bad ? bad + ' HATA' : `${n}/${n} OK`); process.exit(bad ? 1 : 0);
