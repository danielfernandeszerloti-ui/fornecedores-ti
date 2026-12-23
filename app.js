// Zerbini Gestão TI (fornecedores, contratos e despesas de TI) — Grupo Zerbini
// Login: e-mail + senha forte + código do app autenticador (MFA TOTP do Supabase).
"use strict";
const VERSAO = "1.3.1";
const sb = supabase.createClient(GF_CONFIG.supabaseUrl, GF_CONFIG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "gf-auth" } });
const BUCKET = "ti-fornecedores", MAX_MB = 20;
// mesma identidade visual do Helpdesk (logo azul no tema claro, branco no escuro, arte do login)
const HD = "https://chamados.grupozerbini.com.br";
const LOGO_CLARO = GF_CONFIG.logoClaro || HD + "/logo-z-azul.png", LOGO_ESCURO = GF_CONFIG.logoEscuro || HD + "/logo-z-branco.png", ARTE = GF_CONFIG.arteLogin || HD + "/parede-tech.svg";
const logos = cls => `<img class="${cls} logo-claro" src="${esc(LOGO_CLARO)}" alt="Grupo Zerbini"><img class="${cls} logo-escuro" src="${esc(LOGO_ESCURO)}" alt="Grupo Zerbini">`;

const S = { eu:null, cfg:{}, forn:[], ctr:[], fat:[], lic:[], srv:[], orc:[], inc:[], alt:[], ava:[], alr:[], rel:[], membros:[], aud:[], sols:[], fcCfg:{}, ev:{},
  view:"painel", q:"", f:{}, ano:new Date().getFullYear(), mostrarResolvidos:false, carregado:false };
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const ICON = n => `<svg class="i"><use href="#i-${n}"/></svg>`;
const brl = v => v == null || v === "" || isNaN(v) ? "—" : Number(v).toLocaleString("pt-BR", { style:"currency", currency:"BRL" });
const brl0 = v => v == null || isNaN(v) ? "—" : Number(v).toLocaleString("pt-BR", { style:"currency", currency:"BRL", maximumFractionDigits:0 });
const pct = (v, d = 1) => v == null || !isFinite(v) ? "—" : Number(v).toLocaleString("pt-BR", { maximumFractionDigits:d, minimumFractionDigits:d }) + "%";
const fDia = d => d ? String(d).slice(0,10).split("-").reverse().join("/") : "";
const fDH = t => t ? new Date(t).toLocaleString("pt-BR", { day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit" }) : "";
const hoje = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0,10); };
const mesAtual = () => hoje().slice(0,7) + "-01";
const addMes = (m, n) => { const [y, mm] = m.split("-").map(Number); const d = new Date(Date.UTC(y, mm - 1 + n, 1)); return d.toISOString().slice(0,10); };
const MESES = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
const fMes = m => m ? MESES[Number(m.slice(5,7)) - 1] + "/" + m.slice(2,4) : "";
const fMesLongo = m => m ? MESES[Number(m.slice(5,7)) - 1] + "/" + m.slice(0,4) : "";
const diasAte = d => Math.round((new Date(d + "T12:00:00") - new Date(hoje() + "T12:00:00")) / 864e5);
const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const tam = b => b == null ? "" : b < 1048576 ? Math.max(1, Math.round(b / 1024)) + " KB" : (b / 1048576).toFixed(1).replace(".", ",") + " MB";
const lista = k => Array.isArray(S.cfg[k]) ? S.cfg[k] : [];
const iniciais = n => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join("");
const num = s => { if (s == null) return null; s = String(s).trim(); if (!s) return null; if (s.includes(",")) s = s.replace(/\./g, "").replace(",", "."); const n = Number(s.replace(/[^\d.-]/g, "")); return isFinite(n) ? n : null; };
const numTxt = v => v == null || v === "" ? "" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits:2, maximumFractionDigits:2 });
const soma = (a, fn) => a.reduce((t, x) => t + (Number(fn(x)) || 0), 0);
const fCnpj = c => c && c.length === 14 ? c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : (c || "");
function cnpjValido(c) {
  c = String(c || "").replace(/\D/g, ""); if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const dv = n => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += Number(c[i]) * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
}

// papéis
const PAPEIS = { admin:"Administrador", gestor:"Gestor de TI", financeiro:"Financeiro", diretoria:"Diretoria", leitura:"Somente leitura" };
const papel = () => S.eu ? S.eu.papel : "";
const pode = a => ({ cadastro:["admin","gestor"], fatura:["admin","gestor","financeiro"], orcamento:["admin","gestor","financeiro"],
  aprovar:["admin","gestor"], pagar:["admin","financeiro"], admin:["admin"] }[a] || []).includes(papel());

// situações
const ST_FAT = { prevista:["Prevista · não recebida","st-sol"], recebida:["Recebida · a aprovar","st-man"], aprovada:["Aprovada · a pagar","st-prep"], paga:["Paga","st-ok"], cancelada:["Cancelada","st-desc"] };
const ST_CTR = { vigente:["Vigente","st-ok"], em_renovacao:["Em renovação","st-man"], encerrado:["Encerrado","st-desc"], cancelado:["Cancelado","st-bad"] };
const CRIT = { baixa:["Baixa","st-desc"], media:["Média","st-sol"], alta:["Alta","st-man"], critica:["Crítica","st-bad"] };
const SITU = { operacional:["Operacional","st-ok"], degradado:["Degradado","st-man"], fora:["Fora do ar","st-bad"], desativado:["Desativado","st-desc"] };
const PER = { mensal:["Mensal",1], trimestral:["Trimestral",3], semestral:["Semestral",6], anual:["Anual",12], unico:["Pagamento único",0] };
const TIPOS_DOC = { contrato:"Contrato", aditivo:"Aditivo", boleto:"Boleto", nota_fiscal:"Nota fiscal", comprovante:"Comprovante", outro:"Outro" };
const pill = (map, k) => { const [l, c] = map[k] || [k, "st-desc"]; return `<span class="pill ${c}">${esc(l)}</span>`; };

// valores derivados
const vFat = f => f.status === "cancelada" ? 0 : Number(f.valor ?? f.valor_previsto ?? 0);
const mensalCtr = c => { const p = PER[c.periodicidade]; return p && p[1] ? Number(c.valor) / p[1] : 0; };
const forn = id => S.forn.find(x => x.id === id);
const fNome = id => { const f = forn(id); return f ? (f.nome_fantasia || f.razao_social) : "—"; };
const ctr = id => S.ctr.find(x => x.id === id);
const ativo = c => ["vigente","em_renovacao"].includes(c.status);

function toast(msg, ms = 3400) {
  const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; t.setAttribute("role", "status");
  document.body.appendChild(t); setTimeout(() => t.remove(), ms);
}
function erro(e) {
  console.error(e);
  let m = (e && (e.message || e.error_description)) || String(e);
  if (/Database error saving new user|apenas para e-mails/i.test(m)) m = "Acesso permitido apenas para e-mails @grupozerbini.com.br.";
  else if (/JWT|not authenticated|Faça login/i.test(m)) m = "Sua sessão expirou. Entre de novo.";
  else if (/Failed to fetch|NetworkError/i.test(m)) m = "Sem conexão. Verifique a internet e tente de novo.";
  else if (/row-level security|violates row/i.test(m)) m = "Você não tem permissão para isso.";
  else if (/gf_fornecedores_cnpj|duplicate key.*cnpj/i.test(m)) m = "Já existe um fornecedor com este CNPJ.";
  else if (/foreign key/i.test(m)) m = "Este registro está ligado a outros (contratos, faturas…). Desative em vez de excluir.";
  toast(m, 5500);
}
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
function aplicarTema() {
  const t = lsGet("gf_tema") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.documentElement.dataset.theme = t;
}
aplicarTema();

// ---------- login: e-mail + senha forte + app autenticador ----------
// etapas: login | acesso | acesso_codigo | totp | cadastrar_totp | senha | sem_acesso | carregando | app
const L = { etapa:"carregando", email: lsGet("gf_email") || "", msg:"", info:"", enroll:null };
const DOMINIO = /@grupozerbini\.com\.br$/i;
const REGRAS = [
  ["12 caracteres ou mais", s => s.length >= 12],
  ["Uma letra maiúscula", s => /[A-Z]/.test(s)],
  ["Uma letra minúscula", s => /[a-z]/.test(s)],
  ["Um número", s => /\d/.test(s)],
  ["Um símbolo (!@#$…)", s => /[^A-Za-z0-9]/.test(s)],
  ["Sem o seu nome de e-mail", s => { const u = (L.email || "").split("@")[0].toLowerCase(); return !u || u.length < 3 || !s.toLowerCase().includes(u.split(".")[0]); }],
];
const senhaForte = s => REGRAS.every(([, t]) => t(s || ""));
const regrasHTML = s => `<ul class="regras" id="lRegras">${REGRAS.map(([l, t]) => `<li class="${t(s || "") ? "ok" : ""}">${esc(l)}</li>`).join("")}</ul>`;

function gateHTML() {
  const temaIc = `<button class="ib login-tema" data-act="tema" title="Tema claro/escuro" aria-label="Alternar tema">${ICON("moon")}</button>`;
  return `<div class="login"><div class="login-lado"><img src="${esc(ARTE)}" alt="" class="login-arte">
      <div class="login-legenda"><span class="login-selo">TI · Grupo Zerbini</span><p class="login-frase">Fornecedores, contratos e despesas de TI num só lugar, com aviso antes de cada vencimento.</p></div></div>
    <div class="login-form">${temaIc}<div class="login-marca">${logos("")}<div><h1>Zerbini Gestão TI</h1><p>Fornecedores, contratos e despesas de TI do Grupo Zerbini</p></div></div>
      ${gateCartao()}</div></div>`;
}
function gateCartao() {
  const cab = "";
  const msg = (L.msg ? `<div class="err" role="alert">${esc(L.msg)}</div>` : "") + (L.info ? `<div class="okmsg" role="status">${esc(L.info)}</div>` : "");
  const card = (id, corpo) => `<div class="gate"><form class="card" id="${id}" novalidate>${cab}${corpo}</form></div>`;
  const sair = `<button type="button" class="linkbtn" data-act="sair">Sair</button>`;
  if (L.etapa === "carregando") return `<div class="gate"><div class="card">${cab}<p>Carregando…</p></div></div>`;
  if (L.etapa === "sem_acesso") return `<div class="gate"><div class="card">${cab}<h2>Sem acesso a este sistema</h2>
    <p>Você entrou como <b>${esc(L.email)}</b>, mas ainda não faz parte da equipe deste sistema. Peça ao administrador de TI para liberar seu acesso.</p>
    <div class="gate-links">${sair}</div></div></div>`;
  if (L.etapa === "totp") return card("fTotp", `
    <h2>Código do autenticador</h2><p>Abra o app autenticador no celular e digite o código de 6 dígitos de <b>Zerbini Gestão TI</b> (quem cadastrou antes vê como <b>Fornecedores TI</b>).</p>
    <input id="lTotp" class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required aria-label="Código do autenticador">
    ${msg}<button class="btn primary" style="justify-content:center">Confirmar</button>
    <div class="gate-links"><span class="muted" style="font-size:13px">Perdeu o celular? Fale com o administrador.</span>${sair}</div>`);
  if (L.etapa === "cadastrar_totp") {
    const e = L.enroll;
    return card("fEnroll", `
    <h2>Configure o autenticador</h2>
    <ol class="steps1"><li>Instale no celular o Microsoft Authenticator ou o Google Authenticator.</li><li>No app, adicione uma conta e leia o QR Code abaixo.</li><li>Digite o código de 6 dígitos que aparecer.</li></ol>
    ${e ? `<div class="qr"><img src="${esc(e.qr)}" alt="QR Code para o app autenticador"></div>
      <details><summary class="muted" style="cursor:pointer;font-size:14px">Não consegue ler o QR Code? Use a chave</summary><div class="secret" style="margin-top:8px">${esc(e.secret)}</div></details>` : `<p>Gerando o QR Code…</p>`}
    <input id="lTotp" class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required aria-label="Código do autenticador">
    ${msg}<button class="btn primary" style="justify-content:center" ${e ? "" : "disabled"}>Ativar e entrar</button>
    <div class="gate-links">${sair}</div>`);
  }
  if (L.etapa === "senha") return card("fSenha", `
    <h2>${L.trocar ? "Troque sua senha" : "Crie sua senha"}</h2>
    <p>${L.trocar ? "Sua senha atual não atende às regras de senha forte deste sistema. " : ""}A senha vale também para o sistema de Solicitações de Compra.</p>
    <input id="lSenha1" type="password" autocomplete="new-password" placeholder="Nova senha" required aria-label="Nova senha">
    ${regrasHTML("")}
    <input id="lSenha2" type="password" autocomplete="new-password" placeholder="Repita a senha" required aria-label="Repita a senha">
    ${msg}<button class="btn primary" style="justify-content:center">Salvar senha</button>
    <div class="gate-links">${sair}</div>`);
  if (L.etapa === "acesso_codigo") return card("fAcessoCod", `
    <h2>Digite o código do e-mail</h2><p>Enviamos um código para <b>${esc(L.email)}</b>. Depois de confirmar, você cria a senha.</p>
    <input id="lCodigo" class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required aria-label="Código recebido por e-mail">
    ${msg}<button class="btn primary" style="justify-content:center">Continuar</button>
    <div class="gate-links"><button type="button" class="linkbtn" data-act="lacesso">Reenviar ou usar outro e-mail</button><button type="button" class="linkbtn" data-act="lvoltar">Voltar ao login</button></div>`);
  if (L.etapa === "acesso") return card("fAcesso", `
    <h2>Primeiro acesso ou esqueci a senha</h2><p>Informe seu e-mail corporativo. Vamos enviar um código para você criar uma senha nova.</p>
    <input id="lEmail" type="email" autocomplete="email" placeholder="nome@grupozerbini.com.br" required value="${esc(L.email)}" aria-label="E-mail">
    ${msg}<button class="btn primary" style="justify-content:center">Enviar código</button>
    <div class="gate-links"><button type="button" class="linkbtn" data-act="lvoltar">Voltar ao login</button></div>`);
  return card("fLogin", `
    <h2>Entrar</h2><p>E-mail corporativo e senha. Em seguida, o código do app autenticador.</p>
    <input id="lEmail" type="email" autocomplete="username" placeholder="nome@grupozerbini.com.br" required value="${esc(L.email)}" aria-label="E-mail">
    <input id="lSenha" type="password" autocomplete="current-password" placeholder="Senha" required aria-label="Senha">
    ${msg}<button class="btn primary" style="justify-content:center">Entrar</button>
    <div class="gate-links"><button type="button" class="linkbtn" data-act="lacesso">Primeiro acesso ou esqueci a senha</button></div>`);
}
const gate = (etapa, foco) => { L.etapa = etapa; render(); if (foco) setTimeout(() => $(foco) && $(foco).focus(), 50); };
function lerEmail() {
  const email = $("lEmail").value.trim().toLowerCase(); L.email = email; lsSet("gf_email", email); L.msg = ""; L.info = "";
  if (!DOMINIO.test(email)) { L.msg = "Use seu e-mail @grupozerbini.com.br."; render(); return null; }
  return email;
}
async function loginSenha(f) {
  const email = lerEmail(); if (!email) return;
  const senha = $("lSenha").value; if (!senha) { L.msg = "Digite sua senha."; render(); return; }
  const btn = f.querySelector(".btn"); btn.disabled = true;
  lsSet("gf_trocar_senha", senhaForte(senha) ? "" : "1");
  const { error } = await sb.auth.signInWithPassword({ email, password: senha });
  if (error) { lsSet("gf_trocar_senha", ""); L.msg = /Invalid login/i.test(error.message) ? "E-mail ou senha incorretos. Se ainda não tem senha, use “Primeiro acesso”." : error.message; btn.disabled = false; render(); }
}
async function acessoEmail(f) {
  const email = lerEmail(); if (!email) return;
  const btn = f.querySelector(".btn"); btn.disabled = true;
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error && (error.name === "AuthRetryableFetchError" || error.message === "{}")) {
    // o servidor às vezes demora para enviar o e-mail e a resposta não chega ao navegador, mas o código costuma sair
    L.info = "O envio demorou para confirmar. Se o código chegar no seu e-mail (veja também o lixo eletrônico), digite abaixo.";
    gate("acesso_codigo", "lCodigo"); return;
  }
  if (error) { const m = String(error.message || ""); L.msg = /saving new user|apenas/i.test(m) ? "Acesso permitido apenas para e-mails @grupozerbini.com.br." : /rate|seconds|security purposes/i.test(m) ? "Aguarde um minuto antes de pedir outro código." : /sending|smtp|email/i.test(m) || !m || m === "{}" || error.status >= 500 ? `Não foi possível enviar o e-mail com o código (erro ${error.status || "no servidor"}). Avise a TI: confira o SMTP do Supabase.` : m; btn.disabled = false; render(); return; }
  gate("acesso_codigo", "lCodigo");
}
async function acessoCodigo(f) {
  const token = $("lCodigo").value.replace(/\D/g, ""), btn = f.querySelector(".btn"); btn.disabled = true; L.msg = "";
  lsSet("gf_criar_senha", "1");
  const { error } = await sb.auth.verifyOtp({ email: L.email, token, type: "email" });
  if (error) { lsSet("gf_criar_senha", ""); L.msg = "Código inválido ou vencido."; btn.disabled = false; render(); }
}
async function definirSenha(f) {
  const s1 = $("lSenha1").value, s2 = $("lSenha2").value; L.msg = "";
  if (!senhaForte(s1)) { L.msg = "A senha ainda não atende a todas as regras."; render(); return; }
  if (s1 !== s2) { L.msg = "As duas senhas não são iguais."; render(); return; }
  const btn = f.querySelector(".btn"); btn.disabled = true;
  const { error } = await sb.auth.updateUser({ password: s1 });
  if (error && !/should be different/i.test(error.message)) { L.msg = /weak|characters|pwned|leaked/i.test(error.message) ? "Senha recusada: escolha outra, mais difícil de adivinhar." : error.message; btn.disabled = false; render(); return; }
  lsSet("gf_criar_senha", ""); lsSet("gf_trocar_senha", ""); L.trocar = false;
  toast("Senha salva."); continuar();
}
async function iniciarCadastroTotp() {
  L.enroll = null; gate("cadastrar_totp");
  try {
    const { data: fl } = await sb.auth.mfa.listFactors();
    for (const x of (fl && fl.all) || []) if (x.factor_type === "totp" && x.status !== "verified") await sb.auth.mfa.unenroll({ factorId: x.id });
    const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "Zerbini Gestão TI", issuer: "Zerbini Gestão TI" });
    if (error) throw error;
    L.enroll = { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
    render(); setTimeout(() => $("lTotp") && $("lTotp").focus(), 50);
  } catch (e) { L.msg = e.message || String(e); render(); }
}
async function confirmarTotp(f, factorId) {
  const code = $("lTotp").value.replace(/\D/g, ""); L.info = "";
  if (code.length !== 6) { L.msg = "Digite os 6 dígitos do app."; render(); return; }
  const btn = f.querySelector(".btn"); btn.disabled = true;
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) { L.msg = /invalid|expired/i.test(error.message) ? "Código incorreto ou vencido. Confira o horário do celular e tente o código novo." : error.message; btn.disabled = false; render(); setTimeout(() => $("lTotp") && $("lTotp").focus(), 50); return; }
  L.msg = ""; L.enroll = null; continuar();
}

let iniciando = false;
async function iniciar(session) {
  if (!session) { S.eu = null; if (!["acesso","acesso_codigo"].includes(L.etapa)) L.etapa = "login"; render(); return; }
  if (iniciando || L.etapa === "app") return; iniciando = true;
  try {
    L.email = session.user.email || L.email;
    const [{ data: aal }, { data: fl }] = await Promise.all([sb.auth.mfa.getAuthenticatorAssuranceLevel(), sb.auth.mfa.listFactors()]);
    const totp = ((fl && fl.totp) || []).filter(x => x.status === "verified");
    const criar = lsGet("gf_criar_senha") === "1", trocar = lsGet("gf_trocar_senha") === "1";
    if (!totp.length) {
      if (criar) { L.trocar = false; gate("senha", "lSenha1"); return; }
      await iniciarCadastroTotp(); return;
    }
    if (aal.currentLevel !== "aal2") { L.factorId = totp[0].id; gate("totp", "lTotp"); return; }
    if (criar || trocar) { L.trocar = trocar && !criar; gate("senha", "lSenha1"); return; }
    const eu = await sb.rpc("gf_eu"); if (eu.error) throw eu.error;
    S.eu = eu.data;
    if (!S.eu.mfa) { L.factorId = totp[0].id; L.info = "Por segurança, confirme o código a cada 7 dias."; gate("totp", "lTotp"); return; }
    if (!S.eu.papel) { gate("sem_acesso"); return; }
    L.etapa = "app"; L.msg = ""; L.info = "";
    lerHash(); render();
    await carregar(); render(); if (S.view === "auditoria") carregarAuditoria();
  } catch (e) { erro(e); L.etapa = "login"; S.eu = null; render(); }
  finally { iniciando = false; }
}
async function continuar() { const { data } = await sb.auth.getSession(); L.etapa = "carregando"; render(); iniciar(data.session); }

// ---------- dados ----------
async function tudo(t, ordem = "id") {
  const out = []; for (let i = 0; ; i += 1000) { const { data, error } = await sb.from(t).select("*").order(ordem).range(i, i + 999); if (error) throw error; out.push(...data); if (data.length < 1000) break; } return out;
}
async function carregar() {
  const [cfg, fo, ct, fa, li, se, oc, ic, al, av, ar, re] = await Promise.all([
    tudo("gf_config", "chave"), tudo("gf_fornecedores"), tudo("gf_contratos"), tudo("gf_faturas"), tudo("gf_licencas"), tudo("gf_servicos"),
    tudo("gf_orcamento"), tudo("gf_incidentes"), tudo("gf_alteracoes_valor"), tudo("gf_avaliacoes"), tudo("gf_alertas"), tudo("gf_relatorios", "referencia")]);
  S.cfg = Object.fromEntries(cfg.map(r => [r.chave, r.valor]));
  Object.assign(S, { forn:fo, ctr:ct, fat:fa, lic:li, srv:se, orc:oc, inc:ic, alt:al, ava:av, alr:ar, rel:re, carregado:true });
  if (pode("admin")) S.membros = await tudo("gf_membros", "email");
  await carregarCompras();
}
async function recarregar() { try { await carregar(); render(); if (MODAL.reabrir) MODAL.reabrir(); } catch (e) { erro(e); } }
async function salvar(t, row, id) {
  const q = id ? sb.from(t).update(row).eq("id", id).select().single() : sb.from(t).insert(row).select().single();
  const { data, error } = await q; if (error) throw error; return data;
}

// ---------- navegação ----------
const VIEWS = [
  ["painel","Painel","grid"], ["alertas","Alertas","bell"], ["fornecedores","Fornecedores","building"], ["contratos","Contratos","sign"],
  ["faturas","Faturas","receipt"], ["compras","Compras","box"], ["licencas","Licenças","key"], ["servicos","Serviços","server"], ["orcamento","Orçamento","pie"],
  ["incidentes","Incidentes","alert"], ["relatorios","Relatórios","chart"], ["auditoria","Auditoria","history"], ["config","Configurações","gear"]];
function lerHash() { const h = location.hash.replace("#", ""); if (VIEWS.some(v => v[0] === h)) S.view = h; }
function irPara(v) { S.view = v; S.q = ""; S.f = {}; if (location.hash !== "#" + v) history.replaceState(null, "", "#" + v); render(); window.scrollTo(0, 0); if (v === "auditoria") carregarAuditoria(); }
addEventListener("hashchange", () => { if (L.etapa === "app") { lerHash(); irPara(S.view); } });

