// Gerador de Termos RN561 (Bradesco) - versao web, roda 100% no navegador.
// Porta fiel da logica de preencher_termos.py para pdf-lib/SheetJS/JSZip.

const TEMPLATE_URL = "TERMO RN561.pdf";
const FONTE_ASSINATURA_URL = "SegoeScript.ttf";

// Pagina (0-index) onde ficam a tabela "Nome do Segurado / Numero do Cartao"
// e a linha de assinatura, dentro do TERMO RN561.pdf original.
const PAGINA_TABELA = 1;

// Coordenadas (em pontos, origem no canto inferior esquerdo) extraidas
// diretamente do layout do PDF template - identicas ao script Python.
const COL_NOME_X = 40;
const COL_NOME_LARGURA_MAX = 300;
const COL_CARTAO_X = 355;
const LINHA_TABELA_BASELINE_Y = 590;

const ASSINATURA_CENTRO_X = 297.6;
const ASSINATURA_LARGURA_MAX = 215;
const ASSINATURA_BASELINE_Y = 322;

const LOCAL_DATA_X = 28.32;
const LOCAL_DATA_LARGURA_MAX = 400;
const LOCAL_DATA_BASELINE_Y = 380;
const LOCAL_DATA_BRANCO_X = 20;
const LOCAL_DATA_BRANCO_LARGURA = 410;
const LOCAL_DATA_BRANCO_Y = 374;
const LOCAL_DATA_BRANCO_ALTURA = 18;

const EMAIL_X = 246.65;
const EMAIL_LARGURA_MAX = 320;
const EMAIL_BASELINE_Y = 487.42;
const EMAIL_BRANCO_X = 244;
const EMAIL_BRANCO_LARGURA = 325;
const EMAIL_BRANCO_Y = 481;
const EMAIL_BRANCO_ALTURA = 14;

const TELEFONE_X = 175.22;
const TELEFONE_LARGURA_MAX = 180;
const TELEFONE_BASELINE_Y = 473.98;
const TELEFONE_BRANCO_X = 173;
const TELEFONE_BRANCO_LARGURA = 185;
const TELEFONE_BRANCO_Y = 468;
const TELEFONE_BRANCO_ALTURA = 14;

const TAMANHO_FONTE = 10;
const TAMANHO_FONTE_MIN = 7;
const TAMANHO_FONTE_ASSINATURA = 18;
const TAMANHO_FONTE_ASSINATURA_MIN = 10;

const MESES_PT = {
  1: "Janeiro", 2: "Fevereiro", 3: "Março", 4: "Abril",
  5: "Maio", 6: "Junho", 7: "Julho", 8: "Agosto",
  9: "Setembro", 10: "Outubro", 11: "Novembro", 12: "Dezembro",
};

const CONECTIVOS_MINUSCULOS = new Set(["de", "da", "do", "das", "dos", "e"]);

function dataExtensoPt(data) {
  return `${data.getDate()} de ${MESES_PT[data.getMonth() + 1]} de ${data.getFullYear()}`;
}

function nomeEstiloAssinatura(nome) {
  return nome
    .trim()
    .split(/\s+/)
    .map((palavra) => {
      const minuscula = palavra.toLowerCase();
      if (CONECTIVOS_MINUSCULOS.has(minuscula)) return minuscula;
      return minuscula.charAt(0).toUpperCase() + minuscula.slice(1);
    })
    .join(" ");
}

