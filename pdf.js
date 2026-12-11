/* Gera o relatório do dia em PDF direto no celular (sem impressão) */
(function(){
  const W = 595.28, H = 841.89, M = 40;
  const MAP = {'—':151,'–':150,'“':147,'”':148,'‘':145,'’':146,'…':133,'•':149,'€':128};
  function enc(s){
    let o = '';
    for (const ch of String(s)) {
      let c = MAP[ch] !== undefined ? MAP[ch] : ch.codePointAt(0);
      if (c > 255 || (c < 32 && c !== 9)) c = 63;
      const x = String.fromCharCode(c);
      o += (x === '(' || x === ')' || x === '\\') ? '\\' + x : x;
    }
    return o;
  }
  const hexRGB = h => [1,3,5].map(i => (parseInt(h.substr(i,2),16)/255).toFixed(3)).join(' ');
  const tw = (s, size, bold) => String(s).length * size * (bold ? 0.56 : 0.5);
  function wrap(s, size, width){
    const out = [];
    String(s || '').split(/\n/).forEach(par => {
      let line = '';
      par.split(/\s+/).forEach(w => {
        const t = line ? line + ' ' + w : w;
        if (tw(t, size) <= width || !line) line = t; else { out.push(line); line = w; }
        while (tw(line, size) > width && line.length > 1) {
          const n = Math.max(1, Math.floor(width / (size * 0.5)));
          out.push(line.slice(0, n)); line = line.slice(n);
        }
      });
      out.push(line);
    });
    return out.length ? out : [''];
  }

  function build(dia, recs, nome){
    const keys = Object.keys(recs).sort((a,b) => +a - +b);
    const cnt = {ap:0, rs:0, na:0, ca:0}; keys.forEach(k => cnt[recs[k].s]++);
    const d = new Date(dia + 'T12:00:00');
    const pages = []; let ops = [];
    const txt = (x, y, s, size, bold, color) => ops.push(`BT ${hexRGB(color || '#16211f')} rg /${bold ? 'F2' : 'F1'} ${size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${enc(s)}) Tj ET`);
    const rect = (x, y, w, h, color) => ops.push(`${hexRGB(color)} rg ${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f`);
    const line = (x1, y1, x2, y2, color, wd) => ops.push(`${hexRGB(color)} RG ${wd || 0.5} w ${x1} ${y1.toFixed(1)} m ${x2} ${y2.toFixed(1)} l S`);

    const cols = [M, M+52, M+160, M+275, W-M-38];   // Apto, Local, Resultado, Obs, Hora
    const obsW = cols[4] - cols[3] - 8;
    function tableHead(y){
      rect(M, y-18, W-2*M, 18, '#0f3d3e');
      ['Apto','Local','Resultado','Ressalvas / observações','Hora'].forEach((t,i) => txt(cols[i]+5, y-12.5, t, 8.5, true, '#ffffff'));
      return y - 18;
    }

    // cabeçalho
    let y = H - M;
    txt(M, y-16, 'Relatório de Vistorias', 18, true);
    txt(M, y-31, 'Ecoviva Vista Bela', 10, false, '#555555');
    const r1 = `${d.toLocaleDateString('pt-BR',{weekday:'long'})}, ${br(dia)}`;
    const r2 = `Vistoriador: ${nome}`;
    txt(W-M-tw(r1,10,true), y-16, r1, 10, true);
    txt(W-M-tw(r2,10), y-31, r2, 10, false, '#333333');
    y -= 40; line(M, y, W-M, y, '#0f3d3e', 2.5);

    // resumo
    y -= 12;
    const boxes = [['#16211f', keys.length, 'Total']].concat(ORDER.map(s => [ST[s].hex, cnt[s], ST[s].l]));
    const bw = (W - 2*M - 4*8) / 5;
    boxes.forEach((b,i) => {
      const x = M + i*(bw+8);
      rect(x, y-44, bw, 44, '#f3f5f4'); rect(x, y-44, 4, 44, b[0]);
      txt(x+11, y-21, b[1], 16, true);
      txt(x+11, y-35, b[2], 8, false, '#444444');
    });
    y -= 60;

    // tabela
    y = tableHead(y);
    keys.forEach(k => {
      const p = parseApt(k), x = recs[k];
      const obs = wrap(x.o || '—', 9, obsW);
      const loc = wrap(`T${p.torre} · Bl ${p.bloco} · ${andarNome(p.andar)}`, 9, cols[2]-cols[1]-8);
      const rh = Math.max(obs.length, loc.length) * 12 + 10;
      if (y - rh < M + 30) { pages.push(ops); ops = []; y = tableHead(H - M); }
      const top = y - 14;
      txt(cols[0]+5, top, k, 10, true);
      loc.forEach((l,i) => txt(cols[1]+5, top - i*12, l, 9));
      const lab = ST[x.s].l, lw = tw(lab, 8, true) + 12;
      rect(cols[2]+4, top-4, lw, 14, ST[x.s].hex);
      txt(cols[2]+10, top, lab, 8, true, '#ffffff');
      obs.forEach((l,i) => txt(cols[3]+5, top - i*12, l, 9));
      txt(cols[4]+5, top, x.h || '', 9);
      y -= rh; line(M, y, W-M, y, '#dddddd', 0.6);
    });

    // assinaturas
    if (y < M + 90) { pages.push(ops); ops = []; y = H - M; }
    y -= 60;
    const sw = (W - 2*M - 40) / 2;
    [[M, nome], [M+sw+40, 'Responsável / Engenharia']].forEach(([x, t]) => {
      line(x, y, x+sw, y, '#333333', 0.8);
      txt(x + sw/2 - tw(t,9)/2, y-12, t, 9);
    });
    pages.push(ops);

    // monta o arquivo PDF
    const gerado = 'Gerado em ' + new Date().toLocaleString('pt-BR');
    const objs = [];
    objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    const kids = [];
    pages.forEach((po, i) => {
      const foot = `BT 0.47 0.47 0.47 rg /F1 7.5 Tf ${M} 22 Td (${enc(gerado)}) Tj ET BT 0.47 0.47 0.47 rg /F1 7.5 Tf ${W-M-60} 22 Td (${enc('Página ' + (i+1) + ' de ' + pages.length)}) Tj ET`;
      const stream = po.concat(foot).join('\n');
      const pn = 5 + i*2, cn = pn + 1;
      kids.push(pn + ' 0 R');
      objs[pn] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${cn} 0 R >>`;
      objs[cn] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
    });
    objs[2] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages.length} >>`;
    let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
    const offs = [];
    for (let i = 1; i < objs.length; i++) { offs[i] = out.length; out += `${i} 0 obj\n${objs[i]}\nendobj\n`; }
    const xref = out.length;
    out += `xref\n0 ${objs.length}\n0000000000 65535 f \n` + offs.slice(1).map(o => String(o).padStart(10,'0') + ' 00000 n \n').join('');
    out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
    return bytes;
  }
  window.gerarRelatorioPDF = build;

  const btn = document.getElementById('print');
  btn.textContent = '📄 Gerar PDF do dia';
  btn.onclick = async () => {
    const r = dayRecs();
    if (!Object.keys(r).length) { toast('Nenhuma vistoria neste dia'); return; }
    const nome = nomeOk();
    let file;
    try {
      const bytes = build(dia, r, nome);
      const nomeArq = `Vistorias_${dia}_${nome.normalize('NFD').replace(/[^\w]+/g,'_')}.pdf`;
      file = new File([bytes], nomeArq, {type: 'application/pdf'});
    } catch (e) { toast('Erro ao gerar o PDF'); return; }
    try {
      if (navigator.canShare && navigator.canShare({files: [file]})) {
        await navigator.share({files: [file], title: 'Relatório de vistorias ' + br(dia)});
        return;
      }
    } catch (e) { if (e.name === 'AbortError') return; }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url; a.download = file.name; a.target = '_blank';
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 60000);
  };
})();