const alertasAbertos = () => S.alr.filter(a => !a.resolvido_em);
function render() {
  const root = $("root");
  if (L.etapa !== "app") { root.innerHTML = gateHTML(); return; }
  if (!S.carregado) { root.innerHTML = `<div class="loading">Carregando dados…</div>`; return; }
  const ab = alertasAbertos(), crit = ab.filter(a => a.nivel === "critico").length;
  const aAprovar = S.fat.filter(f => f.status === "recebida").length;
  const badges = { alertas: [crit || ab.filter(a => a.nivel !== "info").length, !crit], faturas: [aAprovar, true], compras: [S.sols.filter(precisaDeMim).length, false] };
  const vs = VIEWS.filter(([k]) => k !== "config" || pode("admin"));
  const corpo = ({ painel:painelHTML, alertas:alertasHTML, fornecedores:fornecedoresHTML, contratos:contratosHTML, faturas:faturasHTML, compras:comprasHTML, licencas:licencasHTML,
    servicos:servicosHTML, orcamento:orcamentoHTML, incidentes:incidentesHTML, relatorios:relatoriosHTML, auditoria:auditoriaHTML, config:configHTML }[S.view] || painelHTML)();
  const foco = document.activeElement && document.activeElement.id === "fq" ? document.activeElement.selectionStart : null;
  root.innerHTML = `<div class="app">
    <header class="topo"><div class="topo-interno">
      <a class="marca" href="#painel" data-act="go" data-v="painel">${logos("marca-logo")}<div><strong>Zerbini Gestão TI</strong><small>Fornecedores, contratos e despesas de TI</small></div></a>
      <div class="usuario"><button class="ib" data-act="tema" title="Tema claro/escuro" aria-label="Alternar tema">${ICON("moon")}</button>
        <span class="usuario-nome" title="${esc(S.eu.email)}">${esc(S.eu.nome)}<small>${esc(PAPEIS[S.eu.papel] || "")}</small></span>
        <span class="avatar">${esc(iniciais(S.eu.nome))}</span>
        <button class="ib" data-act="sair" title="Sair" aria-label="Sair">${ICON("logout")}</button></div>
    </div></header>
    <nav class="abas" aria-label="Seções"><div class="abas-interno">${vs.map(([k, l, ic]) => { const b = badges[k]; return `<button class="nav ${S.view === k ? "on" : ""}" data-act="go" data-v="${k}" ${S.view === k ? 'aria-current="page"' : ""}>${ICON(ic)}${esc(l)}${b && b[0] ? `<span class="n ${b[1] ? "" : "hot"}">${b[0]}</span>` : ""}</button>`; }).join("")}</div></nav>
    <main>${corpo}</main></div>`;
  if (foco != null && $("fq")) { $("fq").focus(); $("fq").setSelectionRange(foco, foco); }
  if (S.view === "painel") desenharGrafico();
}
const head = (t, sub, acoes = "") => `<div class="head"><div><h1>${esc(t)}</h1><div class="sub">${sub}</div></div><div class="actions">${acoes}</div></div>`;
const vazio = (t, s) => `<div class="card empty"><b>${esc(t)}</b>${esc(s || "")}</div>`;
const busca = ph => `<label class="search">${ICON("search")}<input id="fq" type="search" placeholder="${esc(ph)}" value="${esc(S.q)}" data-in="q" aria-label="Buscar"></label>`;
const sel = (k, opts, todos) => `<select data-f="${k}" aria-label="${esc(todos)}"><option value="">${esc(todos)}</option>${opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(S.f[k] ?? "") === String(v) ? "selected" : ""}>${esc(l)}</option>`; }).join("")}</select>`;
const opcoesForn = () => S.forn.slice().sort((a, b) => (a.nome_fantasia || a.razao_social).localeCompare(b.nome_fantasia || b.razao_social)).map(f => [f.id, f.nome_fantasia || f.razao_social]);
const unicos = arr => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b));

// ---------- indicadores ----------
function custoPorMes(filtro = () => true) {
  const m = {}; for (const f of S.fat) if (f.status !== "cancelada" && filtro(f)) m[f.competencia] = (m[f.competencia] || 0) + vFat(f); return m;
}
function orcPorMes(ano, filtro = () => true) { const m = {}; for (const o of S.orc) if (o.ano === ano && filtro(o)) { const k = `${ano}-${String(o.mes).padStart(2, "0")}-01`; m[k] = (m[k] || 0) + Number(o.valor); } return m; }
function indicadores() {
  const ma = mesAtual(), ano = Number(ma.slice(0, 4)), ini = ano + "-01-01";
  const emp = S.f.pEmp || "", fil = f => !emp || f.empresa === emp;
  const cm = custoPorMes(fil), om = orcPorMes(ano, o => !emp || o.empresa === emp);
  const meses12 = Array.from({ length: 12 }, (_, i) => addMes(ma, i - 11));
  const anoMeses = Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, "0")}-01`);
  const realAno = soma(anoMeses.filter(m => m <= ma), m => cm[m]), orcAteMes = soma(anoMeses.filter(m => m <= ma), m => om[m]);
  const pagas = S.fat.filter(f => f.status === "paga" && f.competencia >= ini && fil(f)), noPrazo = pagas.filter(f => f.pago_em && f.pago_em <= f.vencimento).length;
  const reneg = S.alt.filter(a => a.tipo === "renegociacao" && a.data >= ini && Number(a.valor_novo) < Number(a.valor_anterior) && (!emp || (ctr(a.contrato_id) || {}).empresa === emp));
  const economiaMes = soma(reneg, a => { const c = ctr(a.contrato_id); const per = c && PER[c.periodicidade] && PER[c.periodicidade][1] || 1; return (a.valor_anterior - a.valor_novo) / per; });
  const lics = S.lic.filter(l => !emp || l.empresa === emp);
  const desperdicio = soma(lics, l => Math.max(0, l.contratadas - l.utilizadas) * l.custo_unitario);
  // dependência: custo 12 meses por fornecedor
  const de12 = meses12[0], porForn = {};
  for (const f of S.fat) if (f.status !== "cancelada" && f.competencia >= de12 && f.competencia <= ma && fil(f)) porForn[f.fornecedor_id] = (porForn[f.fornecedor_id] || 0) + vFat(f);
  const total12 = soma(Object.values(porForn), v => v);
  const critIds = new Set(S.forn.filter(f => f.critico).map(f => f.id).concat(S.srv.filter(s => s.criticidade === "critica" && s.situacao !== "desativado").map(s => s.fornecedor_id)));
  const critCusto = soma(Object.entries(porForn).filter(([id]) => critIds.has(Number(id))), ([, v]) => v);
  const ranking = Object.entries(porForn).map(([id, v]) => ({ id: Number(id), v })).sort((a, b) => b.v - a.v);
  const top3 = soma(ranking.slice(0, 3), x => x.v);
  return { ma, ano, cm, om, meses12, anoMeses, realMes: cm[ma] || 0, mesAnt: cm[addMes(ma, -1)] || 0, realAno, orcAteMes, orcAno: soma(anoMeses, m => om[m]),
    pagas: pagas.length, noPrazo, pctPrazo: pagas.length ? 100 * noPrazo / pagas.length : null, economiaMes, economiaAno: economiaMes * 12, desperdicio,
    total12, critCusto, critIds, ranking, top3, emp, fil };
}
function barras(itens, total, fmt = brl0, cls = () => "") {
  if (!itens.length) return `<p class="muted">Sem dados no período.</p>`;
  const max = Math.max(...itens.map(x => x.v)) || 1;
  return itens.map(x => `<div class="bar"><span title="${esc(x.l)}">${esc(x.l)}</span><div class="tr"><span class="${cls(x)}" style="width:${Math.max(1, 100 * x.v / max).toFixed(1)}%"></span></div><b>${fmt(x.v)}${total ? ` <small class="muted">${pct(100 * x.v / total, 0)}</small>` : ""}</b></div>`).join("");
}
function agrupar(lista, chave, valor) { const m = {}; for (const x of lista) { const k = chave(x) || "Não informado"; m[k] = (m[k] || 0) + valor(x); } return Object.entries(m).map(([l, v]) => ({ l, v })).sort((a, b) => b.v - a.v); }

function painelHTML() {
  const I = indicadores(), ma = I.ma;
  const var_ = I.mesAnt ? (I.realMes / I.mesAnt - 1) * 100 : null;
  const exec = I.orcAteMes ? 100 * I.realAno / I.orcAteMes : null;
  const ab = alertasAbertos().filter(a => a.nivel !== "info").sort((a, b) => (b.nivel === "critico") - (a.nivel === "critico") || b.id - a.id);
  const venc = S.fat.filter(f => ["prevista","recebida","aprovada"].includes(f.status) && I.fil(f)).sort((a, b) => a.vencimento.localeCompare(b.vencimento)).slice(0, 8);
  const ren = S.ctr.filter(c => ativo(c) && c.fim && diasAte(c.fim) <= 90).length;
  const fatMes = S.fat.filter(f => f.competencia === ma && f.status !== "cancelada" && I.fil(f));
  const porEmp = agrupar(fatMes, f => f.empresa, vFat), porCC = agrupar(fatMes, f => f.centro_custo, vFat);
  const tiles = [
    ["Custo de TI no mês", brl0(I.realMes), var_ == null ? fMesLongo(ma) : `<span class="${var_ > 0 ? "up" : "down"}">${var_ > 0 ? "▲" : "▼"} ${pct(Math.abs(var_))}</span> vs ${fMes(addMes(ma, -1))}`, "faturas"],
    ["Custo no ano", brl0(I.realAno), `Projeção anual: ${brl0(I.realAno / Number(ma.slice(5, 7)) * 12)}`, "relatorios"],
    ["Orçado × realizado (ano)", pct(exec, 0), `${brl0(I.realAno)} de ${brl0(I.orcAteMes)} orçados até ${fMes(ma)}`, "orcamento", exec > 100],
    ["Faturas pagas no prazo", pct(I.pctPrazo, 0), `${I.noPrazo} de ${I.pagas} pagas em ${I.ano}`, "faturas", I.pctPrazo != null && I.pctPrazo < 90],
    ["Economia com renegociações", brl0(I.economiaAno), `${brl0(I.economiaMes)} por mês, renegociado em ${I.ano}`, "contratos"],
    ["Desperdício com licenças", brl0(I.desperdicio), "por mês, em licenças sem uso", "licencas", I.desperdicio > 0],
    ["Dependência de críticos", pct(I.total12 ? 100 * I.critCusto / I.total12 : null, 0), `do custo de 12 meses · 3 maiores = ${pct(I.total12 ? 100 * I.top3 / I.total12 : null, 0)}`, "fornecedores"],
    ["Alertas em aberto", ab.length, `${ab.filter(a => a.nivel === "critico").length} críticos · ${ren} contratos vencem em 90 dias`, "alertas", ab.some(a => a.nivel === "critico")],
  ];
  const emps = unicos(S.fat.map(f => f.empresa).concat(lista("empresas")));
  return head("Painel", `Indicadores financeiros e operacionais de TI · ${fMesLongo(ma)}`,
    `${emps.length ? `<select data-f="pEmp" aria-label="Empresa" style="border:1px solid var(--border);border-radius:9px;padding:9px 12px;font-weight:600"><option value="">Todas as empresas</option>${emps.map(e => `<option ${S.f.pEmp === e ? "selected" : ""}>${esc(e)}</option>`).join("")}</select>` : ""}
     <button class="btn" data-act="go" data-v="relatorios">${ICON("chart")}Relatórios</button>`)
  + `<div class="tiles k4">${tiles.map(([t, b, m, v, hot]) => `<button class="card tile ${hot ? "hot" : ""}" data-act="go" data-v="${v}"><div class="ti">${esc(t)}</div><div class="big">${esc(String(b))}</div><div class="mini">${m}</div></button>`).join("")}</div>
  <div class="card panel"><div class="panelhead"><h2>Evolução das despesas · últimos 12 meses</h2><span class="muted">Realizado × orçado</span></div>
    <div class="fig" id="fig12"><svg></svg></div>
    <div class="legend"><span><i style="background:var(--serie-1)"></i>Realizado</span><span><i style="background:var(--accent)"></i>Previsto (não recebido)</span><span><i style="background:var(--pink);height:3px"></i>Orçado</span></div></div>
  <div class="grid2">
    <div class="card panel"><div class="panelhead"><h2>Custo por empresa · ${esc(fMes(ma))}</h2></div>${barras(porEmp, soma(porEmp, x => x.v))}</div>
    <div class="card panel"><div class="panelhead"><h2>Custo por centro de custo · ${esc(fMes(ma))}</h2></div>${barras(porCC, soma(porCC, x => x.v))}</div>
    <div class="card panel"><div class="panelhead"><h2>Maiores fornecedores · 12 meses</h2><span class="muted">Rosa = crítico</span></div>
      ${barras(I.ranking.slice(0, 8).map(x => ({ l: fNome(x.id), v: x.v, c: I.critIds.has(x.id) })), I.total12, brl0, x => x.c ? "crit" : "")}</div>
    <div class="card panel"><div class="panelhead"><h2>Alertas</h2><button class="linkbtn" data-act="go" data-v="alertas">Ver todos</button></div>
      ${ab.length ? ab.slice(0, 7).map(alertaLinha).join("") : `<p class="muted">Nenhum alerta em aberto.</p>`}</div>
  </div>
  <div class="card panel"><div class="panelhead"><h2>Próximos vencimentos</h2><button class="linkbtn" data-act="go" data-v="faturas">Ver faturas</button></div>
    ${venc.length ? `<div class="tablewrap"><table class="stack"><thead><tr><th>Vencimento</th><th>Fornecedor</th><th>Competência</th><th>Situação</th><th class="num">Valor</th></tr></thead><tbody>
    ${venc.map(f => { const d = diasAte(f.vencimento); return `<tr class="click" data-act="fatura" data-id="${f.id}"><td data-l="Vencimento">${fDia(f.vencimento)} ${d < 0 ? `<span class="chip urg">vencida</span>` : d <= 3 ? `<span class="chip urg">${d === 0 ? "hoje" : d + "d"}</span>` : d <= 7 ? `<span class="chip warn">${d}d</span>` : ""}</td><td data-l="Fornecedor">${esc(fNome(f.fornecedor_id))}</td><td data-l="Competência">${fMes(f.competencia)}</td><td data-l="Situação">${pill(ST_FAT, f.status)}</td><td class="num" data-l="Valor">${brl(vFat(f))}</td></tr>`; }).join("")}</tbody></table></div>` : `<p class="muted">Nada a vencer.</p>`}</div>`;
}
function desenharGrafico() {
  const box = $("fig12"); if (!box) return;
  const I = indicadores(), svg = box.querySelector("svg");
  const draw = () => {
    const W = box.clientWidth, H = box.clientHeight; if (!W) return;
    const pad = { l: W < 520 ? 8 : 64, r: 8, t: 12, b: 26 };
    const real = I.meses12.map(m => soma(S.fat.filter(f => f.competencia === m && !["prevista","cancelada"].includes(f.status) && I.fil(f)), vFat));
    const prev = I.meses12.map(m => soma(S.fat.filter(f => f.competencia === m && f.status === "prevista" && I.fil(f)), vFat));
    const orc = I.meses12.map(m => orcPorMes(Number(m.slice(0, 4)), o => !I.emp || o.empresa === I.emp)[m] || 0);
    const max = Math.max(1, ...real.map((v, i) => v + prev[i]), ...orc) * 1.1;
    const bw = (W - pad.l - pad.r) / 12, y = v => pad.t + (H - pad.t - pad.b) * (1 - v / max);
    let s = "";
    if (W >= 520) for (let k = 0; k <= 4; k++) { const v = max * k / 4; s += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--row)"/><text x="${pad.l - 8}" y="${y(v) + 4}" text-anchor="end">${esc(v >= 1000 ? Math.round(v / 1000).toLocaleString("pt-BR") + " mil" : Math.round(v))}</text>`; }
    I.meses12.forEach((m, i) => {
      const x = pad.l + i * bw + bw * .18, w = bw * .64;
      s += `<rect x="${x}" y="${y(real[i])}" width="${w}" height="${y(0) - y(real[i])}" rx="3" fill="var(--serie-1)"><title>${fMes(m)}: ${brl(real[i])}</title></rect>`;
      if (prev[i]) s += `<rect x="${x}" y="${y(real[i] + prev[i])}" width="${w}" height="${y(0) - y(prev[i])}" rx="3" fill="var(--accent)"><title>${fMes(m)} previsto: ${brl(prev[i])}</title></rect>`;
      if (W >= 360 || i % 2 === 0) s += `<text x="${x + w / 2}" y="${H - 8}" text-anchor="middle">${fMes(m)}</text>`;
    });
    const pts = orc.map((v, i) => v ? `${pad.l + i * bw + bw / 2},${y(v)}` : null);
    let path = "", on = false; pts.forEach(p => { if (p) { path += (on ? "L" : "M") + p; on = true; } else on = false; });
    if (path) s += `<path d="${path}" fill="none" stroke="var(--pink)" stroke-width="2.5"/>` + pts.map((p, i) => p ? `<circle cx="${p.split(",")[0]}" cy="${p.split(",")[1]}" r="3.5" fill="var(--pink)"><title>Orçado ${fMes(I.meses12[i])}: ${brl(orc[i])}</title></circle>` : "").join("");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.innerHTML = s;
  };
  draw();
  if (window._ro) window._ro.disconnect(); window._ro = new ResizeObserver(draw); window._ro.observe(box);
}

// ---------- alertas ----------
const TIPO_AL = { vencimento:"Vencimento", nao_recebida:"Fatura não recebida", renovacao:"Renovação", cancelamento:"Prazo de cancelamento", duplicada:"Fatura duplicada",
  divergencia:"Aumento de valor", licenca_ociosa:"Licenças ociosas", licenca_revisao:"Revisão de licenças" };
const alertaLinha = a => `<div class="al ${a.nivel === "critico" ? "late" : a.nivel === "info" ? "info" : ""}" data-act="alerta" data-id="${a.id}"><i></i><span><b>${esc(a.titulo)}</b><br>${esc(a.detalhe)}</span><small class="muted">${fDia(a.criado_em)}</small></div>`;
function alertasHTML() {
  let l = S.alr.filter(a => S.mostrarResolvidos || !a.resolvido_em);
  if (S.f.tipo) l = l.filter(a => a.tipo === S.f.tipo);
  if (S.f.nivel) l = l.filter(a => a.nivel === S.f.nivel);
  l.sort((a, b) => (!!a.resolvido_em - !!b.resolvido_em) || ((b.nivel === "critico") - (a.nivel === "critico")) || b.id - a.id);
  return head("Alertas", "Gerados todo dia às 7h: vencimentos, renovações, cancelamento, faturas não recebidas, duplicadas, aumentos de valor e licenças ociosas.",
    pode("admin") ? `<button class="btn" data-act="rotina">${ICON("refresh")}Verificar agora</button>` : "")
  + `<div class="card filters">${sel("tipo", Object.entries(TIPO_AL), "Todos os tipos")}${sel("nivel", [["critico","Crítico"],["aviso","Aviso"],["info","Informativo"]], "Todos os níveis")}
     <label class="check"><input type="checkbox" data-act="resolvidos" ${S.mostrarResolvidos ? "checked" : ""}> Mostrar resolvidos</label></div>`
  + (l.length ? `<div class="card tablewrap"><table class="stack"><thead><tr><th>Alerta</th><th>Tipo</th><th>Criado</th><th></th></tr></thead><tbody>${l.map(a => `<tr>
      <td data-l="Alerta"><b style="color:var(--heading)">${a.nivel === "critico" ? `<span class="chip urg">crítico</span> ` : ""}${esc(a.titulo)}</b><small>${esc(a.detalhe)}</small></td>
      <td data-l="Tipo">${esc(TIPO_AL[a.tipo] || a.tipo)}</td><td data-l="Criado">${fDia(a.criado_em)}${a.resolvido_em ? `<small>Resolvido ${fDia(a.resolvido_em)} · ${esc(a.resolvido_por)}</small>` : ""}</td>
      <td class="num">${a.entidade_id ? `<button class="btn sm" data-act="alerta" data-id="${a.id}">Abrir</button> ` : ""}${!a.resolvido_em && pode("fatura") ? `<button class="btn sm ghost" data-act="resolver" data-id="${a.id}">${ICON("ok")}Resolver</button>` : ""}</td></tr>`).join("")}</tbody></table></div>`
    : vazio("Nenhum alerta", "Tudo em dia."));
}

// ---------- fornecedores ----------
const mediaAva = id => { const a = S.ava.filter(x => x.fornecedor_id === id); return a.length ? soma(a, x => (x.qualidade + x.prazo + x.suporte + x.custo) / 4) / a.length : null; };
const estrelas = n => n == null ? `<span class="muted">—</span>` : `<span class="stars" title="${n.toFixed(1)} de 5">${"★".repeat(Math.round(n))}${"☆".repeat(5 - Math.round(n))}</span>`;
function fornecedoresHTML() {
  const de12 = addMes(mesAtual(), -11);
  let l = S.forn.slice();
  if (S.q) { const q = norm(S.q), qd = S.q.replace(/\D/g, ""); l = l.filter(f => norm(f.razao_social + " " + f.nome_fantasia + " " + f.categoria + " " + f.responsavel_interno).includes(q) || (qd.length > 3 && f.cnpj.includes(qd))); }
  if (S.f.cat) l = l.filter(f => f.categoria === S.f.cat);
  if (S.f.crit) l = l.filter(f => S.f.crit === "1" ? f.critico : !f.critico);
  if (S.f.ativo !== "todos") l = l.filter(f => S.f.ativo === "0" ? !f.ativo : f.ativo);
  const custo = id => soma(S.fat.filter(f => f.fornecedor_id === id && f.competencia >= de12 && f.competencia <= mesAtual()), vFat);
  l.sort((a, b) => custo(b.id) - custo(a.id));
  return head("Fornecedores", `${S.forn.filter(f => f.ativo).length} ativos · ${S.forn.filter(f => f.critico && f.ativo).length} críticos`,
    pode("cadastro") ? `<button class="btn" data-act="importar">${ICON("upload")}Importar planilha</button><button class="btn primary" data-act="fornForm">${ICON("plus")}Novo fornecedor</button>` : "")
  + `<div class="card filters">${busca("Buscar por nome, CNPJ, categoria ou responsável")}${sel("cat", unicos(lista("categorias").concat(S.forn.map(f => f.categoria))), "Todas as categorias")}
     ${sel("crit", [["1","Críticos"],["0","Não críticos"]], "Críticos e não críticos")}${sel("ativo", [["todos","Ativos e inativos"],["0","Só inativos"]], "Só ativos")}</div>`
  + (l.length ? `<div class="card tablewrap"><table class="stack"><thead><tr><th>Fornecedor</th><th>CNPJ</th><th>Categoria</th><th class="num">Contratos ativos</th><th class="num">Custo 12 meses</th><th>Avaliação</th></tr></thead><tbody>
    ${l.map(f => `<tr class="click" data-act="fornecedor" data-id="${f.id}"><td data-l="Fornecedor"><b style="color:var(--heading)">${esc(f.nome_fantasia || f.razao_social)}</b> ${f.critico ? `<span class="chip urg">crítico</span>` : ""}${f.ativo ? "" : ` <span class="pill st-desc">inativo</span>`}<small>${esc(f.razao_social)}${f.responsavel_interno ? " · resp. " + esc(f.responsavel_interno) : ""}</small></td>
      <td data-l="CNPJ">${esc(fCnpj(f.cnpj))}</td><td data-l="Categoria">${esc(f.categoria)}</td><td class="num" data-l="Contratos">${S.ctr.filter(c => c.fornecedor_id === f.id && ativo(c)).length}</td>
      <td class="num" data-l="Custo 12m">${brl0(custo(f.id))}</td><td data-l="Avaliação">${estrelas(mediaAva(f.id))}</td></tr>`).join("")}</tbody></table></div>`
    : vazio("Nenhum fornecedor", S.forn.length ? "Ajuste os filtros." : "Cadastre o primeiro fornecedor ou importe a planilha do sistema antigo."));
}