function nomeArquivoSeguro(texto) {
  return texto.replace(/[<>:"/\\|?*]/g, "_").trim();
}

function normalizaCabecalho(valor) {
  return (valor === null || valor === undefined ? "" : String(valor))
    .trim()
    .toUpperCase()
    .replace(/[^\p{L}]/gu, "");
}

function localizarColunas(cabecalho) {
  let idxNome = null, idxTitularidade = null, idxCartao = null, idxApolice = null, idxCertificado = null;
  cabecalho.forEach((valor, i) => {
    const chave = normalizaCabecalho(valor);
    if (chave === "NOME") idxNome = i;
    else if (chave.startsWith("TITULAR")) idxTitularidade = i;
    else if (chave.startsWith("CART")) idxCartao = i;
    else if (chave.startsWith("AP")) idxApolice = i;
    else if (chave.startsWith("CERTIFICADO")) idxCertificado = i;
  });
  const faltando = [
    ["NOME", idxNome],
    ["TITULARIDADE", idxTitularidade],
    ["CARTAO", idxCartao],
    ["APOLICE", idxApolice],
    ["CERTIFICADO", idxCertificado],
  ].filter(([, idx]) => idx === null).map(([nome]) => nome);
  if (faltando.length) {
    throw new Error(`Não encontrei a(s) coluna(s) ${faltando.join(", ")} na planilha. Cabeçalho lido: ${JSON.stringify(cabecalho)}`);
  }
  return { idxNome, idxTitularidade, idxCartao, idxApolice, idxCertificado };
}

function ehTitular(titularidade) {
  return normalizaCabecalho(titularidade).startsWith("TITULAR");
}

function lerBeneficiarios(linhas) {
  if (!linhas.length) throw new Error("Planilha vazia.");
  const { idxNome, idxTitularidade, idxCartao, idxApolice, idxCertificado } = localizarColunas(linhas[0]);

  const beneficiarios = [];
  for (let r = 1; r < linhas.length; r++) {
    const linha = linhas[r];
    const nome = linha[idxNome];
    if (!nome || !String(nome).trim()) continue;
    const titularidade = String(linha[idxTitularidade] ?? "").trim();
    const cartaoBruto = linha[idxCartao];
    const cartao = cartaoBruto === null || cartaoBruto === undefined ? "" : String(cartaoBruto).trim();
    const apolice = String(linha[idxApolice] ?? "").trim();
    const certificado = String(linha[idxCertificado] ?? "").trim();
    beneficiarios.push({
      nome: String(nome).trim(),
      titularidade,
      cartao,
      apolice,
      certificado,
    });
  }

  const titularesPorContrato = new Map();
  for (const b of beneficiarios) {
    if (ehTitular(b.titularidade)) {
      titularesPorContrato.set(`${b.apolice}|${b.certificado}`, b.nome);
    }
  }
  for (const b of beneficiarios) {
    if (ehTitular(b.titularidade)) {
      b.nomeAssinatura = b.nome;
    } else {
      b.nomeAssinatura = titularesPorContrato.get(`${b.apolice}|${b.certificado}`) || b.nome;
    }
  }

  return beneficiarios;
}

function tamanhoFonteAjustado(texto, larguraMax, font, tamanhoInicial = TAMANHO_FONTE, tamanhoMinimo = TAMANHO_FONTE_MIN) {
  let tamanho = tamanhoInicial;
  while (tamanho > tamanhoMinimo && font.widthOfTextAtSize(texto, tamanho) > larguraMax) {
    tamanho -= 0.5;
  }
  return tamanho;
}

async function gerarTermoPdf({ templateBytes, helvFontBytesUnused, sigFontBytes, PDFLib, fontkit, beneficiario, local, dataTexto, email, telefone }) {
  const { PDFDocument, rgb, StandardFonts } = PDFLib;
  const pdfDoc = await PDFDocument.load(templateBytes.slice(0));
  pdfDoc.registerFontkit(fontkit);

  const helv = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const sigFont = await pdfDoc.embedFont(sigFontBytes, { subset: true });

  const page = pdfDoc.getPages()[PAGINA_TABELA];
  const branco = rgb(1, 1, 1);
  const preto = rgb(0, 0, 0);

  // Linha "Local , Data": a virgula fica fixa no template, local antes e
  // data depois.
  page.drawRectangle({ x: LOCAL_DATA_BRANCO_X, y: LOCAL_DATA_BRANCO_Y, width: LOCAL_DATA_BRANCO_LARGURA, height: LOCAL_DATA_BRANCO_ALTURA, color: branco });
  const textoLocalData = `${local} , ${dataTexto}`;
  const tamanhoLocalData = tamanhoFonteAjustado(textoLocalData, LOCAL_DATA_LARGURA_MAX, helv);
  page.drawText(textoLocalData, { x: LOCAL_DATA_X, y: LOCAL_DATA_BASELINE_Y, size: tamanhoLocalData, font: helv, color: preto });

  // Linhas de e-mail e telefone de contato.
  page.drawRectangle({ x: EMAIL_BRANCO_X, y: EMAIL_BRANCO_Y, width: EMAIL_BRANCO_LARGURA, height: EMAIL_BRANCO_ALTURA, color: branco });
  page.drawRectangle({ x: TELEFONE_BRANCO_X, y: TELEFONE_BRANCO_Y, width: TELEFONE_BRANCO_LARGURA, height: TELEFONE_BRANCO_ALTURA, color: branco });
  const tamanhoEmail = tamanhoFonteAjustado(email, EMAIL_LARGURA_MAX, helv);
  page.drawText(email, { x: EMAIL_X, y: EMAIL_BASELINE_Y, size: tamanhoEmail, font: helv, color: preto });
  const tamanhoTelefone = tamanhoFonteAjustado(telefone, TELEFONE_LARGURA_MAX, helv);
  page.drawText(telefone, { x: TELEFONE_X, y: TELEFONE_BASELINE_Y, size: tamanhoTelefone, font: helv, color: preto });

  // Tabela: "Nome do Segurado" | "Numero do Cartao de Identificacao"
  const tamanhoNome = tamanhoFonteAjustado(beneficiario.nome, COL_NOME_LARGURA_MAX, helv);
  page.drawText(beneficiario.nome, { x: COL_NOME_X, y: LINHA_TABELA_BASELINE_Y, size: tamanhoNome, font: helv, color: preto });
  page.drawText(beneficiario.cartao, { x: COL_CARTAO_X, y: LINHA_TABELA_BASELINE_Y, size: TAMANHO_FONTE, font: helv, color: preto });

  // Nome completo acima da linha de assinatura, em fonte cursiva.
  const nomeAssinaturaEstilizado = nomeEstiloAssinatura(beneficiario.nomeAssinatura);
  const tamanhoAssinatura = tamanhoFonteAjustado(nomeAssinaturaEstilizado, ASSINATURA_LARGURA_MAX, sigFont, TAMANHO_FONTE_ASSINATURA, TAMANHO_FONTE_ASSINATURA_MIN);
  const larguraAssinatura = sigFont.widthOfTextAtSize(nomeAssinaturaEstilizado, tamanhoAssinatura);
  page.drawText(nomeAssinaturaEstilizado, {
    x: ASSINATURA_CENTRO_X - larguraAssinatura / 2,
    y: ASSINATURA_BASELINE_Y,
    size: tamanhoAssinatura,
    font: sigFont,
    color: preto,
  });

  return pdfDoc.save();
}

function logLine(el, texto, cls) {
  const span = document.createElement("div");
  if (cls) span.className = cls;
  span.textContent = texto;
  el.appendChild(span);
  el.scrollTop = el.scrollHeight;
}

async function fetchBytes(url) {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Não consegui carregar ${url} (HTTP ${resp.status}).`);
  return new Uint8Array(await resp.arrayBuffer());
}

// Algumas planilhas .xlsx saem com o metadado "!ref" (dimensao da area
// usada) desatualizado, cobrindo so a linha de cabecalho mesmo com dados
// abaixo. Isso faz sheet_to_json ignorar todas as linhas de dados.
// Recalcula o range real varrendo as celulas existentes no worksheet.
function corrigirRangeDaPlanilha(worksheet) {
  let maxR = 0, maxC = 0;
  for (const key of Object.keys(worksheet)) {
    if (key[0] === "!") continue;
    const dec = XLSX.utils.decode_cell(key);
    if (dec.r > maxR) maxR = dec.r;
    if (dec.c > maxC) maxC = dec.c;
  }
  worksheet["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
}

function readFileAsArrayBuffer(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const dataInput = document.getElementById("data");
  dataInput.value = dataExtensoPt(new Date());

  const btn = document.getElementById("gerar");
  const log = document.getElementById("log");

  btn.addEventListener("click", async () => {
    log.style.display = "block";
    log.innerHTML = "";
    btn.disabled = true;

    try {
      const planilhaFile = document.getElementById("planilha").files[0];
      if (!planilhaFile) throw new Error("Selecione a planilha (.xlsx) primeiro.");

      const local = document.getElementById("local").value.trim() || "São Paulo";
      const dataTexto = document.getElementById("data").value.trim() || dataExtensoPt(new Date());
      const email = document.getElementById("email").value.trim();
      const telefone = document.getElementById("telefone").value.trim();

      logLine(log, "Lendo planilha...", "muted");
      const buffer = await readFileAsArrayBuffer(planilhaFile);
      const workbook = XLSX.read(buffer, { type: "array" });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      corrigirRangeDaPlanilha(worksheet);
      const linhas = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: null, raw: true });
      const beneficiarios = lerBeneficiarios(linhas);
      if (!beneficiarios.length) throw new Error("Nenhum beneficiário encontrado na planilha.");
      logLine(log, `${beneficiarios.length} beneficiário(s) encontrado(s).`, "muted");

      logLine(log, "Carregando template PDF e fonte de assinatura...", "muted");
      const [templateBytes, sigFontBytes] = await Promise.all([
        fetchBytes(TEMPLATE_URL),
        fetchBytes(FONTE_ASSINATURA_URL),
      ]);

      const zip = new JSZip();
      for (let i = 0; i < beneficiarios.length; i++) {
        const b = beneficiarios[i];
        const pdfBytes = await gerarTermoPdf({
          templateBytes,
          sigFontBytes,
          PDFLib: window.PDFLib,
          fontkit: window.fontkit,
          beneficiario: b,
          local,
          dataTexto,
          email,
          telefone,
        });
        const nomeArquivo = `${String(i + 1).padStart(2, "0")} - ${nomeArquivoSeguro(b.nome)} (${b.titularidade}).pdf`;
        zip.file(nomeArquivo, pdfBytes);
        logLine(log, `[${String(i + 1).padStart(2, "0")}] ${b.nome} (${b.titularidade}) -> ${nomeArquivo}`, "ok");
      }

      logLine(log, "Compactando .zip...", "muted");
      const zipBlob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "termos_preenchidos.zip";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      logLine(log, "Concluído. Download iniciado.", "ok");
    } catch (err) {
      console.error(err);
      logLine(log, `Erro: ${err.message}`, "err");
    } finally {
      btn.disabled = false;
    }
  });
});