// ---------- contratos ----------
function avisosCtr(c) {
  const out = [];
  if (ativo(c) && c.fim) {
    const d = diasAte(c.fim), lim = c.aviso_previo_dias ? diasAte(addDias(c.fim, -c.aviso_previo_dias)) : null;
    if (d < 0) out.push(`<span class="chip urg">vencido há ${-d}d</span>`); else if (d <= 90) out.push(`<span class="chip ${d <= 30 ? "urg" : "warn"}">termina em ${d}d</span>`);
    if (lim != null && lim >= 0 && lim <= 30) out.push(`<span class="chip urg">cancelar até ${fDia(addDias(c.fim, -c.aviso_previo_dias))}</span>`);
  }
  if (ativo(c) && c.mes_reajuste && c.indice_reajuste !== "Sem reajuste") { const m = Number(mesAtual().slice(5, 7)); if (c.mes_reajuste === m || c.mes_reajuste === (m % 12) + 1) out.push(`<span class="chip">reajuste ${MESES[c.mes_reajuste - 1]}</span>`); }
  return out.join(" ");
}
const addDias = (d, n) => { const x = new Date(d + "T12:00:00"); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
function contratosHTML() {
  let l = S.ctr.slice();
  if (S.q) { const q = norm(S.q); l = l.filter(c => norm(c.objeto + " " + c.numero + " " + fNome(c.fornecedor_id) + " " + c.sla).includes(q)); }
  if (S.f.st) l = l.filter(c => c.status === S.f.st); else l = l.filter(c => ativo(c));
  if (S.f.cat) l = l.filter(c => c.categoria === S.f.cat);
  if (S.f.emp) l = l.filter(c => c.empresa === S.f.emp);
  if (S.f.forn) l = l.filter(c => c.fornecedor_id === Number(S.f.forn));
  if (S.f.prazo) l = l.filter(c => c.fim && diasAte(c.fim) <= Number(S.f.prazo));
  l.sort((a, b) => (a.fim || "9999").localeCompare(b.fim || "9999"));
  const totMes = soma(S.ctr.filter(ativo), mensalCtr);
  return head("Contratos", `${S.ctr.filter(ativo).length} vigentes · ${brl0(totMes)} por mês · ${brl0(totMes * 12)} por ano`,
    pode("cadastro") ? `<button class="btn primary" data-act="ctrForm">${ICON("plus")}Novo contrato</button>` : "")
  + `<div class="card filters">${busca("Buscar por objeto, número, fornecedor ou SLA")}${sel("st", Object.entries(ST_CTR).map(([k, v]) => [k, v[0]]), "Vigentes e em renovação")}
     ${sel("cat", unicos(lista("categorias").concat(S.ctr.map(c => c.categoria))), "Todas as categorias")}${sel("emp", unicos(lista("empresas").concat(S.ctr.map(c => c.empresa))), "Todas as empresas")}
     ${sel("forn", opcoesForn(), "Todos os fornecedores")}${sel("prazo", [["30","Terminam em 30 dias"],["60","Terminam em 60 dias"],["90","Terminam em 90 dias"],["180","Terminam em 180 dias"]], "Qualquer vigência")}</div>`
  + (l.length ? `<div class="card tablewrap"><table class="stack"><thead><tr><th>Contrato</th><th>Fornecedor</th><th class="num">Valor</th><th>Vigência</th><th>Reajuste</th><th>Situação</th></tr></thead><tbody>
    ${l.map(c => `<tr class="click" data-act="contrato" data-id="${c.id}"><td data-l="Contrato"><b style="color:var(--heading)">${esc(c.objeto)}</b><small>${esc([c.numero && "Nº " + c.numero, c.categoria, c.centro_custo].filter(Boolean).join(" · "))}</small>${avisosCtr(c) ? `<div style="margin-top:4px;display:flex;gap:4px;flex-wrap:wrap">${avisosCtr(c)}</div>` : ""}</td>
      <td data-l="Fornecedor">${esc(fNome(c.fornecedor_id))}</td><td class="num" data-l="Valor">${brl(c.valor)}<small>${esc(PER[c.periodicidade][0])}</small></td>
      <td data-l="Vigência">${fDia(c.inicio)} a ${c.fim ? fDia(c.fim) : "indeterminado"}${c.renovacao_automatica ? `<small>renovação automática</small>` : ""}</td>
      <td data-l="Reajuste">${esc(c.indice_reajuste)}${c.mes_reajuste ? `<small>em ${MESES[c.mes_reajuste - 1]}</small>` : ""}</td><td data-l="Situação">${pill(ST_CTR, c.status)}</td></tr>`).join("")}</tbody></table></div>`
    : vazio("Nenhum contrato", S.ctr.length ? "Ajuste os filtros." : "Cadastre o primeiro contrato."));
}

// ---------- faturas ----------
function faturasHTML() {
  const ma = mesAtual();
  let l = S.fat.slice();
  if (S.f.comp) l = l.filter(f => f.competencia.slice(0, 7) === S.f.comp);
  if (S.f.st) l = S.f.st === "abertas" ? l.filter(f => ["prevista","recebida","aprovada"].includes(f.status)) : S.f.st === "alerta" ? l.filter(f => f.divergencia || f.duplicada_de) : l.filter(f => f.status === S.f.st);
  if (S.f.forn) l = l.filter(f => f.fornecedor_id === Number(S.f.forn));
  if (S.f.cc) l = l.filter(f => f.centro_custo === S.f.cc);
  if (S.q) { const q = norm(S.q); l = l.filter(f => norm(fNome(f.fornecedor_id) + " " + f.numero_nf + " " + f.observacoes + " " + ((ctr(f.contrato_id) || {}).objeto || "")).includes(q)); }
  // em aberto primeiro (vencimento mais próximo no topo); depois pagas e canceladas, das mais recentes para as mais antigas
  const emAberto = f => ["prevista","recebida","aprovada"].includes(f.status);
  l.sort((a, b) => (emAberto(b) - emAberto(a)) || (emAberto(a) ? a.vencimento.localeCompare(b.vencimento) : b.vencimento.localeCompare(a.vencimento)) || a.id - b.id);
  const ab = S.fat.filter(f => ["prevista","recebida","aprovada"].includes(f.status));
  const venc = ab.filter(f => f.vencimento < hoje());
  const tiles = [["Previstas · não recebidas", ab.filter(f => f.status === "prevista"), "prevista"], ["Recebidas · a aprovar", ab.filter(f => f.status === "recebida"), "recebida"],
    ["Aprovadas · a pagar", ab.filter(f => f.status === "aprovada"), "aprovada"], ["Vencidas em aberto", venc, "abertas", true], ["Com divergência ou duplicidade", S.fat.filter(f => f.status !== "cancelada" && (f.divergencia || f.duplicada_de)), "alerta", true]];
  const total = soma(l, vFat);
  return head("Faturas", "Valores, competência, vencimentos, boletos e notas fiscais. Fluxo: prevista → recebida → aprovada → paga.",
    (pode("fatura") ? `<button class="btn" data-act="gerarPrev">${ICON("refresh")}Gerar previsão do mês</button><button class="btn primary" data-act="fatForm">${ICON("plus")}Lançar fatura</button>` : ""))
  + `<div class="tiles">${tiles.map(([t, a, st, hot]) => `<button class="card tile ${hot && a.length ? "hot" : ""}" data-act="fatTile" data-st="${st}"><div class="ti">${esc(t)}</div><div class="big">${a.length}</div><div class="mini">${brl0(soma(a, vFat))}</div></button>`).join("")}</div>
  <div class="card filters">${busca("Buscar por fornecedor, NF, contrato ou observação")}
     <input type="month" data-f="comp" value="${esc(S.f.comp || "")}" aria-label="Competência (vazio = todos os meses)" title="Competência (vazio = todos os meses)">${S.f.comp ? `<button class="btn sm ghost" data-act="fatTodos" style="justify-self:start">Ver todos os meses</button>` : ""}
     ${sel("st", [["abertas","Em aberto"],["alerta","Com divergência/duplicidade"]].concat(Object.entries(ST_FAT).map(([k, v]) => [k, v[0]])), "Todas as situações")}
     ${sel("forn", opcoesForn(), "Todos os fornecedores")}${sel("cc", unicos(lista("centros_custo").concat(S.fat.map(f => f.centro_custo))), "Todos os centros de custo")}</div>`
  + (l.length ? `<div class="card tablewrap"><table class="stack"><thead><tr><th>Fornecedor</th><th>Competência</th><th>NF</th><th>Vencimento</th><th>Situação</th><th class="num">Valor</th><th></th></tr></thead><tbody>
    ${l.map(f => { const d = diasAte(f.vencimento), aberta = ["prevista","recebida","aprovada"].includes(f.status); return `<tr class="click" data-act="fatura" data-id="${f.id}">
      <td data-l="Fornecedor"><b style="color:var(--heading)">${esc(fNome(f.fornecedor_id))}</b><small>${esc((ctr(f.contrato_id) || {}).objeto || "Sem contrato")}${f.centro_custo ? " · " + esc(f.centro_custo) : ""}</small>
        ${f.duplicada_de ? `<span class="chip urg">possível duplicada de #${f.duplicada_de}</span> ` : ""}${f.divergencia ? `<span class="chip urg" title="${esc(f.divergencia)}">acima do contratado</span>` : ""}</td>
      <td data-l="Competência">${fMes(f.competencia)}</td><td data-l="NF">${esc(f.numero_nf) || `<span class="muted">—</span>`}${f.parcela ? ` <span class="chip" title="Parcela">${f.parcela}/${f.parcelas}</span>` : ""}</td>
      <td data-l="Vencimento">${fDia(f.vencimento)} ${aberta && d < 0 ? `<span class="chip urg">vencida</span>` : aberta && d <= 7 ? `<span class="chip warn">${d}d</span>` : ""}${f.pago_em ? `<small>pago ${fDia(f.pago_em)}${f.pago_em > f.vencimento ? " · atraso" : ""}</small>` : ""}</td>
      <td data-l="Situação">${pill(ST_FAT, f.status)}</td>
      <td class="num" data-l="Valor">${brl(vFat(f))}${f.status !== "prevista" && f.valor_previsto != null && Number(f.valor) !== Number(f.valor_previsto) ? `<small>contrato ${brl(f.valor_previsto)}</small>` : ""}</td>
      <td class="num">${acaoFatura(f)}</td></tr>`; }).join("")}</tbody>
      <tfoot><tr><td colspan="5">${l.length} faturas</td><td class="num">${brl(total)}</td><td></td></tr></tfoot></table></div>`
    : vazio("Nenhuma fatura", "Ajuste a competência ou os filtros."));
}
function acaoFatura(f) {
  if (f.status === "prevista" && pode("fatura")) return `<button class="btn sm" data-act="fatForm" data-id="${f.id}" data-lancar="1">Lançar</button>`;
  if (f.status === "recebida" && pode("aprovar")) return `<button class="btn sm ok" data-act="fatAprovar" data-id="${f.id}">${ICON("ok")}Aprovar</button>`;
  if (f.status === "aprovada" && pode("pagar")) return `<button class="btn sm ok" data-act="fatPagar" data-id="${f.id}">Registrar pagamento</button>`;
  return "";
}

// ---------- licenças ----------
function licencasHTML() {
  let l = S.lic.slice();
  if (S.q) { const q = norm(S.q); l = l.filter(x => norm(x.produto + " " + x.tipo + " " + fNome(x.fornecedor_id) + " " + x.responsavel).includes(q)); }
  if (S.f.forn) l = l.filter(x => x.fornecedor_id === Number(S.f.forn));
  if (S.f.oc) l = l.filter(x => x.contratadas > x.utilizadas);
  l.sort((a, b) => (b.contratadas - b.utilizadas) * b.custo_unitario - (a.contratadas - a.utilizadas) * a.custo_unitario);
  const des = soma(S.lic, x => Math.max(0, x.contratadas - x.utilizadas) * x.custo_unitario), tot = soma(S.lic, x => x.contratadas * x.custo_unitario);
  return head("Licenças", `${soma(S.lic, x => x.contratadas)} contratadas · ${soma(S.lic, x => x.utilizadas)} em uso · desperdício de ${brl0(des)} por mês (${pct(tot ? 100 * des / tot : null, 0)} do custo)`,
    pode("cadastro") ? `<button class="btn primary" data-act="licForm">${ICON("plus")}Nova licença</button>` : "")
  + `<div class="card filters">${busca("Buscar por produto, fornecedor ou responsável")}${sel("forn", opcoesForn(), "Todos os fornecedores")}${sel("oc", [["1","Só com licenças ociosas"]], "Todas")}</div>`
  + (l.length ? `<div class="card tablewrap"><table class="stack"><thead><tr><th>Produto</th><th class="num">Contratadas</th><th class="num">Em uso</th><th class="num">Disponíveis</th><th>Uso</th><th class="num">Custo/mês</th><th class="num">Ocioso/mês</th><th>Última revisão</th><th></th></tr></thead><tbody>
    ${l.map(x => { const u = x.contratadas ? 100 * x.utilizadas / x.contratadas : 0, oc = Math.max(0, x.contratadas - x.utilizadas); const rev = !x.ultima_revisao || diasAte(x.ultima_revisao) < -30; return `<tr class="click" data-act="licForm" data-id="${x.id}">
      <td data-l="Produto"><b style="color:var(--heading)">${esc(x.produto)}</b><small>${esc(fNome(x.fornecedor_id))} · ${esc(x.tipo)}${x.responsavel ? " · " + esc(x.responsavel) : ""}</small></td>
      <td class="num" data-l="Contratadas">${x.contratadas}</td><td class="num" data-l="Em uso">${x.utilizadas}</td><td class="num" data-l="Disponíveis">${x.contratadas - x.utilizadas}</td>
      <td data-l="Uso"><div class="meter" title="${pct(u, 0)}"><span class="${u < 70 ? "bad" : u < 90 ? "warn" : ""}" style="width:${Math.min(100, u)}%"></span></div><small>${pct(u, 0)}</small></td>
      <td class="num" data-l="Custo/mês">${brl(x.contratadas * x.custo_unitario)}</td><td class="num" data-l="Ocioso/mês">${oc ? `<b style="color:var(--danger)">${brl(oc * x.custo_unitario)}</b>` : "—"}</td>
      <td data-l="Revisão">${x.ultima_revisao ? fDia(x.ultima_revisao) : "nunca"} ${rev ? `<span class="chip warn">revisar</span>` : ""}</td>
      <td class="num">${pode("cadastro") ? `<button class="btn sm" data-act="licContar" data-id="${x.id}">Atualizar uso</button>` : ""}</td></tr>`; }).join("")}</tbody></table></div>`
    : vazio("Nenhuma licença", "Cadastre as licenças e assinaturas contratadas."));
}

// ---------- serviços ----------
function servicosHTML() {
  let l = S.srv.slice(); const de12 = addDias(hoje(), -365);
  if (S.q) { const q = norm(S.q); l = l.filter(s => norm(s.nome + " " + s.descricao + " " + fNome(s.fornecedor_id) + " " + s.area_usuaria).includes(q)); }
  if (S.f.crit) l = l.filter(s => s.criticidade === S.f.crit);
  if (S.f.sit) l = l.filter(s => s.situacao === S.f.sit);
  const ord = { critica:0, alta:1, media:2, baixa:3 }; l.sort((a, b) => ord[a.criticidade] - ord[b.criticidade] || a.nome.localeCompare(b.nome));
  return head("Serviços", "Sistemas e serviços contratados, criticidade e disponibilidade.", pode("cadastro") ? `<button class="btn primary" data-act="srvForm">${ICON("plus")}Novo serviço</button>` : "")
  + `<div class="card filters">${busca("Buscar por serviço, fornecedor ou área")}${sel("crit", Object.entries(CRIT).map(([k, v]) => [k, v[0]]), "Toda criticidade")}${sel("sit", Object.entries(SITU).map(([k, v]) => [k, v[0]]), "Toda situação")}</div>`
  + (l.length ? `<div class="card tablewrap"><table class="stack"><thead><tr><th>Serviço</th><th>Criticidade</th><th class="num">Disponibilidade</th><th>Situação</th><th class="num">Incidentes 12m</th></tr></thead><tbody>
    ${l.map(s => { const abaixo = s.disponibilidade_meta != null && s.disponibilidade_real != null && Number(s.disponibilidade_real) < Number(s.disponibilidade_meta); return `<tr class="click" data-act="srvForm" data-id="${s.id}">
      <td data-l="Serviço"><b style="color:var(--heading)">${esc(s.nome)}</b><small>${esc(fNome(s.fornecedor_id))}${s.area_usuaria ? " · " + esc(s.area_usuaria) : ""}</small></td>
      <td data-l="Criticidade">${pill(CRIT, s.criticidade)}</td>
      <td class="num" data-l="Disponibilidade">${s.disponibilidade_real != null ? `<b style="color:${abaixo ? "var(--danger)" : "var(--heading)"}">${pct(s.disponibilidade_real, 2)}</b>` : "—"}<small>meta ${s.disponibilidade_meta != null ? pct(s.disponibilidade_meta, 2) : "—"}</small></td>
      <td data-l="Situação">${pill(SITU, s.situacao)}</td><td class="num" data-l="Incidentes">${S.inc.filter(i => i.servico_id === s.id && i.inicio.slice(0, 10) >= de12).length}</td></tr>`; }).join("")}</tbody></table></div>`
    : vazio("Nenhum serviço", "Cadastre os sistemas e serviços que a TI contrata."));
}

// ---------- orçamento ----------
function orcamentoHTML() {
  const ano = S.ano, meses = Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, "0")}-01`);
  const emp = S.f.emp || "";
  const om = orcPorMes(ano, o => !emp || o.empresa === emp), cm = custoPorMes(f => !emp || f.empresa === emp);
  const linhas = {}; for (const o of S.orc.filter(o => o.ano === ano && (!emp || o.empresa === emp))) { const k = [o.empresa, o.centro_custo, o.categoria].join("|"); (linhas[k] = linhas[k] || {})[o.mes] = Number(o.valor); }
  const realLinha = k => { const [e, cc, cat] = k.split("|"); return meses.map(m => soma(S.fat.filter(f => f.competencia === m && f.empresa === e && f.centro_custo === cc && f.categoria === cat), vFat)); };
  const tO = soma(meses, m => om[m]), tR = soma(meses, m => cm[m]), ma = mesAtual();
  const anos = unicos(S.orc.map(o => String(o.ano)).concat([String(new Date().getFullYear()), String(new Date().getFullYear() + 1)]));
  return head("Orçamento", "Previsto × realizado, mensal e anual.",
    `<select data-act="ano" aria-label="Ano" style="border:1px solid var(--border);border-radius:9px;padding:9px 12px;font-weight:700">${anos.map(a => `<option ${Number(a) === ano ? "selected" : ""}>${a}</option>`).join("")}</select>
     ${pode("orcamento") ? `<button class="btn primary" data-act="orcForm">${ICON("plus")}Linha de orçamento</button>` : ""}`)
  + `<div class="card filters">${sel("emp", unicos(lista("empresas").concat(S.orc.map(o => o.empresa))), "Todas as empresas")}</div>
  <div class="tiles">
    <div class="card tile"><div class="ti">Orçado no ano</div><div class="big">${brl0(tO)}</div><div class="mini">${ano}</div></div>
    <div class="card tile"><div class="ti">Realizado + previsto</div><div class="big">${brl0(tR)}</div><div class="mini">faturas de ${ano}</div></div>
    <div class="card tile ${tR > tO && tO ? "hot" : ""}"><div class="ti">Saldo</div><div class="big">${brl0(tO - tR)}</div><div class="mini">${tO ? pct(100 * tR / tO, 0) + " do orçado" : "sem orçamento cadastrado"}</div></div></div>
  <div class="card panel"><div class="panelhead"><h2>Mês a mês</h2></div><div class="tablewrap"><table><thead><tr><th>Mês</th><th class="num">Orçado</th><th class="num">Realizado</th><th class="num">Diferença</th><th class="num">%</th><th style="width:30%">Execução</th></tr></thead><tbody>
    ${meses.map(m => { const o = om[m] || 0, r = cm[m] || 0, p = o ? 100 * r / o : null; return `<tr${m === ma ? ` style="background:var(--accent-soft)"` : ""}><td>${fMesLongo(m)}</td><td class="num">${brl0(o)}</td><td class="num">${brl0(r)}</td>
      <td class="num" style="color:${r > o ? "var(--danger)" : "var(--ok-fg)"}">${brl0(o - r)}</td><td class="num">${pct(p, 0)}</td><td><div class="meter"><span class="${p > 100 ? "bad" : p > 90 ? "warn" : ""}" style="width:${Math.min(100, p || 0)}%"></span></div></td></tr>`; }).join("")}</tbody>
    <tfoot><tr><td>Total ${ano}</td><td class="num">${brl0(tO)}</td><td class="num">${brl0(tR)}</td><td class="num">${brl0(tO - tR)}</td><td class="num">${pct(tO ? 100 * tR / tO : null, 0)}</td><td></td></tr></tfoot></table></div></div>
  <div class="card panel"><div class="panelhead"><h2>Linhas do orçamento</h2><span class="muted">Empresa · centro de custo · categoria</span></div>
    ${Object.keys(linhas).length ? `<div class="tablewrap"><table class="stack"><thead><tr><th>Linha</th><th class="num">Orçado</th><th class="num">Realizado</th><th class="num">Saldo</th><th></th></tr></thead><tbody>
    ${Object.entries(linhas).sort().map(([k, ms]) => { const [e, cc, cat] = k.split("|"), o = soma(Object.values(ms), v => v), r = soma(realLinha(k), v => v); return `<tr><td data-l="Linha"><b style="color:var(--heading)">${esc(cc || "Sem centro de custo")}</b><small>${esc([e, cat].filter(Boolean).join(" · "))}</small></td>
      <td class="num" data-l="Orçado">${brl0(o)}</td><td class="num" data-l="Realizado">${brl0(r)}</td><td class="num" data-l="Saldo" style="color:${r > o ? "var(--danger)" : "var(--ok-fg)"}">${brl0(o - r)}</td>
      <td class="num">${pode("orcamento") ? `<button class="btn sm" data-act="orcForm" data-k="${esc(k)}">${ICON("edit")}Editar meses</button>` : ""}</td></tr>`; }).join("")}</tbody></table></div>`
    : `<p class="muted">Nenhuma linha de orçamento em ${ano}. Use “Linha de orçamento” para lançar os valores previstos por mês.</p>`}</div>`;
}

// ---------- incidentes ----------
const durTxt = i => { if (!i.fim) return "em aberto"; const h = (new Date(i.fim) - new Date(i.inicio)) / 36e5; return h < 1 ? Math.round(h * 60) + " min" : h < 48 ? h.toFixed(1).replace(".", ",") + " h" : Math.round(h / 24) + " dias"; };
function incidentesHTML() {
  let l = S.inc.slice();
  if (S.q) { const q = norm(S.q); l = l.filter(i => norm(i.titulo + " " + i.descricao + " " + i.chamado + " " + fNome(i.fornecedor_id)).includes(q)); }
  if (S.f.st) l = l.filter(i => i.status === S.f.st);
  if (S.f.forn) l = l.filter(i => i.fornecedor_id === Number(S.f.forn));
  if (S.f.sev) l = l.filter(i => i.severidade === S.f.sev);
  l.sort((a, b) => (a.status === "aberto" ? 0 : 1) - (b.status === "aberto" ? 0 : 1) || b.inicio.localeCompare(a.inicio));
  const ano = String(new Date().getFullYear()), doAno = S.inc.filter(i => i.inicio.startsWith(ano));
  return head("Incidentes", `${S.inc.filter(i => i.status === "aberto").length} em aberto · ${doAno.length} em ${ano} · ${doAno.filter(i => i.sla_violado).length} com SLA violado · ${brl0(soma(doAno, i => i.credito))} em créditos`,
    pode("cadastro") ? `<button class="btn primary" data-act="incForm">${ICON("plus")}Registrar incidente</button>` : "")
  + `<div class="card filters">${busca("Buscar por título, chamado ou fornecedor")}${sel("st", [["aberto","Em aberto"],["resolvido","Resolvidos"]], "Todos")}${sel("forn", opcoesForn(), "Todos os fornecedores")}${sel("sev", Object.entries(CRIT).map(([k, v]) => [k, v[0]]), "Toda severidade")}</div>`
  + (l.length ? `<div class="card tablewrap"><table class="stack"><thead><tr><th>Incidente</th><th>Severidade</th><th>Início</th><th>Duração</th><th>SLA</th><th>Situação</th></tr></thead><tbody>
    ${l.map(i => `<tr class="click" data-act="incForm" data-id="${i.id}"><td data-l="Incidente"><b style="color:var(--heading)">${esc(i.titulo)}</b><small>${esc(fNome(i.fornecedor_id))}${i.servico_id ? " · " + esc((S.srv.find(s => s.id === i.servico_id) || {}).nome || "") : ""}${i.chamado ? " · chamado " + esc(i.chamado) : ""}</small></td>
      <td data-l="Severidade">${pill(CRIT, i.severidade)}</td><td data-l="Início">${fDH(i.inicio)}</td><td data-l="Duração">${durTxt(i)}</td>
      <td data-l="SLA">${i.sla_violado ? `<span class="chip urg">violado</span>` : `<span class="muted">ok</span>`}${Number(i.credito) ? `<small>crédito ${brl(i.credito)}</small>` : ""}</td>
      <td data-l="Situação">${i.status === "aberto" ? `<span class="pill st-bad">Aberto</span>` : `<span class="pill st-ok">Resolvido</span>`}</td></tr>`).join("")}</tbody></table></div>`
    : vazio("Nenhum incidente", "Registre aqui os problemas com fornecedores para ter o histórico."));
}

// ---------- relatórios ----------
const GRUPOS = { fornecedor:["Fornecedor", f => fNome(f.fornecedor_id)], categoria:["Categoria", f => f.categoria], centro_custo:["Centro de custo", f => f.centro_custo], empresa:["Empresa", f => f.empresa] };
function dadosRelatorio() {
  const ano = mesAtual().slice(0, 4), de = S.f.de || ano + "-01", ate = S.f.ate || mesAtual().slice(0, 7), g = S.f.g || "fornecedor";
  const meses = []; for (let m = de + "-01"; m <= ate + "-01"; m = addMes(m, 1)) meses.push(m);
  const fats = S.fat.filter(f => f.status !== "cancelada" && f.competencia >= de + "-01" && f.competencia <= ate + "-01" && (!S.f.emp || f.empresa === S.f.emp) && (S.f.sop !== "1" || f.status !== "prevista"));
  const fn = GRUPOS[g][1], m = {};
  for (const f of fats) { const k = fn(f) || "Não informado"; const r = m[k] = m[k] || { k, n:0, t:0, ms:{} }; r.n++; r.t += vFat(f); r.ms[f.competencia] = (r.ms[f.competencia] || 0) + vFat(f); }
  const linhas = Object.values(m).sort((a, b) => b.t - a.t), total = soma(linhas, r => r.t);
  return { de, ate, g, meses, linhas, total };
}
function relatoriosHTML() {
  const R = dadosRelatorio(), pm = S.f.pm === "1";
  return head("Relatórios", "Custos por fornecedor, categoria, centro de custo e empresa.",
    `<button class="btn" data-act="csv">${ICON("down")}Exportar CSV</button><button class="btn" data-act="imprimir">Imprimir</button>`)
  + `<div class="card filters">
      <label class="fld"><span>De</span><input type="month" data-f="de" value="${esc(R.de)}"></label>
      <label class="fld"><span>Até</span><input type="month" data-f="ate" value="${esc(R.ate)}"></label>
      <label class="fld"><span>Agrupar por</span><select data-f="g">${Object.entries(GRUPOS).map(([k, v]) => `<option value="${k}" ${R.g === k ? "selected" : ""}>${v[0]}</option>`).join("")}</select></label>
      <label class="fld"><span>Empresa</span>${sel("emp", unicos(lista("empresas").concat(S.fat.map(f => f.empresa))), "Todas")}</label>
      <label class="check"><input type="checkbox" data-fc="pm" ${pm ? "checked" : ""}> Mostrar mês a mês</label>
      <label class="check"><input type="checkbox" data-fc="sop" ${S.f.sop === "1" ? "checked" : ""}> Só faturas recebidas (sem previsões)</label></div>
  <div class="card panel"><div class="panelhead"><h2>${esc(GRUPOS[R.g][0])} · ${fMesLongo(R.de + "-01")} a ${fMesLongo(R.ate + "-01")}</h2><b style="color:var(--heading)">${brl(R.total)}</b></div>
    ${R.linhas.length ? `<div class="tablewrap"><table><thead><tr><th>${esc(GRUPOS[R.g][0])}</th>${pm ? R.meses.map(m => `<th class="num">${fMes(m)}</th>`).join("") : `<th class="num">Faturas</th><th class="num">Média mensal</th>`}<th class="num">Total</th><th class="num">%</th></tr></thead><tbody>
    ${R.linhas.map(r => `<tr><td><b style="color:var(--heading)">${esc(r.k)}</b></td>${pm ? R.meses.map(m => `<td class="num">${r.ms[m] ? brl0(r.ms[m]) : "—"}</td>`).join("") : `<td class="num">${r.n}</td><td class="num">${brl(r.t / R.meses.length)}</td>`}<td class="num"><b>${brl(r.t)}</b></td><td class="num">${pct(R.total ? 100 * r.t / R.total : null)}</td></tr>`).join("")}</tbody>
    <tfoot><tr><td>Total</td>${pm ? R.meses.map(m => `<td class="num">${brl0(soma(R.linhas, r => r.ms[m] || 0))}</td>`).join("") : `<td class="num">${soma(R.linhas, r => r.n)}</td><td class="num">${brl(R.total / R.meses.length)}</td>`}<td class="num">${brl(R.total)}</td><td class="num">100%</td></tr></tfoot></table></div>`
    : `<p class="muted">Sem faturas no período.</p>`}</div>
  <div class="card panel"><div class="panelhead"><h2>Relatório gerencial mensal</h2><span class="muted">Gerado e enviado à diretoria no 1º dia útil de cada mês</span></div>
    <div class="actions" style="margin-bottom:12px"><button class="btn sm" data-act="relGerar">Gerar o do mês anterior agora</button>${pode("admin") ? `<button class="btn sm" data-act="relGerar" data-enviar="1">${ICON("bell")}Gerar e enviar por e-mail</button>` : ""}</div>
    ${S.rel.length ? `<div class="files">${S.rel.slice().sort((a, b) => b.referencia.localeCompare(a.referencia)).map(r => `<div class="file">${ICON("file")}<span class="nm"><button data-act="relVer" data-id="${r.id}">Relatório de ${fMesLongo(r.referencia)}</button></span><small>${brl0(r.dados.realizado_mes)} · gerado ${fDH(r.gerado_em)}</small></div>`).join("")}</div>` : `<p class="muted">Nenhum relatório gerado ainda.</p>`}</div>`;
}
function csvRelatorio() {
  const R = dadosRelatorio(), q = v => `"${String(v ?? "").replace(/"/g, '""')}"`, n = v => Number(v || 0).toFixed(2).replace(".", ",");
  const linhas = [[GRUPOS[R.g][0], ...R.meses.map(fMes), "Total"].map(q).join(";")]
    .concat(R.linhas.map(r => [q(r.k), ...R.meses.map(m => n(r.ms[m])), n(r.t)].join(";")));
  const faturas = [["Competência","Fornecedor","CNPJ","Contrato","Empresa","Centro de custo","Categoria","NF","Parcela","Vencimento","Pago em","Situação","Valor","Valor contrato"].map(q).join(";")]
    .concat(S.fat.filter(f => f.competencia >= R.de + "-01" && f.competencia <= R.ate + "-01").map(f => [fMes(f.competencia), fNome(f.fornecedor_id), fCnpj((forn(f.fornecedor_id) || {}).cnpj), (ctr(f.contrato_id) || {}).objeto, f.empresa, f.centro_custo, f.categoria, f.numero_nf, f.parcela ? f.parcela + "/" + f.parcelas : "", fDia(f.vencimento), fDia(f.pago_em), ST_FAT[f.status][0]].map(q).concat([n(vFat(f)), n(f.valor_previsto)]).join(";")));
  baixar(`custos-ti-${R.de}-a-${R.ate}.csv`, "﻿" + linhas.join("\r\n") + "\r\n\r\n" + faturas.join("\r\n"), "text/csv;charset=utf-8");
}
function baixar(nome, conteudo, tipo) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo })); a.download = nome; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }

// ---------- auditoria ----------
const TAB = { gf_fornecedores:"Fornecedor", gf_avaliacoes:"Avaliação", gf_contratos:"Contrato", gf_alteracoes_valor:"Reajuste/renegociação", gf_faturas:"Fatura", gf_licencas:"Licença",
  gf_servicos:"Serviço", gf_orcamento:"Orçamento", gf_incidentes:"Incidente", gf_anexos:"Documento", gf_membros:"Equipe", gf_config:"Configuração", autenticador:"Autenticador" };
const ACAO = { insert:["Criou","st-ok"], update:["Alterou","st-sol"], delete:["Excluiu","st-bad"], aprovacao:["Aprovou","st-prep"], pagamento:["Pagou","st-ok"], cancelamento:["Cancelou","st-desc"], reset:["Zerou","st-man"] };
async function carregarAuditoria() {
  let q = sb.from("gf_auditoria").select("*").order("id", { ascending: false }).limit(500);
  if (S.f.tab) q = q.eq("tabela", S.f.tab); if (S.f.acao) q = q.eq("acao", S.f.acao);
  const { data, error } = await q; if (error) return erro(error); S.aud = data; if (S.view === "auditoria") render();
}
const ROTULO = r => !r ? "" : r.razao_social || r.objeto || r.produto || r.nome || r.titulo || r.email || r.chave || (r.competencia ? "Competência " + fMes(r.competencia) : "") || "";
function diffHTML(a) {
  if (a.acao === "insert" || a.acao === "delete" || !a.antes || !a.depois) return "";
  const ks = Object.keys(a.depois).filter(k => JSON.stringify(a.depois[k]) !== JSON.stringify(a.antes[k]));
  const v = x => x == null || x === "" ? "vazio" : typeof x === "object" ? JSON.stringify(x) : String(x);
  return `<div class="diff">${ks.map(k => `<b>${esc(k)}</b><span><s>${esc(v(a.antes[k]))}</s> → <ins>${esc(v(a.depois[k]))}</ins></span>`).join("")}</div>`;
}
const audLinha = a => `<li><time>${fDH(a.quando)}</time><div>${pill(ACAO, a.acao)} <b>${esc(TAB[a.tabela] || a.tabela)}</b> ${esc(ROTULO(a.depois || a.antes) || (a.registro_id ? "#" + a.registro_id : a.resumo))}<br><em>${esc(a.quem)}</em>${diffHTML(a)}</div></li>`;
function auditoriaHTML() {
  return head("Auditoria", "Histórico de alterações e aprovações: quem fez, quando e o que mudou (últimos 500 registros).", `<button class="btn" data-act="audRec">${ICON("refresh")}Atualizar</button>`)
  + `<div class="card filters">${sel("tab", Object.entries(TAB), "Tudo")}${sel("acao", Object.entries(ACAO).map(([k, v]) => [k, v[0]]), "Todas as ações")}</div>`
  + (S.aud.length ? `<div class="card panel"><ul class="hist">${S.aud.map(audLinha).join("")}</ul></div>` : vazio("Sem registros", "As alterações aparecem aqui."));
}

// ---------- configurações ----------
function configHTML() {
  if (!pode("admin")) return vazio("Sem acesso", "Somente o administrador.");
  const txt = k => lista(k).join("\n");
  return head("Configurações", "Equipe, listas e parâmetros das automações.", `<button class="btn primary" data-act="membroForm">${ICON("plus")}Adicionar pessoa</button>`)
  + `<div class="card panel"><div class="panelhead"><h2>Equipe com acesso</h2><span class="muted">Só quem está aqui entra no sistema</span></div><div class="tablewrap"><table class="stack"><thead><tr><th>Pessoa</th><th>Papel</th><th>E-mails</th><th>Situação</th><th></th></tr></thead><tbody>
    ${S.membros.map(m => `<tr><td data-l="Pessoa"><b style="color:var(--heading)">${esc(m.nome || m.email)}</b><small>${esc(m.email)}</small></td><td data-l="Papel">${esc(PAPEIS[m.papel])}</td>
      <td data-l="E-mails">${m.recebe_email ? "Recebe alertas" : "Não recebe"}</td><td data-l="Situação">${m.ativo ? `<span class="pill st-ok">Ativo</span>` : `<span class="pill st-desc">Bloqueado</span>`}</td>
      <td class="num"><button class="btn sm" data-act="membroForm" data-email="${esc(m.email)}">${ICON("edit")}Editar</button> <button class="btn sm ghost" data-act="mfaReset" data-email="${esc(m.email)}" title="Para quem trocou ou perdeu o celular">${ICON("shield")}Zerar autenticador</button></td></tr>`).join("")}</tbody></table></div>
    <p class="muted" style="font-size:13.5px;margin:12px 0 0"><b>Gestor de TI</b> cadastra e aprova faturas · <b>Financeiro</b> lança faturas, registra pagamentos e orçamento · <b>Diretoria</b> e <b>Somente leitura</b> consultam e recebem o relatório (diretoria).</p></div>
  <form class="card panel f" id="fCfg"><div class="panelhead"><h2>Listas e parâmetros</h2><button class="btn primary">Salvar</button></div>
    <div class="fgrid c3">
      <label class="fld"><span>Empresas (uma por linha)</span><textarea name="empresas" rows="6">${esc(txt("empresas"))}</textarea></label>
      <label class="fld"><span>Centros de custo</span><textarea name="centros_custo" rows="6">${esc(txt("centros_custo"))}</textarea></label>
      <label class="fld"><span>Categorias</span><textarea name="categorias" rows="6">${esc(txt("categorias"))}</textarea></label>
      <label class="fld"><span>Outros e-mails que recebem o relatório mensal</span><textarea name="emails_relatorio" rows="4">${esc(txt("emails_relatorio"))}</textarea></label>
      <label class="fld"><span>Feriados (AAAA-MM-DD), para o 1º dia útil</span><textarea name="feriados" rows="4">${esc(txt("feriados"))}</textarea></label>
      <div class="f"><label class="fld"><span>Tolerância de aumento sobre o contrato (%)</span><input name="tolerancia_reajuste" inputmode="decimal" value="${esc(S.cfg.tolerancia_reajuste ?? 2)}"><small>Acima disso, a fatura é marcada como divergente.</small></label>
        <label class="fld"><span>Avisar fatura não recebida (dias antes do vencimento)</span><input name="dias_receber_antes" inputmode="numeric" value="${esc(S.cfg.dias_receber_antes ?? 5)}"></label>
        <label class="fld"><span>Endereço do sistema (links nos e-mails)</span><input name="site_url" value="${esc(S.cfg.site_url || "")}"></label></div>
    </div></form>
  <p class="muted" style="font-size:13px">Versão ${VERSAO}</p>`;
}


// ---------- compras (Solicitações de Compra do Financeiro, no mesmo banco) ----------
// A TI pede aqui; a solicitação entra na fila normal do Financeiro no sistema de Compras.
const BUCKET_FC = "compras", MAX_MB_FC = 15;
const ST_COMPRA = { aguardando_aprovacao:["Aguardando aprovação","st-sol"], reprovada:["Reprovada","st-bad"], aprovada:["Aprovada · aguardando compra","st-prep"],
  comprada:["Comprada · aguardando comprovante","st-res"], comprovante_enviado:["Comprovante em conferência","st-man"], finalizada:["Finalizada","st-ok"], cancelada:["Cancelada","st-desc"] };
const ABERTAS_FC = ["aguardando_aprovacao","reprovada","aprovada","comprada","comprovante_enviado"];
const REC = { unica:"Compra única", mensal:"Assinatura mensal", anual:"Assinatura anual" }, POR = { unica:"", mensal:"/mês", anual:"/ano" };
const REC_TXT = { unica:"Pagamento uma vez só.", mensal:"Cobrança todo mês (ex.: software, serviço). Informe nos itens o valor por mês.", anual:"Cobrança uma vez por ano (ex.: licença anual). Informe nos itens o valor por ano." };
const codC = id => "#" + String(id).padStart(4, "0");
const minha = s => S.eu && s.solicitante_email === S.eu.email;
const itensC = s => (s.fc_itens || []).slice().sort((a, b) => a.ordem - b.ordem || a.id - b.id);
const anexosC = (s, t) => (s.fc_anexos || []).filter(a => a.tipo === t).sort((a, b) => a.id - b.id);
const solC = id => S.sols.find(s => s.id === id);
const precisaDeMim = s => minha(s) && (s.status === "reprovada" || s.status === "comprada" || (s.status === "aprovada" && s.quem_compra === "solicitante"));
const listaFc = k => Array.isArray(S.fcCfg[k]) ? S.fcCfg[k] : [];
async function carregarCompras() {
  try {
    const [cfg, sols] = await Promise.all([sb.from("fc_config").select("*"),
      sb.from("fc_solicitacoes").select("*, fc_itens(*), fc_anexos(*)").order("id", { ascending: false }).limit(1000)]);
    if (cfg.error) throw cfg.error; if (sols.error) throw sols.error;
    S.fcCfg = Object.fromEntries(cfg.data.map(r => [r.chave, r.valor]));
    // só as compras da TI e as próprias (quem também é do Financeiro enxergaria a empresa toda)
    S.sols = sols.data.filter(s => s.setor === "TI" || minha(s));
  } catch (e) { console.warn("Compras indisponível:", e); S.sols = []; }
}
function proximoC(s) {
  const d = minha(s);
  switch (s.status) {
    case "aguardando_aprovacao": return "Aguardando o Financeiro aprovar";
    case "reprovada": return d ? "Ajuste e reenvie, ou cancele" : "Aguardando quem pediu ajustar";
    case "aprovada": return s.quem_compra === "solicitante" ? (d ? "Você faz a compra e anexa o comprovante" : "Quem pediu vai comprar") : "Aguardando o Financeiro/Compras comprar";
    case "comprada": return d ? "Quando receber, anexe o comprovante" : "Aguardando o comprovante";
    case "comprovante_enviado": return "O Financeiro está conferindo o comprovante";
    default: return "";
  }
}
function comprasHTML() {
  let l = S.sols.slice();
  if (S.f.cst) l = S.f.cst === "abertas" ? l.filter(s => ABERTAS_FC.includes(s.status)) : S.f.cst === "eu" ? l.filter(precisaDeMim)
    : S.f.cst === "apcomp" ? l.filter(s => ["aprovada","comprada"].includes(s.status)) : l.filter(s => s.status === S.f.cst);
  if (S.q) { const q = norm(S.q); l = l.filter(s => norm([codC(s.id), s.titulo, s.solicitante_nome, s.justificativa, s.nf_numero, ...itensC(s).map(i => i.item + " " + i.fornecedor)].join(" ")).includes(q)); }
  const ab = S.sols.filter(s => ABERTAS_FC.includes(s.status)), eu = S.sols.filter(precisaDeMim);
  const mes = hoje().slice(0, 7), fin = S.sols.filter(s => s.status === "finalizada" && String(s.conferido_em || "").slice(0, 7) === mes);
  const tiles = [["Precisam de você", eu, "eu", true], ["Aguardando aprovação", S.sols.filter(s => s.status === "aguardando_aprovacao"), "aguardando_aprovacao"],
    ["Aprovadas / compradas", S.sols.filter(s => ["aprovada","comprada"].includes(s.status)), "apcomp"], ["Finalizadas no mês", fin, "finalizada"]];
  const valor = s => s.valor_pago ?? s.valor_estimado;
  return head("Compras", "Pedidos de compra da TI. Vão para a fila do Financeiro no sistema de Compras; o andamento aparece aqui.",
    `<button class="btn primary" data-act="compraForm">${ICON("plus")}Nova solicitação</button>`)
  + `<div class="tiles">${tiles.map(([t, a, st, hot]) => `<button class="card tile ${hot && a.length ? "hot" : ""}" data-act="cTile" data-st="${st}"><div class="ti">${esc(t)}</div><div class="big">${a.length}</div><div class="mini">${brl0(soma(a, valor))}</div></button>`).join("")}</div>
  <div class="card filters">${busca("Buscar por número, título, item, fornecedor, NF")}
    ${sel("cst", [["abertas","Em aberto"],["eu","Precisam de você"]].concat(Object.entries(ST_COMPRA).map(([k, v]) => [k, v[0]])), "Todas as situações")}</div>`
  + (l.length ? `<div class="card tablewrap"><table class="stack"><thead><tr><th>Nº</th><th>Solicitação</th><th>Pedida por</th><th>Situação</th><th class="num">Valor</th></tr></thead><tbody>
    ${l.map(s => { const it = itensC(s), nx = proximoC(s), pz = s.necessario_ate && ABERTAS_FC.includes(s.status) ? diasAte(s.necessario_ate) : null; return `<tr class="click" data-act="compra" data-id="${s.id}">
      <td data-l="Nº"><b>${codC(s.id)}</b><small>${fDia(s.criado_em)}</small></td>
      <td data-l="Solicitação"><b style="color:var(--heading)">${esc(s.titulo)}</b>${s.urgente && ABERTAS_FC.includes(s.status) ? ` <span class="chip urg">urgente</span>` : ""}${s.recorrencia && s.recorrencia !== "unica" ? ` <span class="chip">${esc(REC[s.recorrencia])}</span>` : ""}
        <small>${esc(it.slice(0, 3).map(i => `${i.quantidade}× ${i.item}`).join(", "))}${it.length > 3 ? "…" : ""}</small>
        ${nx ? `<small style="color:${precisaDeMim(s) ? "var(--rosa)" : "var(--texto-2)"};font-weight:600">${esc(nx)}${pz != null && pz < 0 ? " · prazo vencido" : ""}</small>` : ""}</td>
      <td data-l="Pedida por">${esc(s.solicitante_nome)}</td>
      <td data-l="Situação">${pill(ST_COMPRA, s.status)}</td>
      <td class="num" data-l="Valor">${valor(s) != null ? brl(valor(s)) + (POR[s.recorrencia || "unica"] || "") : `<span class="muted">sem valor</span>`}<small>${s.valor_pago != null ? "pago" : "estimado"}</small></td></tr>`; }).join("")}</tbody></table></div>`
    : vazio(S.sols.length ? "Nada encontrado" : "Nenhuma compra pedida ainda", S.sols.length ? "Ajuste a busca ou o filtro." : "Use Nova solicitação para pedir uma compra ao Financeiro. Depois da aprovação, alguém compra e você anexa o comprovante."));
}
async function abrirCompra(id) {
  const s = solC(id); if (!s) { toast("Solicitação não encontrada."); return; }
  const it = itensC(s), d = minha(s), orc = anexosC(s, "orcamento"), comp = anexosC(s, "comprovante");
  const arq = a => `<div class="file">${ICON("clip")}<span class="nm"><button data-act="compraArq" data-c="${esc(a.caminho)}">${esc(a.nome)}</button></span><small>${tam(a.tamanho)}${a.recusado ? " · devolvido" : ""}</small></div>`;
  const acoes = [];
  if (d && ["aguardando_aprovacao","reprovada"].includes(s.status)) acoes.push(`<button class="btn ${s.status === "reprovada" ? "primary" : ""}" data-act="compraForm" data-id="${s.id}">${ICON("edit")}${s.status === "reprovada" ? "Ajustar e reenviar" : "Editar"}</button>`);
  if (d && s.quem_compra === "solicitante" && ["aprovada","comprada"].includes(s.status)) acoes.push(`<button class="btn" data-act="compraReg" data-id="${s.id}">${ICON("box")}${s.status === "comprada" ? "Atualizar compra" : "Registrar compra"}</button>`);
  if (d && ["aprovada","comprada"].includes(s.status)) acoes.push(`<button class="btn primary" data-act="compraComp" data-id="${s.id}">${ICON("clip")}${s.devolucoes ? "Anexar novo comprovante" : "Anexar comprovante"}</button>`);
  if (d && ["aguardando_aprovacao","reprovada","aprovada"].includes(s.status)) acoes.push(`<button class="btn ghost" data-act="compraCanc" data-id="${s.id}">${ICON("x")}Cancelar</button>`);
  abrirModal(tituloModal(`${codC(s.id)} · ${s.titulo}`, `<div style="display:flex;gap:8px;flex-wrap:wrap;margin:-4px 0 14px">${pill(ST_COMPRA, s.status)}${s.urgente && ABERTAS_FC.includes(s.status) ? `<span class="chip urg">urgente</span>` : ""}</div>`)
    + (s.status === "reprovada" ? `<div class="badnote" style="margin-bottom:12px"><b>Reprovada pelo Financeiro:</b> ${esc(s.decisao_obs)}</div>` : "")
    + (s.status === "cancelada" ? `<div class="note" style="margin-bottom:12px"><b>Cancelada:</b> ${esc(s.cancelado_motivo)}</div>` : "")
    + (s.devolucao_obs && ["aprovada","comprada"].includes(s.status) ? `<div class="warnnote" style="margin-bottom:12px"><b>Comprovante devolvido pelo Financeiro:</b> ${esc(s.devolucao_obs)}</div>` : "")
    + (proximoC(s) ? `<div class="note" style="margin-bottom:12px"><b>Próximo passo:</b> ${esc(proximoC(s))}</div>` : "")
    + kv([["Pedida por", esc(s.solicitante_nome)], ["Aberta em", fDH(s.criado_em)], ["Necessário até", fDia(s.necessario_ate)], ["Quem compra", s.quem_compra === "solicitante" ? "Quem pediu" : "Financeiro/Compras"],
      ["Tipo", esc(REC[s.recorrencia] || "Compra única")], ["Forma de pagamento", esc(s.forma_pagamento)], ["Empresa", esc(s.empresa)],
      ["Valor estimado", s.valor_estimado != null ? brl(s.valor_estimado) + (POR[s.recorrencia || "unica"] || "") : ""], ["Aprovada em", s.decidido_em && s.status !== "reprovada" ? fDH(s.decidido_em) : ""],
      s.pedido || s.previsao ? ["Pedido / previsão", esc([s.pedido, s.previsao && "chega " + fDia(s.previsao)].filter(Boolean).join(" · "))] : null,
      s.valor_pago != null ? ["Valor pago", `<b>${brl(s.valor_pago)}</b>${s.data_compra ? `<small> em ${fDia(s.data_compra)}</small>` : ""}`] : null, s.nf_numero ? ["Nota fiscal", esc(s.nf_numero)] : null,
      s.conferido_em ? ["Finalizada em", fDH(s.conferido_em)] : null])
    + `<div class="blk"><label>Justificativa</label><p style="margin:0;white-space:pre-wrap">${esc(s.justificativa)}</p></div>
    <div class="blk"><label>Itens</label><div class="tablewrap"><table><thead><tr><th>Item</th><th class="num">Qtd.</th><th class="num">Valor un.</th><th class="num">Total</th><th>Fornecedor</th></tr></thead><tbody>
      ${it.map(i => `<tr><td><b>${esc(i.item)}</b>${i.link ? `<small>${/^https?:\/\//i.test(i.link) ? `<a href="${esc(i.link)}" target="_blank" rel="noopener noreferrer">link</a>` : esc(i.link)}</small>` : ""}</td><td class="num">${i.quantidade}</td><td class="num">${i.valor_unit != null ? brl(i.valor_unit) : "—"}</td><td class="num">${i.valor_unit != null ? brl(i.valor_unit * i.quantidade) : "—"}</td><td>${esc(i.fornecedor)}</td></tr>`).join("")}</tbody></table></div></div>
    ${orc.length ? `<div class="blk"><label>Orçamentos</label><div class="files">${orc.map(arq).join("")}</div></div>` : ""}
    ${comp.length ? `<div class="blk"><label>Comprovantes</label><div class="files">${comp.map(arq).join("")}</div></div>` : ""}
    <div class="blk"><label>Histórico</label><div id="compraHist"><p class="muted">Carregando…</p></div></div>
    <div class="foot"><button class="btn" data-act="fechar">Fechar</button>${acoes.join("")}</div>`, "det");
  MODAL.reabrir = null;
  const { data } = await sb.from("fc_eventos").select("*").eq("solicitacao_id", id).order("id");
  const h = $("compraHist"); if (h) h.innerHTML = data && data.length ? `<ul class="hist">${data.slice().reverse().map(e => `<li><time>${fDH(e.em)}</time><span>${esc(e.texto)} <em>· ${esc(e.por_nome)}</em></span></li>`).join("")}</ul>` : `<p class="muted" style="margin:0">Sem histórico.</p>`;
}
function itemRow(i, k) {
  return `<div class="itrow crow" style="display:grid;grid-template-columns:minmax(0,3fr) 70px minmax(0,1.2fr) minmax(0,1.6fr) auto;gap:8px;align-items:end;margin-bottom:8px">
    <label class="fld"><span>Item <i>*</i></span><input name="i_item" maxlength="200" value="${esc(i.item || "")}" placeholder="Descrição"></label>
    <label class="fld"><span>Qtd.</span><input name="i_qtd" type="number" min="1" max="9999" value="${esc(i.quantidade || 1)}"></label>
    <label class="fld"><span>Valor unit.</span><input name="i_valor" inputmode="decimal" value="${esc(i.valor_unit != null && i.valor_unit !== "" ? numTxt(i.valor_unit) : "")}" placeholder="0,00"></label>
    <label class="fld"><span>Fornecedor</span><input name="i_forn" maxlength="120" value="${esc(i.fornecedor || "")}"></label>
    <button type="button" class="ib" data-act="compraRmItem" title="Remover item" aria-label="Remover item">${ICON("trash")}</button>
    <label class="fld" style="grid-column:1/-1"><span>Link ou observação</span><input name="i_link" maxlength="600" value="${esc([i.link, i.obs].filter(Boolean).join(" · "))}" placeholder="https://… (opcional)"></label></div>`;
}
function lerItensCompra(f) {
  return [...f.querySelectorAll(".itrow")].map(r => { const g = n => r.querySelector(`[name=${n}]`).value.trim(); const v = num(g("i_valor"));
    return { item: g("i_item"), quantidade: parseInt(g("i_qtd")) || 1, valor_unit: v != null && v >= 0 ? String(Math.round(v * 100) / 100) : "", fornecedor: g("i_forn"), link: g("i_link") }; }).filter(i => i.item);
}
function totalCompra(f) {
  const t = lerItensCompra(f).reduce((a, i) => a + (Number(i.valor_unit) || 0) * i.quantidade, 0), rec = (f.querySelector("[name=recorrencia]:checked") || {}).value || "unica";
  $("compraTot").textContent = t ? "Total estimado: " + brl(t) + POR[rec] : "";
}
function compraForm(id) {
  const s = id ? solC(id) : null, d = s || { titulo:"", justificativa:"", necessario_ate:"", forma_pagamento:"", empresa:"", urgente:false, recorrencia:"unica", quem_compra:"financeiro" };
  const it = s ? itensC(s) : [{}], empresas = unicos(listaFc("empresas").concat(lista("empresas")));
  const radio = (n, v, l, on) => `<label class="check"><input type="radio" name="${n}" value="${v}" ${on ? "checked" : ""}> ${esc(l)}</label>`;
  abrirModal(tituloModal(s ? (s.status === "reprovada" ? `Ajustar e reenviar ${codC(s.id)}` : `Editar ${codC(s.id)}`) : "Nova solicitação de compra")
    + (s && s.status === "reprovada" ? `<div class="badnote" style="margin-bottom:12px"><b>Motivo da reprovação:</b> ${esc(s.decisao_obs)}</div>` : "")
    + `<form id="fCompra" data-id="${s ? s.id : ""}"><div class="fgrid">
      ${fld("O que precisa ser comprado <i>*</i>", inp("titulo", d.titulo, 'maxlength="140" required placeholder="Ex.: Notebooks para a equipe de suporte"'), "full")}
      ${fld("Setor", `<input value="TI" disabled>`, "", "Compras pedidas por aqui entram como setor TI.")}
      ${empresas.length ? fld("Empresa", selF("empresa", empresas, d.empresa, "—")) : "<span></span>"}
      ${fld("Necessário até", `<input name="necessario_ate" type="date" min="${hoje()}" value="${esc(d.necessario_ate || "")}">`)}
      ${fld("Forma de pagamento sugerida", selF("forma_pagamento", unicos(listaFc("formas_pagamento").concat(d.forma_pagamento ? [d.forma_pagamento] : [])), d.forma_pagamento, "A definir pelo Financeiro"))}
      <div class="fld full"><span>Quem vai fazer a compra? <i>*</i></span><div style="display:flex;gap:18px;flex-wrap:wrap">${radio("quem_compra", "financeiro", "Financeiro/Compras", d.quem_compra !== "solicitante")}${radio("quem_compra", "solicitante", "Eu mesmo compro", d.quem_compra === "solicitante")}</div>
        <small>Nos dois casos, você anexa o comprovante quando receber. O Financeiro pode mudar isso na aprovação.</small></div>
      <div class="fld full"><span>Tipo de compra <i>*</i></span><div style="display:flex;gap:18px;flex-wrap:wrap">${Object.entries(REC).map(([k, l]) => radio("recorrencia", k, l, (d.recorrencia || "unica") === k)).join("")}</div><small id="recTxt">${REC_TXT[d.recorrencia || "unica"]}</small></div>
      ${fld("Justificativa <i>*</i>", `<textarea name="justificativa" maxlength="2000" required placeholder="Por que a compra é necessária?">${esc(d.justificativa)}</textarea>`, "full")}
      <label class="check full"><input type="checkbox" name="urgente" ${d.urgente ? "checked" : ""}> É urgente</label></div>
      <div class="blk"><label>Itens</label><div id="itens">${it.map((i, k) => itemRow(i, k)).join("")}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><button type="button" class="btn sm" data-act="compraItem">${ICON("plus")}Adicionar item</button><b id="compraTot" style="color:var(--heading)"></b></div></div>
      <div class="blk"><label>Orçamentos (opcional)</label>
        ${s && anexosC(s, "orcamento").length ? `<div class="files" style="margin-bottom:8px">${anexosC(s, "orcamento").map(a => `<div class="file">${ICON("clip")}<span class="nm"><button type="button" data-act="compraArq" data-c="${esc(a.caminho)}">${esc(a.nome)}</button></span><small>${tam(a.tamanho)}</small><button type="button" class="ib" data-act="compraRmArq" data-id="${a.id}" data-sol="${s.id}" aria-label="Remover">${ICON("trash")}</button></div>`).join("")}</div>` : ""}
        <label class="drop">${ICON("upload")} <span id="compraArqsNomes">Clique para anexar orçamentos, prints ou PDFs</span><input type="file" id="compraArqs" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.xml,.doc,.docx,.xls,.xlsx" style="display:none"></label></div>
      <div class="foot"><button type="button" class="btn ghost" data-act="fechar">Voltar</button><button class="btn primary">${ICON("ok")}${s ? (s.status === "reprovada" ? "Reenviar para aprovação" : "Salvar alterações") : "Enviar para o Financeiro"}</button></div></form>`);
  totalCompra($("fCompra"));
}
async function salvarCompra(f) {
  const d = ler(f), itens = lerItensCompra(f);
  if (!itens.length) throw new Error("Inclua ao menos um item.");
  const p = { titulo: d.titulo.trim(), setor: "TI", empresa: d.empresa || "", necessario_ate: d.necessario_ate || "", forma_pagamento: d.forma_pagamento || "", quem_compra: d.quem_compra || "financeiro",
    recorrencia: d.recorrencia || "unica", justificativa: d.justificativa.trim(), urgente: !!d.urgente, itens };
  const idAnt = Number(f.dataset.id) || null;
  const { data: id, error } = await sb.rpc("fc_salvar", { p_id: idAnt, p });
  if (error) throw error;
  const arqs = [...($("compraArqs").files || [])];
  if (arqs.length) { try { await enviarArqCompra(id, "orcamento", arqs); } catch (e) { erro(e); } }
  fecharModal(); await carregarCompras(); if (S.view !== "compras") irPara("compras"); else render();
  toast(idAnt ? "Solicitação atualizada." : `Solicitação ${codC(id)} enviada para o Financeiro.`);
}
async function enviarArqCompra(sid, tipo, files) {
  for (const fl of files) {
    if (fl.size > MAX_MB_FC * 1048576) { toast(`${fl.name} passa de ${MAX_MB_FC} MB e não foi enviado.`); continue; }
    const seguro = fl.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.\-]+/g, "_").slice(-80) || "arquivo";
    const rid = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).slice(0, 13);
    const path = `${sid}/${tipo}/${rid}-${seguro}`;
    const up = await sb.storage.from(BUCKET_FC).upload(path, fl, { contentType: fl.type || "application/octet-stream", upsert: false });
    if (up.error) throw up.error;
    const { error } = await sb.rpc("fc_anexo_registrar", { p_sol: sid, p_tipo: tipo, p_caminho: path, p_nome: fl.name, p_tamanho: fl.size, p_mime: fl.type || "" });
    if (error) { await sb.storage.from(BUCKET_FC).remove([path]); throw error; }
  }
}
function compraRegForm(id) {
  const s = solC(id); if (!s) return;
  abrirModal(tituloModal(`${s.status === "comprada" ? "Atualizar compra" : "Registrar compra"} ${codC(s.id)}`, `<p class="muted" style="margin:-4px 0 14px">${esc(s.titulo)}. Registre quando fizer o pedido; o comprovante você anexa em seguida.</p>`)
    + `<form id="fCompraReg" data-id="${s.id}"><div class="fgrid">${fld("Nº do pedido", inp("pedido", s.pedido, 'maxlength="80"'))}${fld("Previsão de chegada", `<input name="previsao" type="date" value="${esc(s.previsao || "")}">`)}
      ${fld("Observação", inp("obs", "", 'maxlength="300" placeholder="Opcional"'), "full")}</div>
      <div class="foot"><button type="button" class="btn ghost" data-act="compra" data-id="${s.id}">Voltar</button><button class="btn primary">${ICON("ok")}Salvar</button></div></form>`);
}
function compraCompForm(id) {
  const s = solC(id); if (!s) return;
  const comps = anexosC(s, "comprovante").filter(a => !a.recusado);
  abrirModal(tituloModal(`Comprovante de compra ${codC(s.id)}`, `<p class="muted" style="margin:-4px 0 14px">${esc(s.titulo)}${s.valor_estimado != null ? ` · estimado ${brl(s.valor_estimado)}` : ""}</p>`)
    + (s.devolucao_obs ? `<div class="warnnote" style="margin-bottom:12px"><b>O Financeiro devolveu o comprovante anterior:</b> ${esc(s.devolucao_obs)}</div>` : "")
    + `<form id="fCompComp" data-id="${s.id}">
      <label class="drop">${ICON("upload")} Clique para anexar a nota fiscal, cupom ou comprovante (PDF ou foto, até ${MAX_MB_FC} MB)<input type="file" id="compCompArq" data-sol="${s.id}" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.xml" style="display:none"></label>
      ${comps.length ? `<div class="files" style="margin-top:8px">${comps.map(a => `<div class="file">${ICON("clip")}<span class="nm"><button type="button" data-act="compraArq" data-c="${esc(a.caminho)}">${esc(a.nome)}</button></span><small>${tam(a.tamanho)}</small><button type="button" class="ib" data-act="compraRmArq" data-id="${a.id}" data-sol="${s.id}" aria-label="Remover">${ICON("trash")}</button></div>`).join("")}</div>` : `<p class="muted" style="margin:8px 0 0;font-size:13.5px">Nenhum comprovante anexado.</p>`}
      <div class="fgrid" style="margin-top:14px">${fld("Valor pago (R$) <i>*</i>", inp("valor", numTxt(s.valor_pago ?? s.valor_estimado), 'inputmode="decimal" required'))}${fld("Data da compra <i>*</i>", `<input name="data" type="date" max="${hoje()}" required value="${esc(s.data_compra || hoje())}">`)}
        ${fld("Nº da nota fiscal", inp("nf", s.nf_numero, 'maxlength="60"'))}${fld("Observação", inp("obs", "", 'maxlength="500" placeholder="Ex.: pago no cartão corporativo"'))}</div>
      <div class="foot"><button type="button" class="btn ghost" data-act="compra" data-id="${s.id}">Voltar</button><button class="btn primary" ${comps.length ? "" : 'disabled title="Anexe o comprovante primeiro"'}>${ICON("ok")}Enviar para o Financeiro conferir</button></div></form>`);
}
function compraCancForm(id) {
  const s = solC(id); if (!s) return;
  abrirModal(tituloModal(`Cancelar ${codC(s.id)}`, `<p class="muted" style="margin:-4px 0 14px">${esc(s.titulo)}</p>`)
    + `<form id="fCompraCanc" data-id="${s.id}">${fld("Motivo <i>*</i>", `<textarea name="motivo" maxlength="500" required></textarea>`, "full")}
      <div class="foot"><button type="button" class="btn ghost" data-act="compra" data-id="${s.id}">Voltar</button><button class="btn danger">${ICON("x")}Cancelar solicitação</button></div></form>`);
}

// ---------- janelas ----------
const MODAL = { reabrir:null };
function abrirModal(html, cls = "") {
  fecharModal(true);
  const ov = document.createElement("div"); ov.className = "ov"; ov.id = "ov";
  ov.innerHTML = `<div class="modal ${cls}" role="dialog" aria-modal="true"><button class="ib x" data-act="fechar" aria-label="Fechar">${ICON("x")}</button>${html}</div>`;
  ov.addEventListener("mousedown", e => { if (e.target === ov) fecharModal(); });
  document.body.appendChild(ov); document.body.style.overflow = "hidden";
  const p = ov.querySelector("input:not([type=hidden]):not([type=checkbox]),select,textarea"); if (p && !cls.includes("det")) setTimeout(() => p.focus(), 30);
}
function fecharModal(manter) { const o = $("ov"); if (o) o.remove(); document.body.style.overflow = ""; if (!manter) MODAL.reabrir = null; }
const fld = (lbl, input, cls = "", obs = "") => `<label class="fld ${cls}"><span>${lbl}</span>${input}${obs ? `<small>${obs}</small>` : ""}</label>`;
const inp = (n, v, extra = "") => `<input name="${n}" value="${esc(v ?? "")}" ${extra}>`;
const selF = (n, opts, v, vazio_) => `<select name="${n}">${vazio_ != null ? `<option value="">${esc(vazio_)}</option>` : ""}${opts.map(o => { const [k, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(k)}" ${String(v ?? "") === String(k) ? "selected" : ""}>${esc(l)}</option>`; }).join("")}</select>`;
const listaOpc = (k, extra = []) => unicos(lista(k).concat(extra));
const ler = form => Object.fromEntries(new FormData(form).entries());
const kv = pares => `<div class="kv">${pares.filter(p => p).map(([l, v]) => `<div><label>${esc(l)}</label><p>${v || `<span class="muted">—</span>`}</p></div>`).join("")}</div>`;
const tituloModal = (t, extra = "") => `<h2>${esc(t)}</h2>${extra}`;

// documentos e histórico de um registro
async function blocoDocs(ent, id, tipos) {
  const box = $("docs"); if (!box) return;
  const { data, error } = await sb.from("gf_anexos").select("*").eq("entidade", ent).eq("entidade_id", id).order("id");
  if (error) { box.innerHTML = `<p class="muted">Não foi possível carregar os documentos.</p>`; return; }
  box.innerHTML = `<div class="files">${data.map(a => `<div class="file">${ICON("clip")}<span class="nm"><button data-act="docVer" data-c="${esc(a.caminho)}">${esc(a.nome)}</button></span><small>${esc(TIPOS_DOC[a.tipo] || a.tipo)} · ${tam(a.tamanho)} · ${fDia(a.enviado_em)}</small>${pode("fatura") && a.enviado_por === S.eu.email ? `<button class="ib" data-act="docDel" data-id="${a.id}" data-c="${esc(a.caminho)}" aria-label="Remover">${ICON("trash")}</button>` : ""}</div>`).join("") || `<p class="muted" style="margin:0">Nenhum documento.</p>`}</div>
    ${pode("fatura") ? `<div style="display:flex;gap:10px;align-items:center;margin-top:10px;flex-wrap:wrap"><select id="docTipo" aria-label="Tipo do documento" style="border:1px solid var(--border);border-radius:9px;padding:9px 10px">${tipos.map(t => `<option value="${t}">${TIPOS_DOC[t]}</option>`).join("")}</select>
      <label class="drop" style="flex:1" data-ent="${ent}" data-id="${id}">${ICON("upload")} Clique ou arraste arquivos (PDF, imagem, até ${MAX_MB} MB)<input type="file" multiple data-up="1"></label></div>` : ""}`;
}
async function enviarDocs(ent, id, files) {
  const tipo = ($("docTipo") || {}).value || "outro";
  for (const f of files) {
    if (f.size > MAX_MB * 1048576) { toast(`${f.name}: maior que ${MAX_MB} MB`); continue; }
    const nome = f.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.\-]+/g, "_").slice(-80);
    const caminho = `${ent}/${id}/${Date.now()}-${nome}`;
    const up = await sb.storage.from(BUCKET).upload(caminho, f, { contentType: f.type || "application/octet-stream" });
    if (up.error) { erro(up.error); continue; }
    const { error } = await sb.from("gf_anexos").insert({ entidade: ent, entidade_id: id, tipo, nome: f.name.slice(0, 200), caminho, tamanho: f.size, mime: f.type || "", enviado_por: S.eu.email });
    if (error) { await sb.storage.from(BUCKET).remove([caminho]); erro(error); }
  }
  toast("Documentos enviados."); blocoDocs(ent, id, [...($("docTipo") || { options: [] }).options].map(o => o.value));
}
async function blocoHist(tab, id) {
  const box = $("hist"); if (!box) return;
  const { data } = await sb.from("gf_auditoria").select("*").eq("tabela", tab).eq("registro_id", id).order("id", { ascending: false }).limit(40);
  box.innerHTML = data && data.length ? `<ul class="hist">${data.map(audLinha).join("")}</ul>` : `<p class="muted">Sem registros.</p>`;
}
const blocosFim = `<div class="blk"><label>Documentos</label><div id="docs"><p class="muted">Carregando…</p></div></div><div class="blk"><label>Histórico</label><div id="hist"><p class="muted">Carregando…</p></div></div>`;

// ---------- fornecedor ----------
function abrirFornecedor(id) {
  const f = forn(id); if (!f) return; MODAL.reabrir = () => abrirFornecedor(id);
  const cts = S.ctr.filter(c => c.fornecedor_id === id), fats = S.fat.filter(x => x.fornecedor_id === id).sort((a, b) => b.competencia.localeCompare(a.competencia)).slice(0, 12);
  const avs = S.ava.filter(a => a.fornecedor_id === id).sort((a, b) => b.data.localeCompare(a.data)), incs = S.inc.filter(i => i.fornecedor_id === id);
  const media = k => avs.length ? soma(avs, a => a[k]) / avs.length : null;
  abrirModal(tituloModal(f.nome_fantasia || f.razao_social, `<div style="margin:-6px 0 14px;display:flex;gap:6px;flex-wrap:wrap">${f.critico ? `<span class="chip urg">fornecedor crítico</span>` : ""}${f.ativo ? "" : `<span class="pill st-desc">inativo</span>`}${f.categoria ? `<span class="chip">${esc(f.categoria)}</span>` : ""}</div>`)
  + kv([["Razão social", esc(f.razao_social)], ["CNPJ", esc(fCnpj(f.cnpj))], ["Responsável interno", esc(f.responsavel_interno)], ["Site", /^https?:\/\//.test(f.site) ? `<a href="${esc(f.site)}" target="_blank" rel="noopener">${esc(f.site)}</a>` : esc(f.site)],
    ["Custo 12 meses", brl(soma(S.fat.filter(x => x.fornecedor_id === id && x.competencia >= addMes(mesAtual(), -11) && x.competencia <= mesAtual()), vFat))], ["Contratos ativos", String(cts.filter(ativo).length)]])
  + (f.observacoes ? `<p class="txt note">${esc(f.observacoes)}</p>` : "")
  + `<div class="blk"><label>Contatos</label>${f.contatos.length ? `<div class="tablewrap"><table><tbody>${f.contatos.map(c => `<tr><td><b style="color:var(--heading)">${esc(c.nome)}</b><small>${esc(c.cargo || "")}</small></td><td>${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ""}</td><td>${esc(c.telefone || "")}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">Nenhum contato.</p>`}</div>
  <div class="blk"><label>Avaliação</label>${avs.length ? `<div class="kv" style="grid-template-columns:repeat(4,minmax(0,1fr))">${[["Qualidade","qualidade"],["Prazo","prazo"],["Suporte","suporte"],["Custo","custo"]].map(([l, k]) => `<div><label>${l}</label><p>${estrelas(media(k))}</p></div>`).join("")}</div>
    <ul class="hist">${avs.slice(0, 5).map(a => `<li><time>${fDia(a.data)}</time><div>${estrelas((a.qualidade + a.prazo + a.suporte + a.custo) / 4)} ${esc(a.comentario)}<br><em>${esc(a.autor)}</em></div></li>`).join("")}</ul>` : `<p class="muted">Ainda não avaliado.</p>`}
    ${pode("cadastro") ? `<form id="fAva" class="fgrid c3" style="margin-top:10px;grid-template-columns:repeat(4,minmax(0,1fr)) " data-id="${id}">${["qualidade","prazo","suporte","custo"].map(k => fld(k[0].toUpperCase() + k.slice(1), selF(k, [5,4,3,2,1].map(n => [n, "★".repeat(n)]), 4))).join("")}
      ${fld("Comentário", inp("comentario", ""), "full")}<div class="full"><button class="btn sm">Registrar avaliação</button></div></form>` : ""}</div>
  <div class="blk"><label>Contratos</label>${cts.length ? `<div class="files">${cts.map(c => `<div class="file">${ICON("sign")}<span class="nm"><button data-act="contrato" data-id="${c.id}">${esc(c.objeto)}</button></span><small>${brl(c.valor)} ${esc(PER[c.periodicidade][0].toLowerCase())} · até ${c.fim ? fDia(c.fim) : "indeterminado"}</small>${pill(ST_CTR, c.status)}</div>`).join("")}</div>` : `<p class="muted">Nenhum contrato.</p>`}</div>
  <div class="blk"><label>Últimas faturas</label>${fats.length ? `<div class="files">${fats.map(x => `<div class="file">${ICON("receipt")}<span class="nm"><button data-act="fatura" data-id="${x.id}">${fMes(x.competencia)} · ${brl(vFat(x))}</button></span><small>vence ${fDia(x.vencimento)}</small>${pill(ST_FAT, x.status)}</div>`).join("")}</div>` : `<p class="muted">Nenhuma fatura.</p>`}</div>
  <div class="blk"><label>Incidentes</label>${incs.length ? `<div class="files">${incs.slice(0, 8).map(i => `<div class="file">${ICON("alert")}<span class="nm"><button data-act="incForm" data-id="${i.id}">${esc(i.titulo)}</button></span><small>${fDia(i.inicio)} · ${durTxt(i)}</small>${pill(CRIT, i.severidade)}</div>`).join("")}</div>` : `<p class="muted">Nenhum incidente.</p>`}</div>`
  + blocosFim
  + `<div class="foot">${pode("admin") ? `<button class="btn ghost sp" data-act="excluir" data-t="gf_fornecedores" data-id="${id}">${ICON("trash")}Excluir</button>` : ""}${pode("cadastro") ? `<button class="btn" data-act="ctrForm" data-forn="${id}">${ICON("plus")}Contrato</button><button class="btn primary" data-act="fornForm" data-id="${id}">${ICON("edit")}Editar</button>` : ""}</div>`, "det");
  blocoDocs("fornecedor", id, ["contrato","outro"]); blocoHist("gf_fornecedores", id);
}
const contatoRow = (c = {}) => `<div class="crow">${fld("Nome", `<input data-c="nome" value="${esc(c.nome || "")}">`)}${fld("Cargo", `<input data-c="cargo" value="${esc(c.cargo || "")}">`)}${fld("E-mail", `<input data-c="email" type="email" value="${esc(c.email || "")}">`)}${fld("Telefone", `<input data-c="telefone" value="${esc(c.telefone || "")}">`)}<button type="button" class="ib" data-act="rmRow" aria-label="Remover contato">${ICON("trash")}</button></div>`;
function fornForm(id) {
  const f = id ? forn(id) : { razao_social:"", nome_fantasia:"", cnpj:"", categoria:"", site:"", responsavel_interno:"", contatos:[], critico:false, ativo:true, observacoes:"" };
  abrirModal(tituloModal(id ? "Editar fornecedor" : "Novo fornecedor") + `<form id="fForn" class="f" data-id="${id || ""}"><div class="fgrid">
    ${fld("Razão social <i>*</i>", inp("razao_social", f.razao_social, "required"))}${fld("Nome fantasia", inp("nome_fantasia", f.nome_fantasia))}
    ${fld("CNPJ", inp("cnpj", fCnpj(f.cnpj), 'inputmode="numeric" placeholder="00.000.000/0000-00"'))}${fld("Categoria", `<input name="categoria" list="dlCat" value="${esc(f.categoria)}"><datalist id="dlCat">${listaOpc("categorias").map(c => `<option value="${esc(c)}">`).join("")}</datalist>`)}
    ${fld("Responsável interno", inp("responsavel_interno", f.responsavel_interno))}${fld("Site / portal do cliente", inp("site", f.site, 'placeholder="https://"'))}
    <label class="check"><input type="checkbox" name="critico" ${f.critico ? "checked" : ""}> Fornecedor crítico (operação depende dele)</label><label class="check"><input type="checkbox" name="ativo" ${f.ativo ? "checked" : ""}> Ativo</label>
    ${fld("Observações", `<textarea name="observacoes">${esc(f.observacoes)}</textarea>`, "full")}</div>
    <div><div class="panelhead" style="margin:0 0 8px"><b style="color:var(--heading)">Contatos</b><button type="button" class="btn sm" data-act="addContato">${ICON("plus")}Contato</button></div><div class="rows" id="contatos">${(f.contatos.length ? f.contatos : [{}]).map(contatoRow).join("")}</div></div>
    <div class="foot"><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
}
async function salvarForn(form) {
  const d = ler(form), id = Number(form.dataset.id) || null, cnpj = (d.cnpj || "").replace(/\D/g, "");
  if (cnpj && !cnpjValido(cnpj)) return toast("CNPJ inválido. Confira os números.");
  const contatos = [...form.querySelectorAll(".crow")].map(r => Object.fromEntries([...r.querySelectorAll("[data-c]")].map(i => [i.dataset.c, i.value.trim()]))).filter(c => c.nome || c.email || c.telefone);
  const row = { razao_social: d.razao_social.trim(), nome_fantasia: d.nome_fantasia.trim(), cnpj, categoria: d.categoria.trim(), site: d.site.trim(), responsavel_interno: d.responsavel_interno.trim(),
    critico: !!d.critico, ativo: !!d.ativo, observacoes: d.observacoes.trim(), contatos };
  if (!row.razao_social) return toast("Informe a razão social.");
  const r = await salvar("gf_fornecedores", row, id); toast("Fornecedor salvo."); await carregar(); render(); abrirFornecedor(r.id);
}

// ---------- contrato ----------
function abrirContrato(id) {
  const c = ctr(id); if (!c) return; MODAL.reabrir = () => abrirContrato(id);
  const alts = S.alt.filter(a => a.contrato_id === id).sort((a, b) => b.data.localeCompare(a.data)), fats = S.fat.filter(f => f.contrato_id === id).sort((a, b) => b.competencia.localeCompare(a.competencia));
  const lics = S.lic.filter(l => l.contrato_id === id), srvs = S.srv.filter(s => s.contrato_id === id);
  const limite = c.fim && c.aviso_previo_dias ? addDias(c.fim, -c.aviso_previo_dias) : null;
  const TIPO_ALT = { reajuste:"Reajuste", renegociacao:"Renegociação", aditivo:"Aditivo" };
  abrirModal(tituloModal(c.objeto, `<div style="margin:-6px 0 14px;display:flex;gap:6px;flex-wrap:wrap">${pill(ST_CTR, c.status)} ${avisosCtr(c)}</div>`)
  + kv([["Fornecedor", `<button class="linkbtn" data-act="fornecedor" data-id="${c.fornecedor_id}">${esc(fNome(c.fornecedor_id))}</button>`], ["Número", esc(c.numero)], ["Categoria", esc(c.categoria)],
    ["Valor", `${brl(c.valor)} <small class="muted">${esc(PER[c.periodicidade][0].toLowerCase())}</small>`], ["Custo mensal equivalente", brl(mensalCtr(c))], ["Vencimento das faturas", "dia " + c.dia_vencimento],
    ["Vigência", `${fDia(c.inicio)} a ${c.fim ? fDia(c.fim) : "indeterminado"}`], ["Renovação", c.renovacao_automatica ? "Automática" : "Manual"], ["Prazo para cancelar", limite ? `${fDia(limite)} <small class="muted">(${c.aviso_previo_dias} dias de aviso)</small>` : (c.aviso_previo_dias ? c.aviso_previo_dias + " dias de aviso" : "")],
    ["Reajuste", esc(c.indice_reajuste + (c.mes_reajuste ? " em " + MESES[c.mes_reajuste - 1] : ""))], ["Empresa / centro de custo", esc([c.empresa, c.centro_custo].filter(Boolean).join(" · "))], ["Gestor do contrato", esc(c.gestor_email)]])
  + (c.sla ? `<div class="blk"><label>SLA</label><p class="txt note">${esc(c.sla)}</p></div>` : "") + (c.observacoes ? `<div class="blk"><label>Observações</label><p class="txt">${esc(c.observacoes)}</p></div>` : "")
  + `<div class="blk"><label>Reajustes, renegociações e aditivos</label>${alts.length ? `<div class="tablewrap"><table><thead><tr><th>Data</th><th>Tipo</th><th class="num">De</th><th class="num">Para</th><th class="num">Variação</th></tr></thead><tbody>${alts.map(a => { const v = a.valor_anterior ? 100 * (a.valor_novo / a.valor_anterior - 1) : null; return `<tr><td>${fDia(a.data)}</td><td>${esc(TIPO_ALT[a.tipo])}${a.indice ? ` <small>${esc(a.indice)}</small>` : ""}${a.observacoes ? `<small>${esc(a.observacoes)}</small>` : ""}</td><td class="num">${brl(a.valor_anterior)}</td><td class="num">${brl(a.valor_novo)}</td><td class="num" style="color:${v < 0 ? "var(--ok-fg)" : "var(--danger)"}">${pct(v)}</td></tr>`; }).join("")}</tbody></table></div>` : `<p class="muted">Nenhuma alteração de valor.</p>`}
    ${pode("cadastro") ? `<form id="fAlt" class="fgrid c3" data-id="${id}" style="margin-top:10px">${fld("Tipo", selF("tipo", Object.entries(TIPO_ALT), "reajuste"))}${fld("Data", inp("data", hoje(), 'type="date"'))}${fld("Novo valor (R$)", inp("valor_novo", "", 'inputmode="decimal" required placeholder="' + numTxt(c.valor) + '"'))}${fld("Índice / percentual", inp("indice", c.indice_reajuste !== "Sem reajuste" ? c.indice_reajuste : ""))}${fld("Observação", inp("observacoes", ""), "", "")}<div style="align-self:end"><button class="btn sm">Registrar</button></div></form><small class="muted">O valor do contrato e das faturas previstas é atualizado. Renegociação com redução entra no indicador de economia.</small>` : ""}</div>
  <div class="blk"><label>Faturas</label>${fats.length ? `<div class="files">${fats.slice(0, 12).map(x => `<div class="file">${ICON("receipt")}<span class="nm"><button data-act="fatura" data-id="${x.id}">${fMes(x.competencia)} · ${brl(vFat(x))}</button></span><small>vence ${fDia(x.vencimento)}${x.divergencia ? " · acima do contratado" : ""}</small>${pill(ST_FAT, x.status)}</div>`).join("")}</div>` : `<p class="muted">Nenhuma fatura.</p>`}</div>
  ${lics.length || srvs.length ? `<div class="blk"><label>Licenças e serviços do contrato</label><div class="files">${lics.map(l => `<div class="file">${ICON("key")}<span class="nm"><button data-act="licForm" data-id="${l.id}">${esc(l.produto)}</button></span><small>${l.utilizadas}/${l.contratadas} em uso</small></div>`).join("")}${srvs.map(s => `<div class="file">${ICON("server")}<span class="nm"><button data-act="srvForm" data-id="${s.id}">${esc(s.nome)}</button></span>${pill(CRIT, s.criticidade)}</div>`).join("")}</div></div>` : ""}`
  + blocosFim
  + `<div class="foot">${pode("admin") ? `<button class="btn ghost sp" data-act="excluir" data-t="gf_contratos" data-id="${id}">${ICON("trash")}Excluir</button>` : ""}${pode("fatura") ? `<button class="btn" data-act="fatForm" data-ctr="${id}">${ICON("plus")}Lançar fatura</button>` : ""}${pode("cadastro") ? `<button class="btn primary" data-act="ctrForm" data-id="${id}">${ICON("edit")}Editar</button>` : ""}</div>`, "det");
  blocoDocs("contrato", id, ["contrato","aditivo","outro"]); blocoHist("gf_contratos", id);
}
function ctrForm(id, fornId) {
  const c = id ? ctr(id) : { fornecedor_id: fornId || "", numero:"", objeto:"", categoria:"", empresa:"", centro_custo:"", valor:"", periodicidade:"mensal", dia_vencimento:10, inicio:hoje(), fim:"", renovacao_automatica:false, aviso_previo_dias:30, indice_reajuste:"IPCA", mes_reajuste:"", sla:"", gestor_email:S.eu.email, status:"vigente", observacoes:"" };
  abrirModal(tituloModal(id ? "Editar contrato" : "Novo contrato") + `<form id="fCtr" class="f" data-id="${id || ""}"><div class="fgrid c3">
    ${fld("Fornecedor <i>*</i>", selF("fornecedor_id", opcoesForn(), c.fornecedor_id, "Selecione"))}${fld("Objeto <i>*</i>", inp("objeto", c.objeto, 'required placeholder="Ex.: Microsoft 365 E3, link dedicado 500 Mb"'), "", "")}${fld("Número do contrato", inp("numero", c.numero))}
    ${fld("Categoria", selF("categoria", listaOpc("categorias", [c.categoria]), c.categoria, "—"))}${fld("Empresa", selF("empresa", listaOpc("empresas", [c.empresa]), c.empresa, "—"))}${fld("Centro de custo", selF("centro_custo", listaOpc("centros_custo", [c.centro_custo]), c.centro_custo, "—"))}
    ${fld("Valor de cada cobrança (R$) <i>*</i>", inp("valor", numTxt(c.valor), 'inputmode="decimal" required'))}${fld("Periodicidade", selF("periodicidade", Object.entries(PER).map(([k, v]) => [k, v[0]]), c.periodicidade))}${fld("Dia do vencimento", inp("dia_vencimento", c.dia_vencimento, 'type="number" min="1" max="31"'))}
    ${fld("Início <i>*</i>", inp("inicio", c.inicio, 'type="date" required'))}${fld("Fim", inp("fim", c.fim || "", 'type="date"'), "", "Vazio = prazo indeterminado")}${fld("Aviso prévio para cancelar (dias)", inp("aviso_previo_dias", c.aviso_previo_dias, 'type="number" min="0"'))}
    ${fld("Índice de reajuste", selF("indice_reajuste", ["IPCA","IGP-M","INPC","Fixo","Sem reajuste"], c.indice_reajuste))}${fld("Mês do reajuste", selF("mes_reajuste", MESES.map((m, i) => [i + 1, m]), c.mes_reajuste, "—"))}${fld("Situação", selF("status", Object.entries(ST_CTR).map(([k, v]) => [k, v[0]]), c.status))}
    ${fld("Gestor do contrato (e-mail)", inp("gestor_email", c.gestor_email, 'type="email"'), "", "Recebe os alertas deste contrato")}<label class="check" style="align-self:end"><input type="checkbox" name="renovacao_automatica" ${c.renovacao_automatica ? "checked" : ""}> Renovação automática</label><span></span>
    ${fld("SLA (prazos de atendimento, disponibilidade, multas)", `<textarea name="sla">${esc(c.sla)}</textarea>`, "full")}${fld("Observações", `<textarea name="observacoes">${esc(c.observacoes)}</textarea>`, "full")}</div>
    <div class="foot"><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
}
async function salvarCtr(form) {
  const d = ler(form), id = Number(form.dataset.id) || null;
  const row = { fornecedor_id: Number(d.fornecedor_id) || null, objeto: d.objeto.trim(), numero: d.numero.trim(), categoria: d.categoria, empresa: d.empresa, centro_custo: d.centro_custo,
    valor: num(d.valor), periodicidade: d.periodicidade, dia_vencimento: Number(d.dia_vencimento) || 10, inicio: d.inicio, fim: d.fim || null, aviso_previo_dias: Number(d.aviso_previo_dias) || 0,
    indice_reajuste: d.indice_reajuste, mes_reajuste: Number(d.mes_reajuste) || null, status: d.status, gestor_email: d.gestor_email.trim().toLowerCase(), renovacao_automatica: !!d.renovacao_automatica,
    sla: d.sla.trim(), observacoes: d.observacoes.trim() };
  if (!row.fornecedor_id || !row.objeto || row.valor == null || !row.inicio) return toast("Preencha fornecedor, objeto, valor e início.");
  if (row.fim && row.fim < row.inicio) return toast("O fim não pode ser antes do início.");
  if (id && ctr(id).valor != row.valor && !confirm("Mudou o valor. Para guardar o histórico (reajuste ou renegociação), use “Registrar” na tela do contrato. Salvar assim mesmo?")) return;
  const r = await salvar("gf_contratos", row, id);
  if (!id) await sb.rpc("gf_gerar_previsoes");
  toast("Contrato salvo."); await carregar(); render(); abrirContrato(r.id);
}

// ---------- fatura ----------
function abrirFatura(id) {
  const f = S.fat.find(x => x.id === id); if (!f) return; MODAL.reabrir = () => abrirFatura(id);
  const c = ctr(f.contrato_id);
  abrirModal(tituloModal(`${fNome(f.fornecedor_id)} · ${fMesLongo(f.competencia)}`, `<div style="margin:-6px 0 14px;display:flex;gap:6px;flex-wrap:wrap">${pill(ST_FAT, f.status)}${f.duplicada_de ? `<span class="chip urg">possível duplicada de #${f.duplicada_de}</span>` : ""}</div>`)
  + (f.divergencia ? `<div class="badnote" style="margin-bottom:12px"><b>Valor acima do contratado.</b> ${esc(f.divergencia)}</div>` : "")
  + (f.duplicada_de ? `<div class="badnote" style="margin-bottom:12px">Esta fatura repete a NF ou o valor da <button class="linkbtn" data-act="fatura" data-id="${f.duplicada_de}">fatura #${f.duplicada_de}</button>. Confira antes de aprovar; se for repetida, cancele.</div>` : "")
  + kv([["Valor cobrado", f.valor != null ? `<b>${brl(f.valor)}</b>` : `<span class="muted">não recebida</span>`], ["Valor pelo contrato", brl(f.valor_previsto)], ["Competência", fMesLongo(f.competencia)],
    ["Vencimento", fDia(f.vencimento)], ["Nota fiscal", esc(f.numero_nf)], ["Emissão", fDia(f.emissao)],
    ["Contrato", c ? `<button class="linkbtn" data-act="contrato" data-id="${c.id}">${esc(c.objeto)}</button>` : "Sem contrato"], ["Empresa / centro de custo", esc([f.empresa, f.centro_custo].filter(Boolean).join(" · "))], ["Categoria", esc(f.categoria)],
    ["Aprovada por", f.aprovado_por ? `${esc(f.aprovado_por)}<br><small class="muted">${fDH(f.aprovado_em)}</small>` : ""], ["Pago em", fDia(f.pago_em) + (f.pago_em && f.pago_em > f.vencimento ? ` <span class="chip urg">com atraso</span>` : "")], ["Nº interno", "#" + f.id + (f.parcela ? ` · parcela <b>${f.parcela} de ${f.parcelas}</b>` : "")]])
  + (f.grupo_parcelas ? (() => { const ps = S.fat.filter(x => x.grupo_parcelas === f.grupo_parcelas).sort((a, b) => a.parcela - b.parcela);
      return `<div class="blk"><label>Parcelas desta compra · total ${brl(soma(ps.filter(x => x.status !== "cancelada"), x => x.valor))}</label><div class="files">${ps.map(x => `<div class="file" ${x.id === f.id ? 'style="border-color:var(--accent-2)"' : ""}>${ICON("receipt")}<span class="nm"><button data-act="fatura" data-id="${x.id}">Parcela ${x.parcela}/${x.parcelas} · ${brl(x.valor)}</button></span><small>vence ${fDia(x.vencimento)}</small>${pill(ST_FAT, x.status)}</div>`).join("")}</div></div>`; })() : "")
  + (f.linha_digitavel ? `<div class="blk"><label>Linha digitável do boleto</label><div class="secret">${esc(f.linha_digitavel)}</div><button class="btn sm" style="margin-top:6px" data-act="copiar" data-v="${esc(f.linha_digitavel)}">Copiar</button></div>` : "")
  + (f.observacoes ? `<div class="blk"><label>Observações</label><p class="txt">${esc(f.observacoes)}</p></div>` : "")
  + blocosFim
  + `<div class="foot">${pode("admin") ? `<button class="btn ghost sp" data-act="excluir" data-t="gf_faturas" data-id="${id}">${ICON("trash")}Excluir</button>` : ""}
     ${["prevista","recebida","aprovada"].includes(f.status) && pode("fatura") ? `<button class="btn ghost" data-act="fatCancelar" data-id="${id}">Cancelar fatura</button>` : ""}
     ${f.status === "aprovada" && pode("aprovar") ? `<button class="btn" data-act="fatStatus" data-id="${id}" data-st="recebida">Desfazer aprovação</button>` : ""}
     ${f.status !== "paga" && f.status !== "cancelada" && pode("fatura") ? `<button class="btn" data-act="fatForm" data-id="${id}" ${f.status === "prevista" ? 'data-lancar="1"' : ""}>${ICON("edit")}${f.status === "prevista" ? "Lançar" : "Editar"}</button>` : ""}
     ${acaoFatura(f).replace("btn sm", "btn")}</div>`, "det");
  blocoDocs("fatura", id, ["boleto","nota_fiscal","comprovante","outro"]); blocoHist("gf_faturas", id);
}
function fatForm(id, opts = {}) {
  const f = id ? S.fat.find(x => x.id === id) : null, c0 = opts.ctr ? ctr(opts.ctr) : null;
  const d = f || { fornecedor_id: c0 ? c0.fornecedor_id : "", contrato_id: c0 ? c0.id : "", competencia: mesAtual(), numero_nf:"", valor:"", emissao:"", vencimento:"", linha_digitavel:"", empresa: c0 ? c0.empresa : "", centro_custo: c0 ? c0.centro_custo : "", categoria: c0 ? c0.categoria : "", observacoes:"", valor_previsto: c0 ? c0.valor : null };
  const ctrs = S.ctr.filter(c => !d.fornecedor_id || c.fornecedor_id === Number(d.fornecedor_id));
  abrirModal(tituloModal(opts.lancar ? "Lançar fatura recebida" : id ? "Editar fatura" : "Lançar fatura") + `<form id="fFat" class="f" data-id="${id || ""}" data-lancar="${opts.lancar ? 1 : ""}">
    ${d.valor_previsto != null ? `<div class="note">Valor pelo contrato: <b>${brl(d.valor_previsto)}</b>. Se a cobrança vier acima da tolerância (${esc(S.cfg.tolerancia_reajuste ?? 2)}%), a fatura é marcada como divergente.</div>` : ""}
    <div class="fgrid c3">
    ${fld("Fornecedor <i>*</i>", selF("fornecedor_id", opcoesForn(), d.fornecedor_id, "Selecione"))}${fld("Contrato", selF("contrato_id", ctrs.map(c => [c.id, c.objeto + (ativo(c) ? "" : " (encerrado)")]), d.contrato_id, "Sem contrato"))}${fld("Competência <i>*</i>", inp("competencia", d.competencia.slice(0, 7), 'type="month" required'))}
    ${fld("Número da NF", inp("numero_nf", d.numero_nf))}${fld("Valor cobrado (R$) <i>*</i>", inp("valor", numTxt(d.valor ?? d.valor_previsto), 'inputmode="decimal" required'))}${fld("Vencimento <i>*</i>", inp("vencimento", d.vencimento, 'type="date" required'))}
    ${fld("Emissão", inp("emissao", d.emissao || "", 'type="date"'))}${fld("Empresa", selF("empresa", listaOpc("empresas", [d.empresa]), d.empresa, "—"))}${fld("Centro de custo", selF("centro_custo", listaOpc("centros_custo", [d.centro_custo]), d.centro_custo, "—"))}
    ${fld("Categoria", selF("categoria", listaOpc("categorias", [d.categoria]), d.categoria, "—"))}${fld("Linha digitável do boleto", inp("linha_digitavel", d.linha_digitavel), "", "")}<span></span>
    ${fld("Observações", `<textarea name="observacoes">${esc(d.observacoes)}</textarea>`, "full")}</div>
    ${!id && !opts.lancar ? `<div class="note" style="display:flex;flex-direction:column;gap:12px">
      <label class="check"><input type="checkbox" name="parcelado"> Compra parcelada (um boleto para cada parcela)</label>
      <div id="parcBox" hidden>
        <div class="fgrid c3">${fld("Número de parcelas", inp("nparc", 3, 'type="number" min="2" max="120"'))}
          ${fld("O valor informado acima é", selF("modoValor", [["total","O total da compra (divide entre as parcelas)"],["parcela","O valor de cada parcela"]], "total"))}
          <div class="fld"><span>Total da compra</span><b id="parcTot" style="padding:10px 0;color:var(--heading)">—</b></div></div>
        <p class="muted" style="margin:6px 0 8px;font-size:13.5px">Competência e vencimento acima são os da <b>1ª parcela</b>; as próximas seguem mês a mês. Ajuste abaixo o que for diferente.</p>
        <div class="tablewrap"><table><thead><tr><th>Parcela</th><th>Competência</th><th>Vencimento</th><th class="num">Valor (R$)</th></tr></thead><tbody id="parcTab"></tbody></table></div>
      </div></div>` : ""}
    <p class="muted" style="margin:0;font-size:13.5px">Boleto e nota fiscal: anexe na tela da fatura (de cada parcela), depois de salvar.</p>
    <div class="foot"><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
}
// compra parcelada: monta as parcelas a partir do valor, da 1ª competência e do 1º vencimento
const somaMesData = (d, n) => { const [y, m, dd] = d.split("-").map(Number); const ult = new Date(y, m - 1 + n + 1, 0).getDate(); const x = new Date(y, m - 1 + n, Math.min(dd, ult)); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
function montarParcelas(form) {
  const box = $("parcBox"); if (!box) return;
  box.hidden = !form.parcelado.checked; if (box.hidden) return;
  const n = Math.min(120, Math.max(2, Number(form.nparc.value) || 2)), v = num(form.valor.value) || 0;
  const total = form.modoValor.value === "total" ? v : v * n;
  const cent = Math.round(total * 100), base = Math.floor(cent / n);
  const comp = form.competencia.value || mesAtual().slice(0, 7), venc = form.vencimento.value;
  $("parcTot").textContent = brl(total);
  $("parcTab").innerHTML = Array.from({ length: n }, (_, i) => `<tr><td><b>${i + 1}/${n}</b></td>
    <td><input type="month" data-p="comp" value="${addMes(comp + "-01", i).slice(0, 7)}" style="border:1px solid var(--border);border-radius:7px;padding:6px 8px"></td>
    <td><input type="date" data-p="venc" value="${venc ? somaMesData(venc, i) : ""}" style="border:1px solid var(--border);border-radius:7px;padding:6px 8px"></td>
    <td class="num"><input data-p="valor" inputmode="decimal" value="${numTxt((i === n - 1 ? cent - base * (n - 1) : base) / 100)}" style="border:1px solid var(--border);border-radius:7px;padding:6px 8px;width:120px;text-align:right"></td></tr>`).join("");
}
function fatFormContrato(form) {
  const c = ctr(Number(form.contrato_id.value)); if (!c) return;
  form.fornecedor_id.value = c.fornecedor_id; ["empresa","centro_custo","categoria"].forEach(k => { if (c[k] && form[k]) { if (![...form[k].options].some(o => o.value === c[k])) form[k].add(new Option(c[k], c[k])); form[k].value = c[k]; } });
  if (!form.valor.value) form.valor.value = numTxt(c.valor);
  const comp = form.competencia.value; if (comp && !form.vencimento.value) { const [y, m] = comp.split("-").map(Number); const ult = new Date(y, m, 0).getDate(); form.vencimento.value = `${comp}-${String(Math.min(c.dia_vencimento, ult)).padStart(2, "0")}`; }
}
async function salvarFat(form) {
  const d = ler(form), id = Number(form.dataset.id) || null, lancar = !!form.dataset.lancar;
  const row = { fornecedor_id: Number(d.fornecedor_id) || null, contrato_id: Number(d.contrato_id) || null, competencia: d.competencia ? d.competencia + "-01" : null, numero_nf: d.numero_nf.trim(),
    valor: num(d.valor), vencimento: d.vencimento || null, emissao: d.emissao || null, empresa: d.empresa, centro_custo: d.centro_custo, categoria: d.categoria, linha_digitavel: d.linha_digitavel.replace(/\s+/g, " ").trim(), observacoes: d.observacoes.trim() };
  if (!row.fornecedor_id || !row.competencia || row.valor == null || !row.vencimento) return toast("Preencha fornecedor, competência, valor e vencimento.");
  if (lancar || !id) row.status = "recebida";
  if (!id) row.criado_por = S.eu.email;
  if (row.contrato_id && (!id || S.fat.find(x => x.id === id).contrato_id !== row.contrato_id)) row.valor_previsto = (ctr(row.contrato_id) || {}).valor ?? null;
  if (!row.contrato_id) row.valor_previsto = null;
  if (!id && form.parcelado && form.parcelado.checked) return salvarParcelas(form, row);
  const parcAtual = id ? (S.fat.find(x => x.id === id).parcela || 0) : 0;
  // duplicidade (o banco também confere e gera alerta)
  const dup = S.fat.find(f => f.id !== id && !["prevista","cancelada"].includes(f.status) && (f.parcela || 0) === parcAtual && ((row.numero_nf && f.fornecedor_id === row.fornecedor_id && f.numero_nf === row.numero_nf) || (row.contrato_id && f.contrato_id === row.contrato_id && f.competencia === row.competencia && Number(f.valor) === row.valor)));
  if (dup && !confirm(`Parece repetida: a fatura #${dup.id} (${fMes(dup.competencia)}, NF ${dup.numero_nf || "s/n"}, ${brl(dup.valor)}) já foi lançada. Lançar assim mesmo?`)) return;
  // lançou fatura nova de um contrato que já tinha a prevista do mês: usa a prevista
  let alvo = id;
  if (!id && row.contrato_id) { const p = S.fat.find(f => f.status === "prevista" && f.contrato_id === row.contrato_id && f.competencia === row.competencia); if (p) alvo = p.id; }
  const r = await salvar("gf_faturas", row, alvo);
  toast(r.divergencia ? "Fatura salva, com valor acima do contratado." : r.duplicada_de ? "Fatura salva e marcada como possível duplicada." : "Fatura salva.");
  await carregar(); render(); abrirFatura(r.id);
}
async function salvarParcelas(form, base) {
  const linhas = [...$("parcTab").querySelectorAll("tr")].map(tr => ({ comp: tr.querySelector("[data-p=comp]").value, venc: tr.querySelector("[data-p=venc]").value, valor: num(tr.querySelector("[data-p=valor]").value) }));
  const n = linhas.length;
  if (n < 2) return toast("Informe pelo menos 2 parcelas.");
  if (linhas.some(l => !l.comp || !l.venc || l.valor == null || l.valor <= 0)) return toast("Confira competência, vencimento e valor de todas as parcelas.");
  const grupo = (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)));
  const rows = linhas.map((l, i) => ({ ...base, competencia: l.comp + "-01", vencimento: l.venc, valor: l.valor, parcela: i + 1, parcelas: n, grupo_parcelas: grupo,
    linha_digitavel: i === 0 ? base.linha_digitavel : "" }));
  const ja = base.numero_nf && S.fat.find(f => !["prevista","cancelada"].includes(f.status) && f.fornecedor_id === base.fornecedor_id && f.numero_nf === base.numero_nf);
  if (ja && !confirm(`A NF ${base.numero_nf} desse fornecedor já tem fatura lançada (#${ja.id}). Lançar as parcelas assim mesmo?`)) return;
  const { data, error } = await sb.from("gf_faturas").insert(rows).select(); if (error) throw error;
  toast(`${n} parcelas lançadas. Anexe o boleto de cada uma na tela da parcela.`);
  await carregar(); render(); abrirFatura(data.sort((a, b) => a.parcela - b.parcela)[0].id);
}
async function mudarStatusFat(id, st, extra = {}) {
  const { error } = await sb.from("gf_faturas").update({ status: st, ...extra }).eq("id", id); if (error) return erro(error);
  toast({ aprovada:"Fatura aprovada.", paga:"Pagamento registrado.", cancelada:"Fatura cancelada.", recebida:"Aprovação desfeita." }[st]); recarregar();
}
function fatPagar(id) {
  const f = S.fat.find(x => x.id === id);
  abrirModal(tituloModal("Registrar pagamento") + `<form id="fPagar" class="f" data-id="${id}"><p class="muted" style="margin:0">${esc(fNome(f.fornecedor_id))} · ${fMesLongo(f.competencia)} · <b>${brl(f.valor)}</b> · vence ${fDia(f.vencimento)}</p>
    ${fld("Data do pagamento", inp("pago_em", hoje(), 'type="date" required'))}<div class="foot"><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn ok">Registrar pagamento</button></div></form>`, "sm");
}

// ---------- licença, serviço, incidente ----------
function licForm(id) {
  const l = id ? S.lic.find(x => x.id === id) : { fornecedor_id:"", contrato_id:"", produto:"", tipo:"Assinatura", contratadas:0, utilizadas:0, custo_unitario:"", empresa:"", centro_custo:"", responsavel:"", ultima_revisao:hoje(), observacoes:"" };
  MODAL.reabrir = id ? () => licForm(id) : null;
  abrirModal(tituloModal(id ? l.produto : "Nova licença") + `<form id="fLic" class="f" data-id="${id || ""}"><div class="fgrid c3">
    ${fld("Produto <i>*</i>", inp("produto", l.produto, 'required placeholder="Ex.: Microsoft 365 E3"'))}${fld("Fornecedor <i>*</i>", selF("fornecedor_id", opcoesForn(), l.fornecedor_id, "Selecione"))}${fld("Contrato", selF("contrato_id", S.ctr.map(c => [c.id, c.objeto]), l.contrato_id, "—"))}
    ${fld("Tipo", selF("tipo", ["Assinatura","Perpétua","Por usuário","Por dispositivo","Por servidor/núcleo","Outro"], l.tipo))}${fld("Contratadas", inp("contratadas", l.contratadas, 'type="number" min="0"'))}${fld("Em uso", inp("utilizadas", l.utilizadas, 'type="number" min="0"'))}
    ${fld("Custo por licença/mês (R$)", inp("custo_unitario", numTxt(l.custo_unitario), 'inputmode="decimal"'))}${fld("Empresa", selF("empresa", listaOpc("empresas", [l.empresa]), l.empresa, "—"))}${fld("Centro de custo", selF("centro_custo", listaOpc("centros_custo", [l.centro_custo]), l.centro_custo, "—"))}
    ${fld("Responsável", inp("responsavel", l.responsavel))}${fld("Data da contagem de uso", inp("ultima_revisao", l.ultima_revisao || "", 'type="date"'))}<span></span>
    ${fld("Observações", `<textarea name="observacoes">${esc(l.observacoes)}</textarea>`, "full")}</div>
    <div class="foot">${id && pode("admin") ? `<button type="button" class="btn ghost sp" data-act="excluir" data-t="gf_licencas" data-id="${id}">${ICON("trash")}Excluir</button>` : ""}<button type="button" class="btn ghost" data-act="fechar">${pode("cadastro") ? "Cancelar" : "Fechar"}</button>${pode("cadastro") ? `<button class="btn primary">Salvar</button>` : ""}</div></form>`);
}
function licContar(id) {
  const l = S.lic.find(x => x.id === id);
  abrirModal(tituloModal("Atualizar uso · " + l.produto) + `<form id="fConta" class="f" data-id="${id}"><p class="muted" style="margin:0">Contratadas: <b>${l.contratadas}</b>. Informe quantas estão em uso hoje (painel do fornecedor, Active Directory, console de licenças).</p>
    ${fld("Em uso", inp("utilizadas", l.utilizadas, 'type="number" min="0" required'))}<div class="foot"><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary">Salvar contagem</button></div></form>`, "sm");
}
function srvForm(id) {
  const s = id ? S.srv.find(x => x.id === id) : { fornecedor_id:"", contrato_id:"", nome:"", descricao:"", criticidade:"media", disponibilidade_meta:"", disponibilidade_real:"", area_usuaria:"", situacao:"operacional", observacoes:"" };
  abrirModal(tituloModal(id ? s.nome : "Novo serviço") + `<form id="fSrv" class="f" data-id="${id || ""}"><div class="fgrid c3">
    ${fld("Serviço / sistema <i>*</i>", inp("nome", s.nome, "required"))}${fld("Fornecedor <i>*</i>", selF("fornecedor_id", opcoesForn(), s.fornecedor_id, "Selecione"))}${fld("Contrato", selF("contrato_id", S.ctr.map(c => [c.id, c.objeto]), s.contrato_id, "—"))}
    ${fld("Criticidade", selF("criticidade", Object.entries(CRIT).map(([k, v]) => [k, v[0]]), s.criticidade))}${fld("Disponibilidade meta (%)", inp("disponibilidade_meta", s.disponibilidade_meta ?? "", 'inputmode="decimal" placeholder="99,5"'))}${fld("Disponibilidade medida (%)", inp("disponibilidade_real", s.disponibilidade_real ?? "", 'inputmode="decimal"'))}
    ${fld("Área usuária", inp("area_usuaria", s.area_usuaria))}${fld("Situação", selF("situacao", Object.entries(SITU).map(([k, v]) => [k, v[0]]), s.situacao))}<span></span>
    ${fld("Descrição", `<textarea name="descricao">${esc(s.descricao)}</textarea>`, "full")}${fld("Observações", `<textarea name="observacoes">${esc(s.observacoes)}</textarea>`, "full")}</div>
    <div class="foot">${id && pode("admin") ? `<button type="button" class="btn ghost sp" data-act="excluir" data-t="gf_servicos" data-id="${id}">${ICON("trash")}Excluir</button>` : ""}${id && pode("cadastro") ? `<button type="button" class="btn" data-act="incForm" data-srv="${id}">${ICON("alert")}Registrar incidente</button>` : ""}<button type="button" class="btn ghost" data-act="fechar">${pode("cadastro") ? "Cancelar" : "Fechar"}</button>${pode("cadastro") ? `<button class="btn primary">Salvar</button>` : ""}</div></form>`);
}
const dtLocal = t => { if (!t) return ""; const d = new Date(t); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
function incForm(id, srvId) {
  const s0 = srvId ? S.srv.find(x => x.id === srvId) : null;
  const i = id ? S.inc.find(x => x.id === id) : { fornecedor_id: s0 ? s0.fornecedor_id : "", servico_id: s0 ? s0.id : "", contrato_id: s0 ? s0.contrato_id : "", titulo:"", descricao:"", severidade: s0 && s0.criticidade === "critica" ? "alta" : "media", inicio:new Date().toISOString(), fim:null, sla_violado:false, chamado:"", credito:0, status:"aberto", observacoes:"" };
  MODAL.reabrir = id ? () => incForm(id) : null;
  abrirModal(tituloModal(id ? i.titulo : "Registrar incidente") + `<form id="fInc" class="f" data-id="${id || ""}"><div class="fgrid c3">
    ${fld("Título <i>*</i>", inp("titulo", i.titulo, 'required placeholder="Ex.: link fora do ar na matriz"'))}${fld("Fornecedor <i>*</i>", selF("fornecedor_id", opcoesForn(), i.fornecedor_id, "Selecione"))}${fld("Serviço", selF("servico_id", S.srv.map(s => [s.id, s.nome]), i.servico_id, "—"))}
    ${fld("Severidade", selF("severidade", Object.entries(CRIT).map(([k, v]) => [k, v[0]]), i.severidade))}${fld("Início", inp("inicio", dtLocal(i.inicio), 'type="datetime-local" required'))}${fld("Fim", inp("fim", dtLocal(i.fim), 'type="datetime-local"'), "", "Preencha ao resolver")}
    ${fld("Protocolo / chamado do fornecedor", inp("chamado", i.chamado))}${fld("Crédito / multa obtida (R$)", inp("credito", numTxt(i.credito), 'inputmode="decimal"'))}<label class="check" style="align-self:end"><input type="checkbox" name="sla_violado" ${i.sla_violado ? "checked" : ""}> SLA violado</label>
    ${fld("O que aconteceu", `<textarea name="descricao">${esc(i.descricao)}</textarea>`, "full")}${fld("Tratativa / observações", `<textarea name="observacoes">${esc(i.observacoes)}</textarea>`, "full")}</div>
    ${id ? `<div class="blk"><label>Documentos</label><div id="docs"></div></div>` : ""}
    <div class="foot">${id && pode("admin") ? `<button type="button" class="btn ghost sp" data-act="excluir" data-t="gf_incidentes" data-id="${id}">${ICON("trash")}Excluir</button>` : ""}<button type="button" class="btn ghost" data-act="fechar">${pode("cadastro") ? "Cancelar" : "Fechar"}</button>${pode("cadastro") ? `<button class="btn primary">Salvar</button>` : ""}</div></form>`);
  if (id) blocoDocs("incidente", id, ["outro"]);
}

// ---------- orçamento: editar meses de uma linha ----------
function orcForm(k) {
  const [e, cc, cat] = k ? k.split("|") : ["", "", ""], ano = S.ano;
  const v = m => { const o = S.orc.find(x => x.ano === ano && x.mes === m && x.empresa === e && x.centro_custo === cc && x.categoria === cat); return o ? numTxt(o.valor) : ""; };
  abrirModal(tituloModal(`Orçamento ${ano}`) + `<form id="fOrc" class="f" data-k="${esc(k || "")}"><div class="fgrid c3">
    ${fld("Empresa", selF("empresa", listaOpc("empresas", [e]), e, "—"))}${fld("Centro de custo", selF("centro_custo", listaOpc("centros_custo", [cc]), cc, "—"))}${fld("Categoria", selF("categoria", listaOpc("categorias", [cat]), cat, "—"))}</div>
    <div style="display:flex;gap:10px;align-items:end;flex-wrap:wrap">${fld("Mesmo valor para todos os meses", `<input id="orcTodos" inputmode="decimal" placeholder="0,00">`)}<button type="button" class="btn sm" data-act="orcRepetir">Aplicar aos 12 meses</button></div>
    <div class="fgrid c3 orc" style="grid-template-columns:repeat(4,minmax(0,1fr))">${MESES.map((m, i) => fld(m + "/" + ano, `<input name="m${i + 1}" inputmode="decimal" value="${v(i + 1)}">`)).join("")}</div>
    <div class="foot"><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
}
async function salvarOrc(form) {
  const d = ler(form), ano = S.ano, k = form.dataset.k;
  const base = { ano, empresa: d.empresa, centro_custo: d.centro_custo, categoria: d.categoria };
  const rows = Array.from({ length: 12 }, (_, i) => ({ ...base, mes: i + 1, valor: num(d["m" + (i + 1)]) || 0 }));
  if (k && k !== [d.empresa, d.centro_custo, d.categoria].join("|")) { const [e, cc, cat] = k.split("|"); const { error } = await sb.from("gf_orcamento").delete().match({ ano, empresa: e, centro_custo: cc, categoria: cat }); if (error) throw error; }
  const { error } = await sb.from("gf_orcamento").upsert(rows, { onConflict: "ano,mes,empresa,centro_custo,categoria" }); if (error) throw error;
  toast("Orçamento salvo."); fecharModal(); recarregar();
}

// ---------- equipe ----------
function membroForm(email) {
  const m = email ? S.membros.find(x => x.email === email) : { email:"", nome:"", papel:"leitura", ativo:true, recebe_email:true };
  abrirModal(tituloModal(email ? "Editar pessoa" : "Adicionar pessoa") + `<form id="fMembro" class="f" data-email="${esc(email || "")}">
    ${fld("E-mail corporativo <i>*</i>", inp("email", m.email, `type="email" required ${email ? "readonly" : ""} placeholder="nome@grupozerbini.com.br"`))}${fld("Nome", inp("nome", m.nome))}
    ${fld("Papel", selF("papel", Object.entries(PAPEIS), m.papel))}
    <label class="check"><input type="checkbox" name="recebe_email" ${m.recebe_email ? "checked" : ""}> Recebe alertas e relatório por e-mail</label>
    <label class="check"><input type="checkbox" name="ativo" ${m.ativo ? "checked" : ""}> Acesso liberado</label>
    ${email ? "" : `<p class="note" style="margin:0">A pessoa entra em “Primeiro acesso” se ainda não tiver senha (a mesma do sistema de Compras), cria uma senha forte e configura o autenticador.</p>`}
    <div class="foot">${email && email !== S.eu.email ? `<button type="button" class="btn ghost sp" data-act="membroDel" data-email="${esc(email)}">${ICON("trash")}Remover</button>` : ""}<button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary">Salvar</button></div></form>`, "sm");
}

// ---------- importar fornecedores (planilha do sistema antigo) ----------
function importarForm() {
  abrirModal(tituloModal("Importar fornecedores") + `<form id="fImp" class="f"><p class="muted" style="margin:0">Exporte a lista do sistema antigo em CSV (Excel: Salvar como → CSV) ou cole as linhas aqui, com cabeçalho. Colunas reconhecidas:
    <b>razão social</b>, nome fantasia, cnpj, categoria, responsável, site, crítico (sim/não), observações, contato, cargo, e-mail, telefone. Fornecedores com CNPJ já cadastrado são ignorados.</p>
    <label class="drop">${ICON("upload")} Escolher arquivo CSV<input type="file" accept=".csv,.txt" id="impArq"></label>
    ${fld("Ou cole aqui", `<textarea id="impTxt" rows="8" placeholder="razão social;cnpj;categoria;contato;e-mail;telefone"></textarea>`)}
    <div id="impPrev" class="note">Nenhum dado lido ainda.</div>
    <div class="foot"><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary" id="impBtn" disabled>Importar</button></div></form>`);
}
const IMP = { linhas:[] };
function lerCSV(t) {
  t = t.replace(/^﻿/, ""); const sep = (t.split("\n")[0].match(/;/g) || []).length >= (t.split("\n")[0].match(/,/g) || []).length ? ";" : (t.includes("\t") ? "\t" : ",");
  const rows = []; let row = [], cel = "", q = false;
  for (let i = 0; i < t.length; i++) { const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { cel += '"'; i++; } else q = false; } else cel += ch; }
    else if (ch === '"') q = true; else if (ch === sep) { row.push(cel); cel = ""; } else if (ch === "\n" || ch === "\r") { if (ch === "\r" && t[i + 1] === "\n") i++; row.push(cel); rows.push(row); row = []; cel = ""; } else cel += ch; }
  if (cel || row.length) { row.push(cel); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim()));
}
function prepararImport(t) {
  const rows = lerCSV(t); if (rows.length < 2) { $("impPrev").textContent = "Não encontrei cabeçalho e linhas."; $("impBtn").disabled = true; return; }
  const h = rows[0].map(norm), col = (...ns) => h.findIndex(x => ns.some(n => x.replace(/[^a-z]/g, "").includes(n)));
  const ix = { rs: col("razaosocial", "fornecedor", "empresa", "nome"), nf: col("fantasia"), cnpj: col("cnpj", "cpfcnpj"), cat: col("categoria", "segmento", "tipo"), resp: col("responsavel"), site: col("site", "url"),
    crit: col("critico"), obs: col("observ"), cn: col("contato"), cg: col("cargo"), em: col("email"), tel: col("telefone", "fone", "celular") };
  if (ix.rs === ix.nf) ix.rs = col("razaosocial", "fornecedor");
  const g = (r, k) => ix[k] >= 0 ? String(r[ix[k]] || "").trim() : "";
  const existentes = new Set(S.forn.map(f => f.cnpj).filter(Boolean)), vistos = new Set();
  IMP.linhas = []; let ign = 0, inval = 0;
  for (const r of rows.slice(1)) {
    const rs = g(r, "rs") || g(r, "nf"); if (!rs) continue;
    let cnpj = g(r, "cnpj").replace(/\D/g, ""); if (cnpj.length === 13) cnpj = "0" + cnpj;
    if (cnpj && !cnpjValido(cnpj)) { inval++; cnpj = ""; }
    if (cnpj && (existentes.has(cnpj) || vistos.has(cnpj))) { ign++; continue; } if (cnpj) vistos.add(cnpj);
    const ct = { nome: g(r, "cn"), cargo: g(r, "cg"), email: g(r, "em"), telefone: g(r, "tel") };
    IMP.linhas.push({ razao_social: rs, nome_fantasia: g(r, "nf"), cnpj, categoria: g(r, "cat"), responsavel_interno: g(r, "resp"), site: g(r, "site"), critico: /^(s|sim|x|1|true)/i.test(g(r, "crit")), observacoes: g(r, "obs"), contatos: ct.nome || ct.email || ct.telefone ? [ct] : [] });
  }
  $("impPrev").innerHTML = `<b>${IMP.linhas.length}</b> fornecedores prontos para importar${ign ? ` · ${ign} já cadastrados (ignorados)` : ""}${inval ? ` · ${inval} com CNPJ inválido (entram sem CNPJ)` : ""}.${IMP.linhas.length ? `<br>Exemplo: ${esc(IMP.linhas[0].razao_social)}${IMP.linhas[0].cnpj ? " · " + esc(fCnpj(IMP.linhas[0].cnpj)) : ""}` : ""}`;
  $("impBtn").disabled = !IMP.linhas.length;
}
async function importar() {
  for (let i = 0; i < IMP.linhas.length; i += 200) { const { error } = await sb.from("gf_fornecedores").insert(IMP.linhas.slice(i, i + 200)); if (error) throw error; }
  toast(`${IMP.linhas.length} fornecedores importados.`); fecharModal(); recarregar();
}

// ---------- eventos ----------
let tq = null;
document.addEventListener("input", e => {
  const t = e.target;
  if (t.dataset.in === "q") { S.q = t.value; clearTimeout(tq); tq = setTimeout(render, 160); }
  if (t.id === "lSenha1") { const r = $("lRegras"); if (r) r.outerHTML = regrasHTML(t.value); }
  if (t.id === "impTxt") prepararImport(t.value);
  if (t.form && t.form.id === "fFat" && ["valor","nparc"].includes(t.name)) montarParcelas(t.form);
  if (t.form && t.form.id === "fCompra" && t.closest(".itrow")) totalCompra(t.form);
  if (t.name === "cnpj") { const d = t.value.replace(/\D/g, "").slice(0, 14); if (d.length === 14) t.value = fCnpj(d); }
});
document.addEventListener("change", async e => {
  const t = e.target;
  if (t.dataset.f !== undefined) { S.f[t.dataset.f] = t.value; render(); if (S.view === "auditoria") carregarAuditoria(); return; }
  if (t.dataset.fc) { S.f[t.dataset.fc] = t.checked ? "1" : ""; render(); return; }
  if (t.dataset.act === "ano") { S.ano = Number(t.value); render(); return; }
  if (t.dataset.act === "resolvidos") { S.mostrarResolvidos = t.checked; render(); return; }
  if (t.id === "compCompArq" && t.files.length) { await enviarArqCompra(Number(t.dataset.sol), "comprovante", [...t.files]); await carregarCompras(); compraCompForm(Number(t.dataset.sol)); render(); return; }
  if (t.id === "compraArqs") { $("compraArqsNomes").textContent = [...t.files].map(x => x.name).join(", ") || "Clique para anexar orçamentos, prints ou PDFs"; return; }
  if (t.name === "recorrencia" && t.form && t.form.id === "fCompra") { $("recTxt").textContent = REC_TXT[t.value]; totalCompra(t.form); return; }
  if (t.dataset.up) { const d = t.closest(".drop"); enviarDocs(d.dataset.ent, Number(d.dataset.id), [...t.files]); return; }
  if (t.id === "impArq" && t.files[0]) { const tx = await t.files[0].text(); $("impTxt").value = tx.slice(0, 200000); prepararImport(tx); return; }
  const form = t.form;
  if (form && form.id === "fFat") {
    if (t.name === "fornecedor_id") { const sc = form.contrato_id, fid = Number(t.value); sc.innerHTML = `<option value="">Sem contrato</option>` + S.ctr.filter(c => c.fornecedor_id === fid).map(c => `<option value="${c.id}">${esc(c.objeto)}</option>`).join(""); const so = S.ctr.filter(c => c.fornecedor_id === fid && ativo(c)); if (so.length === 1) { sc.value = so[0].id; fatFormContrato(form); } }
    if (t.name === "contrato_id" || t.name === "competencia") fatFormContrato(form);
    if (["parcelado","nparc","modoValor","valor","competencia","vencimento","contrato_id","fornecedor_id"].includes(t.name)) montarParcelas(form);
  }
});
["dragover","dragleave","drop"].forEach(ev => document.addEventListener(ev, e => {
  const d = e.target.closest && e.target.closest(".drop[data-ent]"); if (!d) return; e.preventDefault();
  d.classList.toggle("on", ev === "dragover");
  if (ev === "drop" && e.dataTransfer.files.length) enviarDocs(d.dataset.ent, Number(d.dataset.id), [...e.dataTransfer.files]);
}));
document.addEventListener("keydown", e => { if (e.key === "Escape" && $("ov")) fecharModal(); });

document.addEventListener("click", async e => {
  const b = e.target.closest("[data-act]"); if (!b || b.tagName === "SELECT" || (b.tagName === "INPUT" && b.type !== "button")) return;
  const a = b.dataset.act, id = Number(b.dataset.id) || null;
  try {
    switch (a) {
      case "go": fecharModal(); irPara(b.dataset.v); break;
      case "tema": { const n = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; lsSet("gf_tema", n); aplicarTema(); render(); break; }
      case "sair": fecharModal(); lsSet("gf_criar_senha", ""); lsSet("gf_trocar_senha", ""); L.etapa = "login"; L.msg = ""; await sb.auth.signOut(); render(); break;
      case "lacesso": L.msg = ""; L.info = ""; gate("acesso", "lEmail"); break;
      case "lvoltar": L.msg = ""; L.info = ""; await sb.auth.signOut(); gate("login", "lSenha"); break;
      case "fechar": fecharModal(); break;
      case "fornecedor": abrirFornecedor(id); break;
      case "contrato": abrirContrato(id); break;
      case "fatura": abrirFatura(id); break;
      case "fornForm": fornForm(id); break;
      case "ctrForm": ctrForm(id, Number(b.dataset.forn) || null); break;
      case "fatForm": fatForm(id, { lancar: !!b.dataset.lancar, ctr: Number(b.dataset.ctr) || null }); break;
      case "licForm": licForm(id); break;
      case "licContar": licContar(id); break;
      case "srvForm": srvForm(id); break;
      case "incForm": incForm(id, Number(b.dataset.srv) || null); break;
      case "orcForm": orcForm(b.dataset.k || ""); break;
      case "membroForm": membroForm(b.dataset.email || ""); break;
      case "importar": importarForm(); break;
      case "addContato": $("contatos").insertAdjacentHTML("beforeend", contatoRow()); break;
      case "rmRow": b.closest(".crow").remove(); break;
      case "fatTile": S.f = { comp: "", st: b.dataset.st }; S.q = ""; render(); break;
      case "fatTodos": S.f.comp = ""; render(); break;
      case "cTile": S.q = ""; S.f = { cst: b.dataset.st }; render(); break;
      case "fatAprovar": { const f = S.fat.find(x => x.id === id); if (f.duplicada_de && !confirm(`Esta fatura parece repetir a #${f.duplicada_de}. Aprovar assim mesmo?`)) break; if (f.divergencia && !confirm(`${f.divergencia}. Aprovar com este valor?`)) break; await mudarStatusFat(id, "aprovada"); break; }
      case "fatPagar": fatPagar(id); break;
      case "fatStatus": await mudarStatusFat(id, b.dataset.st); break;
      case "fatCancelar": { const mot = prompt("Motivo do cancelamento (ex.: duplicada, cobrança indevida):"); if (mot == null) break; const f = S.fat.find(x => x.id === id); await mudarStatusFat(id, "cancelada", { observacoes: [f.observacoes, "Cancelada: " + mot].filter(Boolean).join("\n") }); break; }
      case "gerarPrev": { b.disabled = true; const comp = (S.f.comp || mesAtual().slice(0, 7)) + "-01"; const { data, error } = await sb.rpc("gf_gerar_previsoes", { p_mes: comp }); b.disabled = false; if (error) throw error; toast(data ? `${data} faturas previstas criadas para ${fMesLongo(comp)}.` : `A previsão de ${fMesLongo(comp)} já estava completa.`); recarregar(); break; }
      case "rotina": { b.disabled = true; const { data, error } = await sb.rpc("gf_rotina"); b.disabled = false; if (error) throw error; toast(`Verificação feita: ${data.alertas} alertas novos, ${data.previsoes} previsões.`); recarregar(); break; }
      case "resolver": { const { error } = await sb.from("gf_alertas").update({ resolvido_em: new Date().toISOString(), resolvido_por: S.eu.email }).eq("id", id); if (error) throw error; recarregar(); break; }
      case "alerta": { const al = S.alr.find(x => x.id === id); if (!al || !al.entidade_id) break; ({ fatura: abrirFatura, contrato: abrirContrato, licenca: licForm, fornecedor: abrirFornecedor }[al.entidade] || (() => {}))(al.entidade_id); break; }
      case "excluir": { if (!confirm("Excluir definitivamente? Fica registrado na auditoria. Para fornecedores e contratos, prefira desativar ou encerrar.")) break; const { error } = await sb.from(b.dataset.t).delete().eq("id", id); if (error) throw error; toast("Excluído."); fecharModal(); recarregar(); break; }
      case "docVer": { const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(b.dataset.c, 120); if (error) throw error; window.open(data.signedUrl, "_blank", "noopener"); break; }
      case "docDel": { if (!confirm("Remover este documento?")) break; const { error } = await sb.from("gf_anexos").delete().eq("id", id); if (error) throw error; await sb.storage.from(BUCKET).remove([b.dataset.c]); b.closest(".file").remove(); toast("Documento removido."); break; }
      case "compra": abrirCompra(id); break;
      case "compraForm": compraForm(id); break;
      case "compraItem": $("itens").insertAdjacentHTML("beforeend", itemRow({}, $("itens").children.length)); break;
      case "compraRmItem": if ($("itens").children.length > 1) b.closest(".itrow").remove(); break;
      case "compraReg": compraRegForm(id); break;
      case "compraComp": compraCompForm(id); break;
      case "compraCanc": compraCancForm(id); break;
      case "compraArq": { const { data, error } = await sb.storage.from(BUCKET_FC).createSignedUrl(b.dataset.c, 600); if (error) throw error; window.open(data.signedUrl, "_blank", "noopener"); break; }
      case "compraRmArq": { if (!confirm("Remover este anexo?")) break; const { data: path, error } = await sb.rpc("fc_anexo_remover", { p_id: id }); if (error) throw error; await sb.storage.from(BUCKET_FC).remove([path]); await carregarCompras(); const sid = Number(b.dataset.sol); if ($("fCompComp")) compraCompForm(sid); else abrirCompra(sid); render(); break; }
      case "copiar": try { await navigator.clipboard.writeText(b.dataset.v); toast("Copiado."); } catch (x) { toast("Não foi possível copiar."); } break;
      case "csv": csvRelatorio(); break;
      case "imprimir": window.print(); break;
      case "relGerar": { const m = addMes(mesAtual(), -1); const { error } = await sb.rpc("gf_relatorio_mensal", { p_mes: m, p_enviar: !!b.dataset.enviar }); if (error) throw error; toast(b.dataset.enviar ? "Relatório gerado e enviado." : "Relatório gerado."); recarregar(); break; }
      case "relVer": { const r = S.rel.find(x => x.id === id); abrirModal(tituloModal("Relatório gerencial · " + fMesLongo(r.referencia)) + `<iframe class="relframe" sandbox="" title="Relatório"></iframe><div class="foot"><button class="btn" data-act="fechar">Fechar</button></div>`); document.querySelector(".relframe").srcdoc = r.html; break; }
      case "audRec": carregarAuditoria(); break;
      case "orcRepetir": { const v = $("orcTodos").value; document.querySelectorAll("#fOrc .orc input").forEach(i => i.value = v); break; }
      case "mfaReset": { if (!confirm(`Zerar o autenticador de ${b.dataset.email}? No próximo login a pessoa vai cadastrar o app de novo (use quando trocar ou perder o celular).`)) break; const { error } = await sb.rpc("gf_mfa_resetar", { p_email: b.dataset.email }); if (error) throw error; toast("Autenticador zerado."); break; }
      case "membroDel": { if (!confirm("Remover o acesso desta pessoa?")) break; const { error } = await sb.from("gf_membros").delete().eq("email", b.dataset.email); if (error) throw error; fecharModal(); recarregar(); break; }
    }
  } catch (x) { erro(x); }
});

document.addEventListener("submit", async e => {
  const f = e.target; e.preventDefault();
  const btn = f.querySelector("button:not([type=button])"); if (btn) btn.disabled = true;
  try {
    switch (f.id) {
      case "fLogin": await loginSenha(f); break;
      case "fAcesso": await acessoEmail(f); break;
      case "fAcessoCod": await acessoCodigo(f); break;
      case "fSenha": await definirSenha(f); break;
      case "fTotp": await confirmarTotp(f, L.factorId); break;
      case "fEnroll": await confirmarTotp(f, L.enroll && L.enroll.id); break;
      case "fForn": await salvarForn(f); break;
      case "fCtr": await salvarCtr(f); break;
      case "fFat": await salvarFat(f); break;
      case "fPagar": await mudarStatusFat(Number(f.dataset.id), "paga", { pago_em: ler(f).pago_em }); fecharModal(); break;
      case "fLic": case "fSrv": case "fInc": {
        const d = ler(f), id = Number(f.dataset.id) || null; let t, row;
        if (f.id === "fLic") { t = "gf_licencas"; row = { produto: d.produto.trim(), fornecedor_id: Number(d.fornecedor_id) || null, contrato_id: Number(d.contrato_id) || null, tipo: d.tipo, contratadas: Number(d.contratadas) || 0, utilizadas: Number(d.utilizadas) || 0, custo_unitario: num(d.custo_unitario) || 0, empresa: d.empresa, centro_custo: d.centro_custo, responsavel: d.responsavel.trim(), ultima_revisao: d.ultima_revisao || null, observacoes: d.observacoes.trim() }; if (!row.produto || !row.fornecedor_id) throw new Error("Preencha produto e fornecedor."); }
        if (f.id === "fSrv") { t = "gf_servicos"; row = { nome: d.nome.trim(), fornecedor_id: Number(d.fornecedor_id) || null, contrato_id: Number(d.contrato_id) || null, criticidade: d.criticidade, disponibilidade_meta: num(d.disponibilidade_meta), disponibilidade_real: num(d.disponibilidade_real), area_usuaria: d.area_usuaria.trim(), situacao: d.situacao, descricao: d.descricao.trim(), observacoes: d.observacoes.trim() }; if (!row.nome || !row.fornecedor_id) throw new Error("Preencha serviço e fornecedor."); }
        if (f.id === "fInc") { t = "gf_incidentes"; const sv = S.srv.find(s => s.id === Number(d.servico_id)); row = { titulo: d.titulo.trim(), fornecedor_id: Number(d.fornecedor_id) || (sv && sv.fornecedor_id) || null, servico_id: Number(d.servico_id) || null, contrato_id: sv ? sv.contrato_id : null, severidade: d.severidade, inicio: d.inicio ? new Date(d.inicio).toISOString() : null, fim: d.fim ? new Date(d.fim).toISOString() : null, chamado: d.chamado.trim(), credito: num(d.credito) || 0, sla_violado: !!d.sla_violado, descricao: d.descricao.trim(), observacoes: d.observacoes.trim() };
          row.status = row.fim ? "resolvido" : "aberto"; if (!id) row.criado_por = S.eu.email; if (!row.titulo || !row.fornecedor_id || !row.inicio) throw new Error("Preencha título, fornecedor e início."); if (row.fim && row.fim < row.inicio) throw new Error("O fim não pode ser antes do início."); }
        await salvar(t, row, id); toast("Salvo."); fecharModal(); recarregar(); break;
      }
      case "fConta": { const { error } = await sb.from("gf_licencas").update({ utilizadas: Number(ler(f).utilizadas) || 0, ultima_revisao: hoje() }).eq("id", Number(f.dataset.id)); if (error) throw error; toast("Contagem salva."); fecharModal(); recarregar(); break; }
      case "fAva": { const d = ler(f); const { error } = await sb.from("gf_avaliacoes").insert({ fornecedor_id: Number(f.dataset.id), qualidade: +d.qualidade, prazo: +d.prazo, suporte: +d.suporte, custo: +d.custo, comentario: d.comentario.trim(), autor: S.eu.nome }); if (error) throw error; toast("Avaliação registrada."); recarregar(); break; }
      case "fAlt": { const d = ler(f), c = ctr(Number(f.dataset.id)), v = num(d.valor_novo); if (v == null) throw new Error("Informe o novo valor."); const { error } = await sb.from("gf_alteracoes_valor").insert({ contrato_id: c.id, tipo: d.tipo, data: d.data, indice: d.indice.trim(), valor_anterior: c.valor, valor_novo: v, observacoes: d.observacoes.trim() }); if (error) throw error; toast("Alteração registrada; valor do contrato atualizado."); recarregar(); break; }
      case "fOrc": await salvarOrc(f); break;
      case "fMembro": { const d = ler(f), email = (f.dataset.email || d.email).trim().toLowerCase(); if (!DOMINIO.test(email)) throw new Error("Use um e-mail @grupozerbini.com.br."); const row = { email, nome: d.nome.trim(), papel: d.papel, ativo: !!d.ativo, recebe_email: !!d.recebe_email }; const { error } = f.dataset.email ? await sb.from("gf_membros").update(row).eq("email", email) : await sb.from("gf_membros").insert(row); if (error) throw error; toast("Equipe atualizada."); fecharModal(); recarregar(); break; }
      case "fCfg": {
        const d = ler(f), linhas = s => s.split("\n").map(x => x.trim()).filter(Boolean);
        const vals = { empresas: linhas(d.empresas), centros_custo: linhas(d.centros_custo), categorias: linhas(d.categorias), emails_relatorio: linhas(d.emails_relatorio).map(x => x.toLowerCase()), feriados: linhas(d.feriados).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x)),
          tolerancia_reajuste: num(d.tolerancia_reajuste) ?? 2, dias_receber_antes: Number(d.dias_receber_antes) || 5, site_url: d.site_url.trim().replace(/\/$/, "") };
        const { error } = await sb.from("gf_config").upsert(Object.entries(vals).map(([chave, valor]) => ({ chave, valor })), { onConflict: "chave" }); if (error) throw error;
        toast("Configurações salvas."); recarregar(); break;
      }
      case "fImp": await importar(); break;
      case "fCompra": await salvarCompra(f); break;
      case "fCompraReg": { const { error } = await sb.rpc("fc_registrar_compra", { p_id: Number(f.dataset.id), p_pedido: f.pedido.value.trim(), p_previsao: f.previsao.value || null, p_obs: f.obs.value.trim() }); if (error) throw error; toast("Compra registrada."); await carregarCompras(); abrirCompra(Number(f.dataset.id)); render(); break; }
      case "fCompComp": { const v = num(f.valor.value); if (!(v > 0)) throw new Error("Informe o valor pago."); const { error } = await sb.rpc("fc_enviar_comprovante", { p_id: Number(f.dataset.id), p_valor_pago: v, p_data_compra: f.data.value, p_nf: f.nf.value.trim(), p_obs: f.obs.value.trim() }); if (error) throw error; toast("Comprovante enviado. O Financeiro vai conferir e finalizar."); await carregarCompras(); fecharModal(); render(); break; }
      case "fCompraCanc": { if (!f.motivo.value.trim()) throw new Error("Informe o motivo."); const { error } = await sb.rpc("fc_cancelar", { p_id: Number(f.dataset.id), p_motivo: f.motivo.value.trim() }); if (error) throw error; toast("Solicitação cancelada."); await carregarCompras(); fecharModal(); render(); break; }
    }
  } catch (x) { erro(x); }
  finally { if (btn && document.body.contains(btn)) btn.disabled = false; }
});

sb.auth.onAuthStateChange((ev, session) => {
  if (ev === "SIGNED_OUT") { S.eu = null; S.carregado = false; if (!["acesso","acesso_codigo"].includes(L.etapa)) L.etapa = "login"; render(); return; }
  if (["INITIAL_SESSION","SIGNED_IN"].includes(ev) && !["totp","cadastrar_totp","senha"].includes(L.etapa)) setTimeout(() => iniciar(session), 0);
});
