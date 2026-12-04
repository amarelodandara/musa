// Controles do Mapa da Visita, com Base UI (ADR 0006). Ordem no topo (25/11/2026): botão da introdução na ponta esquerda, depois
// a marca e o nome da página (fora da ilha, em mapa.astro, que reordena com CSS); à direita o filtro. Sem seletor de visão (25/11/2026):
// fechar a Etapa aberta (×, nome ou Esc, na grade) mostra todas lado a lado. Sem painel de detalhe (25/11/2026): a Etapa aberta já mostra tudo.
// Quem desenha a grade é src/scripts/mapa.ts. A conversa é por eventos e pela API window.musaMapa:
//   mapa.ts → "musa-mapa:estado" { modo, aberta, atual, total, celular }
//   aqui    → window.musaMapa.modo(m) / .passo(±1) / .filtrar(funções) / .mostrarEtapas(etapas)
// A introdução (o guia) abre sempre que a pessoa chega ao mapa (03/12/2026), até ela apertar "Entendi" no fim da janela:
// só aí fica guardado no navegador (localStorage "musa:guia-entendido") e ela passa a abrir só pelo botão. Fechar pelo × não guarda.
import { useEffect, useState } from "react";
import { Drawer } from "@base-ui/react/drawer";
import { Menu } from "@base-ui/react/menu";
import { Book, Check, Filter, Mail, SidebarCollapse, SidebarExpand, Xmark } from "iconoir-react";

interface Funcao { id: string; nome: string }
interface EtapaInfo { id: string; nome: string; fase: string }
interface Props {
  funcoes: Funcao[]; etapas: EtapaInfo[]; totalEtapas: number;
  // só para a página de estados (/dev/estados-menu-filtro): seleção inicial do filtro e menu já aberto. O mapa não passa.
  filtroInicial?: { etapas?: string[]; funcoes?: string[] };
  children?: React.ReactNode; // marca e nome da página, vindos do mapa.astro: no DOM logo depois da Introdução (ordem do Tab)
  menuFiltroAberto?: boolean;
}
interface Estado { modo: "etapa" | "inteiro"; aberta: boolean; atual: number; total: number; celular: boolean }
interface MusaMapa {
  modo(m: string): void;
  passo(d: number): void;
  filtrar(f: string[] | null): void;
  mostrarEtapas(ids: string[] | null): void;
  estado(): Estado;
}
declare global { interface Window { musaMapa?: MusaMapa } }

const slug = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// na vitrine da página inicial (?vitrine) nada é guardado e a introdução não abre sozinha
const naVitrine = () => typeof location !== "undefined" && ["vitrine", "impressao"].some((k) => new URLSearchParams(location.search).has(k));
const guardar = (k: string, v: string) => { if (naVitrine()) return; try { localStorage.setItem("musa:" + k, v); } catch {} };
const ler = (k: string) => { if (naVitrine()) return k === "guia-entendido" ? "sim" : null; try { return localStorage.getItem("musa:" + k); } catch { return null; } };

// classes comuns: controles de 36px, texto de 14px e ícone de 18px (24/11/2026; antes 28px, 13px e 16px), cinza (é uma ferramenta de uso longo)
const foco = "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-texto-950";
const botao = `inline-flex items-center justify-center gap-2 h-9 rounded-sm border border-neutro-300 bg-neutro-50 text-texto-900 text-sm font-inter cursor-pointer select-none hover:bg-neutro-100 active:bg-neutro-200 disabled:opacity-40 disabled:cursor-default disabled:hover:bg-neutro-50 ${foco}`;

// itens do menu de filtros
// filtro-*: só ganchos para o painel de ajuste da bancada (dev/estados-menu-filtro/_dials.ts); não têm estilo próprio.
const rotuloGrupo = "filtro-rotulo px-3 pt-2 pb-1 text-2xs font-normal normal-case tracking-normal text-texto-600 font-inter";
// implicito: marcado só porque "Todas" está marcado. Mostra um círculo em vez do check; o check fica para as escolhas
// feitas uma a uma.
function ItemMarcavel({ rotulo, marcado, aoMudar, forte = false, implicito = false }: { rotulo: string; marcado: boolean; aoMudar: (m: boolean) => void; forte?: boolean; implicito?: boolean }) {
  return (
    <Menu.CheckboxItem checked={marcado} onCheckedChange={aoMudar}
      className={`filtro-item ${forte ? "filtro-todas font-medium" : "font-normal"} grid grid-cols-[14px_1fr] items-center gap-2.5 py-2 pl-3 pr-3 mx-0 rounded-none font-inter text-xs text-texto-700 cursor-default outline-none select-none touch-manipulation data-highlighted:bg-neutro-100 focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-texto-950`}>
      {/* marcado em coral (a cor principal da marca): mostra que está ligado. coral-600 mede ~4:1 sobre o fundo claro. */}
      <Menu.CheckboxItemIndicator className="filtro-indicador col-start-1 flex items-center justify-center text-coral-600">
        {implicito ? <span className="filtro-circulo block size-1 rounded-full bg-coral-600" /> : <Check {...icPequeno} strokeWidth={2} className="filtro-check" />}
      </Menu.CheckboxItemIndicator>
      <span className="col-start-2">{rotulo}</span>
    </Menu.CheckboxItem>
  );
}

// botão do filtro com filtro ligado: troca borda, fundo e cor do botão (coral; só ícone, sem texto)
const filtroLigado = (classes: string) => classes
  .replace("border-neutro-300 bg-neutro-50 text-texto-900", "border-coral-200 bg-coral-200 text-coral-600")
  .replace("hover:bg-neutro-100 active:bg-neutro-200", "hover:bg-coral-200 active:bg-coral-300 data-popup-open:bg-coral-200");
// Botão de ícone que se abre: ao passar o mouse, focar pelo teclado ou com o painel aberto, o rótulo aparece ao lado
// do ícone (no lugar de uma dica flutuante). A largura cresce pela coluna do grid (0fr → 1fr), rápido e sem quicar.
// sempre: o rótulo fica à vista o tempo todo (botão da introdução, que sozinho não diz o que é)
function Rotulo({ texto, sempre = false }: { texto: string; sempre?: boolean }) {
  // no celular (até 640px) os rótulos somem e fica só o ícone (o nome segue no aria-label): os três botões não cabiam na barra
  if (sempre) return <span className="block pl-2 pr-1.5 whitespace-nowrap max-[640px]:hidden">{texto}</span>;
  // o rótulo aparece na hora ao passar o mouse (03/12/2026; antes animava grid-template-columns, que refaz o layout da barra a cada quadro)
  return (
    <span aria-hidden="true" className="grid grid-cols-[0fr] group-hover/abre:grid-cols-[1fr] group-focus-visible/abre:grid-cols-[1fr] group-data-popup-open/abre:grid-cols-[1fr]">
      <span className="overflow-hidden whitespace-nowrap"><span className="block pl-2 pr-1">{texto}</span></span>
    </span>
  );
}
// sem o gap do botão: com o rótulo fechado ele sobraria à direita do ícone; o espaço vem do pl-2 do próprio rótulo
const botaoQueAbre = `${botao.replace("gap-2 ", "")} group/abre px-2`; // 8 + 18 + 8 + 2 de borda = 36, quadrado como os outros

// Ícones: Iconoir (traço de 1,5 px), só onde o controle não tem texto. Tamanho fixo em px, cor herdada.
const ic = { width: 18, height: 18, strokeWidth: 2, "aria-hidden": true } as const;
const icPequeno = { ...ic, width: 14, height: 14 } as const;

export default function ControlesMapa({ funcoes, etapas, totalEtapas, filtroInicial, menuFiltroAberto, children }: Props) {
  // o estado do mapa (Etapa aberta etc.) segue chegando por evento; hoje nenhum controle da barra depende dele
  const [, setEstado] = useState<Estado>({ modo: "etapa", aberta: true, atual: 0, total: totalEtapas, celular: false });
  // filtros: o que está à vista. Começa com tudo; nunca fica vazio (desmarcar o último volta para todos).
  const [funcoesVistas, setFuncoesVistas] = useState<string[]>(() => filtroInicial?.funcoes ?? funcoes.map((f) => f.id));
  const [etapasVistas, setEtapasVistas] = useState<string[]>(() => filtroInicial?.etapas ?? etapas.map((e) => e.id));
  const [guia, setGuia] = useState(false);

  useEffect(() => {
    const aoMudar = (ev: Event) => setEstado((ev as CustomEvent<Estado>).detail);
    document.addEventListener("musa-mapa:estado", aoMudar);
    if (window.musaMapa) setEstado(window.musaMapa.estado());
    // o guia abre ao chegar, até a pessoa apertar "Entendi"
    if (ler("guia-entendido") !== "sim") setGuia(true);
    return () => {
      document.removeEventListener("musa-mapa:estado", aoMudar);
    };
  }, []);

  const todasFuncoes = funcoesVistas.length === funcoes.length;
  const todasEtapas = etapasVistas.length === etapas.length;

  // Os filtros ficam no endereço (?fases=antes-da-visita&funcoes=mediacao), para a pessoa mandar para a equipe
  // exatamente o que está vendo. Sem filtro, o parâmetro sai. Ao abrir, o endereço vale.
  const fasesDe = (ids: string[]) => [...new Set(etapas.filter((e) => ids.includes(e.id)).map((e) => e.fase))];
  const gravarNoEndereco = (eV: string[], fV: string[]) => {
    const u = new URL(location.href);
    if (eV.length === etapas.length) u.searchParams.delete("fases"); else u.searchParams.set("fases", fasesDe(eV).map(slug).join(","));
    if (fV.length === funcoes.length) u.searchParams.delete("funcoes"); else u.searchParams.set("funcoes", fV.join(","));
    history.replaceState(history.state, "", u);
  };
  // aviso para leitor de tela quando o filtro muda (o mapa muda em silêncio)
  const [aviso, setAviso] = useState("");
  const avisar = (eV: string[], fV: string[]) =>
    setAviso(`${eV.length} de ${etapas.length} etapas e ${fV.length} de ${funcoes.length} funções à vista.`);

  const aplicar = (eIds: string[], fIds: string[], { gravar = true, anunciar = true } = {}) => {
    const eV = eIds.length ? eIds : etapas.map((e) => e.id);
    const fV = fIds.length ? fIds : funcoes.map((f) => f.id);
    setEtapasVistas(eV); setFuncoesVistas(fV);
    window.musaMapa?.mostrarEtapas(eV.length === etapas.length ? null : eV);
    window.musaMapa?.filtrar(fV.length === funcoes.length ? null : fV);
    if (gravar && !menuFiltroAberto) gravarNoEndereco(eV, fV);
    if (anunciar) avisar(eV, fV);
  };
  const aplicarFuncoes = (ids: string[]) => aplicar(etapasVistas, ids);
  const aplicarEtapas = (ids: string[]) => aplicar(ids, funcoesVistas);

  // filtros vindos do endereço (depois de montar, para não divergir do HTML gerado no servidor)
  useEffect(() => {
    if (menuFiltroAberto) return;
    const q = new URLSearchParams(location.search);
    const fases = q.get("fases")?.split(",").filter(Boolean);
    const fs = q.get("funcoes")?.split(",").filter((id) => funcoes.some((f) => f.id === id));
    const eIds = fases ? etapas.filter((e) => fases.includes(slug(e.fase))).map((e) => e.id) : [];
    // T18 (04/12/2026): quem chega com filtro ouve o que está à vista; valores inválidos saem do endereço na hora
    if (eIds.length || fs?.length) {
      aplicar(eIds, fs ?? [], { gravar: false, anunciar: false });
      // anuncia depois de a região de aviso já existir na página (anunciada na montagem, alguns leitores perdem)
      setTimeout(() => avisar(eIds.length ? eIds : etapas.map((e) => e.id), fs?.length ? fs : funcoes.map((f) => f.id)), 600);
    }
    if (q.has("fases") || q.has("funcoes"))
      gravarNoEndereco(eIds.length ? eIds : etapas.map((e) => e.id), fs?.length ? fs : funcoes.map((f) => f.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const alternar = (lista: string[], id: string, marcar: boolean, ordem: string[]) =>
    ordem.filter((x) => (x === id ? marcar : lista.includes(x)));

  const ordemFuncoes = funcoes.map((f) => f.id), ordemEtapas = etapas.map((e) => e.id);
  // "Limpar" desligado (nenhum filtro): ao passar o mouse, uma nota embaixo dele diz por quê.
  // Embaixo, e não em cima, para o botão não sair do lugar debaixo do cursor.
  const semFiltro = todasFuncoes && todasEtapas;
  const [sobreLimpar, setSobreLimpar] = useState(false);
  const fases = [...new Set(etapas.map((e) => e.fase))];

  return (
    <>
      <div className="controles-mapa flex items-center gap-2 min-w-0 flex-1">
        {/* barra lateral da introdução (o guia) */}
        {/* Esc não fecha a Introdução (T04, 04/12/2026): fecha só pelo botão, pelo × ou pelo Entendi; o Esc fica para a grade */}
        <Drawer.Root open={guia} onOpenChange={(aberta, d) => { if (!aberta && (d.reason === "escape-key" || d.reason === "close-watcher")) return; setGuia(aberta); }} modal={false} disablePointerDismissal swipeDirection="left">
          <Drawer.Trigger className={`${botaoQueAbre} data-popup-open:bg-neutro-200`} aria-label="Introdução"
            onClick={(ev) => { if (guia) { ev.preventDefault(); setGuia(false); } }}>
            {guia ? <SidebarCollapse {...ic} /> : <SidebarExpand {...ic} />}
            {/* o rótulo não muda com a janela aberta ou fechada (03/12/2026); o ícone, sim */}
            <Rotulo sempre texto="Introdução" />
          </Drawer.Trigger>
          <Drawer.Portal>
            <Drawer.Viewport className="fixed inset-x-0 bottom-0 top-(--altura-topo) z-20 flex pointer-events-none">
              {/* introdução (redesenhada em 24/11/2026): a mesma linguagem do site (título em carmim, DM Sans, abertura grande)
                  e uma legenda feita com as peças do próprio mapa (rostos, avatares, etiqueta, botões e teclas) */}
              {/* 03/12/2026: janela em três partes. Em cima, o título e o × na mesma linha, e a frase de abertura embaixo do título;
                  no meio, o que rola (cartões e o bloco de imprimir); embaixo, o "Entendi", sempre colado no fim da janela */}
              <Drawer.Popup className="pointer-events-auto h-full w-[480px] max-w-full box-border flex flex-col bg-neutro-50 border-r border-neutro-300 shadow-lg font-inter text-sm text-texto-900 outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-texto-950 [transform:translateX(var(--drawer-swipe-movement-x))] transition-[translate] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] data-starting-style:-translate-x-full data-ending-style:-translate-x-full data-swiping:select-none motion-reduce:transition-none max-[760px]:w-full max-[760px]:border-r-0">
                <Drawer.Content className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 pt-5 pb-6">
                  <div className="flex items-center justify-between gap-4">
                    <Drawer.Title className="m-0 font-dm-sans text-lg font-semibold leading-tight tracking-[-0.01em] text-texto-900 text-balance">Como ler o mapa</Drawer.Title>
                    <Drawer.Close className={`${botao} w-9 px-0 shrink-0`} aria-label="Fechar a introdução"><Xmark {...ic} /></Drawer.Close>
                  </div>
                  <Drawer.Description className="m-0 mt-1 text-sm leading-normal text-texto-700 text-pretty">
                    O mapa te ajuda a entender a visita escolar desde o primeiro contato até a próxima visita.
                  </Drawer.Description>
                  <Guia />
                </Drawer.Content>
                {/* "Entendi": fecha e guarda no navegador; daí em diante a introdução não abre mais sozinha */}
                {/* sem linha divisória: o conteúdo que rola some num degradê para o fundo logo acima do botão */}
                <div className="relative shrink-0 bg-neutro-50 px-6 pb-5 pt-2">
                  <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-full h-8 bg-linear-to-t from-neutro-50 to-transparent" />
                  <button type="button" className="botao w-full" /* o botão principal do site (coral) */
                    onClick={() => { guardar("guia-entendido", "sim"); setGuia(false); }}>Entendi</button>
                </div>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>

        {children}
        <div className="ml-auto flex items-center gap-2">
          {/* filtros: um menu com duas seções, Etapas e Funções, cada uma com "todas" e a lista */}
          {/* na bancada (menuFiltroAberto) o menu fica sempre aberto e não modal: a lista de estados e o painel de ajuste ao lado recebem clique */}
          {/* ao fechar, a nota de Limpar some (T18: antes ficava à vista na próxima abertura) */}
          <Menu.Root open={menuFiltroAberto ? true : undefined} modal={!menuFiltroAberto} onOpenChange={(aberto) => { if (!aberto) setSobreLimpar(false); }}>
            {/* com filtro ligado o botão fica colorido (coral, a cor principal), no lugar de um ponto */}
            <Menu.Trigger aria-label={semFiltro ? "Filtrar mapa" : "Filtrar mapa (há filtros ligados)"}
              className={semFiltro ? `${botaoQueAbre} touch-manipulation data-popup-open:bg-neutro-200` : `${filtroLigado(botaoQueAbre)} touch-manipulation`}>
              <Filter {...ic} />
              {/* rótulo sempre à vista (03/12/2026): o ícone sozinho não dizia o que o botão faz */}
              <Rotulo sempre texto="Filtrar mapa" />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner sideOffset={14} align="end" className="z-30 outline-none">
                <Menu.Popup className="filtro-popup w-64 max-h-(--available-height) overflow-y-auto overscroll-contain rounded-sm border border-neutro-300 bg-neutro-50 py-1 shadow-lg outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-texto-950 origin-(--transform-origin) transition-[scale,opacity] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-starting-style:opacity-0 data-starting-style:scale-95 data-ending-style:opacity-0 data-ending-style:scale-95 motion-reduce:transition-none">
                  <Menu.Group>
                    <Menu.GroupLabel className={rotuloGrupo}>Mostrar etapas</Menu.GroupLabel>
                    <ItemMarcavel rotulo="Todas as etapas" marcado={todasEtapas} aoMudar={(m) => aplicarEtapas(m ? ordemEtapas : [])} forte />
                    {/* só as Fases (antes, durante, depois): marcar uma mostra todas as Etapas dela */}
                    {fases.map((fase) => {
                      const daFase = etapas.filter((e) => e.fase === fase).map((e) => e.id);
                      const marcada = daFase.every((id) => etapasVistas.includes(id));
                      return (
                        <ItemMarcavel key={fase} rotulo={fase} marcado={marcada} implicito={todasEtapas}
                          aoMudar={(m) => aplicarEtapas(ordemEtapas.filter((id) => (daFase.includes(id) ? m : etapasVistas.includes(id))))} />
                      );
                    })}
                  </Menu.Group>
                  <Menu.Separator className="filtro-separador my-1 h-px bg-neutro-200" />
                  <Menu.Group>
                    <Menu.GroupLabel className={rotuloGrupo}>Mostrar funções</Menu.GroupLabel>
                    <ItemMarcavel rotulo="Todas as funções" marcado={todasFuncoes} aoMudar={(m) => aplicarFuncoes(m ? ordemFuncoes : [])} forte />
                    {funcoes.map((f) => (
                      <ItemMarcavel key={f.id} rotulo={f.nome} marcado={funcoesVistas.includes(f.id)} implicito={todasFuncoes}
                        aoMudar={(m) => aplicarFuncoes(alternar(funcoesVistas, f.id, m, ordemFuncoes))} />
                    ))}
                  </Menu.Group>
                  {/* limpar: volta tudo à vista de uma vez e fecha o menu; desligado quando não há filtro */}
                  <Menu.Separator className="filtro-separador mt-1 mb-0 h-px bg-neutro-200" />
                  <Menu.Item disabled={semFiltro} onClick={() => aplicar(ordemEtapas, ordemFuncoes)}
                    onPointerEnter={(ev) => { if (ev.pointerType === "mouse") setSobreLimpar(true); }} onPointerLeave={() => setSobreLimpar(false)}
                    aria-describedby={semFiltro ? "filtro-nota" : undefined}
                    className="filtro-limpar m-1 mb-0 flex items-center justify-center rounded py-1.5 font-inter text-xs font-medium text-texto-900 cursor-default outline-none select-none touch-manipulation data-highlighted:bg-neutro-200 data-disabled:text-texto-400 data-disabled:data-highlighted:bg-transparente focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-texto-950">
                    Limpar filtros
                  </Menu.Item>
                  {/* sempre no DOM quando desligado (leitor de tela lê pelo aria-describedby); visível só com o mouse em cima */}
                  {semFiltro && (
                    <p id="filtro-nota" role="presentation"
                      hidden={!sobreLimpar}
                      className="filtro-nota m-0 px-3 pt-1 pb-1.5 font-inter text-2xs leading-snug text-center text-texto-600 transition-[opacity,translate] duration-150 ease-out starting:opacity-0 starting:-translate-y-0.5 motion-reduce:transition-none">
                      Nenhum filtro ligado: tudo está à vista.
                    </p>
                  )}
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          {/* atalho para o glossário (03/12/2026): à direita do filtro, "Ver glossário"; no celular, só o ícone (livro), como os outros botões da barra */}
          <a className={`${botao} px-3 no-underline max-[640px]:w-9 max-[640px]:px-0`} href="/guia/glossario" aria-label="Ver glossário">
            <span className="max-[640px]:hidden">Ver glossário</span><Book {...ic} className="hidden max-[640px]:block" />
          </a>


        </div>
      </div>

      <p className="sr-only" aria-live="polite">{aviso}</p>

    </>
  );
}

// Como ler o mapa (03/12/2026): só a estrutura, em quatro cartões (colunas, as duas linhas do professor, pontos de contato,
// práticas), com a borda em degradê e o fundo do bloco inativo do bento (Funcionalidades.astro), sem estados nem animação.
// À esquerda um desenho da parte do mapa de que o cartão fala, solto no cartão (sem moldura), que esmaece para o fundo nas
// bordas; à direita a explicação. Depois, o bloco para imprimir (com a prévia e o texto do bento Imprimir).
const cartaoBento = {
  border: "1px solid transparent", borderRadius: "0.375rem",
  background: "linear-gradient(var(--neutro-50), var(--neutro-50)) padding-box, linear-gradient(to bottom, var(--neutro-200), var(--neutro-50)) border-box"
} as const;
// esmaece para o fundo: nas bordas indicadas, o desenho some num degradê
const esmaece = (lados: string) => ({ maskImage: lados, WebkitMaskImage: lados });
const SOME_DIREITA = "linear-gradient(to right, black 62%, transparent)";
const SOME_EMBAIXO = "linear-gradient(to bottom, black 45%, transparent)";
const SOME_LADOS = "linear-gradient(to right, transparent, black 22%, black 78%, transparent)";

function DesenhoColunas() {
  // a faixa da fase com a ponta de seta do mapa e, embaixo, colunas finas; a segunda é a etapa em destaque (faixa coral)
  return (
    <svg viewBox="0 0 112 64" className="block size-full" style={esmaece(SOME_EMBAIXO)} aria-hidden="true">
      <path d="M0 2 H70 a3 3 0 0 1 2.6 1.5 L77 10 L72.6 16.5 A3 3 0 0 1 70 18 H0 Z" fill="var(--coral-200)" />
      <rect x="26" y="22" width="26" height="42" rx="2" fill="var(--coral-100)" />
      {[26, 52, 78].map((x) => <line key={x} x1={x} x2={x} y1="22" y2="64" stroke="var(--neutro-300)" strokeWidth="1" />)}
      <rect x="31" y="28" width="14" height="3" rx="1.5" fill="var(--coral-400)" />
      {[5, 57, 83].map((x) => <rect key={x} x={x} y="28" width="12" height="3" rx="1.5" fill="var(--neutro-300)" />)}
    </svg>
  );
}
function DesenhoProfessor() {
  // as três guias tracejadas do nível de desafio (alto, médio, baixo) e um rosto sobre a de baixo
  return (
    <div className="relative h-full" style={esmaece(SOME_LADOS)}>
      <svg className="absolute inset-0 block size-full" aria-hidden="true">
        {[18, 50, 82].map((y) => <line key={y} x1="0" x2="100%" y1={`${y}%`} y2={`${y}%`} stroke="var(--coral-300)" strokeWidth="1" strokeDasharray="3 6" />)}
      </svg>
      <img src="/brand/musa-avatar-happy.svg" alt="" width="22" height="22" className="absolute left-1/2 top-[82%] block -translate-x-1/2 -translate-y-1/2" />
    </div>
  );
}
function DesenhoContato() {
  // um ponto de contato de verdade, ampliado
  return (
    <div className="flex h-full items-center">
      <span className="inline-flex items-center gap-1.5 rounded-[14px] border border-coral-200 bg-neutro-50 px-3 py-1.5 font-inter text-sm text-texto-900">
        <Mail width={16} height={16} strokeWidth={1.5} className="text-coral-600" aria-hidden="true" />E-mail
      </span>
    </div>
  );
}
function DesenhoPraticas() {
  // os dois rostos das práticas, grandes, cada um com o traço do título; a boa prática na faixa coral, que esmaece à direita
  const face = (a: string, cor: string) => <span className={`block size-5 shrink-0 ${cor}`} style={{ mask: `url(/brand/${a}.svg) center / contain no-repeat` }} />;
  return (
    <div className="flex h-full flex-col justify-center gap-1" style={esmaece(SOME_DIREITA)}>
      <div className="flex items-center gap-2 bg-coral-50 py-1.5 pl-1">{face("musa-avatar-happy", "bg-coral-300")}<span className="block h-1.5 w-20 rounded-full bg-coral-200" /></div>
      <div className="flex items-center gap-2 py-1.5 pl-1">{face("musa-avatar-sad", "bg-neutro-300")}<span className="block h-1.5 w-16 rounded-full bg-neutro-200" /></div>
    </div>
  );
}

function Cartao({ desenho, titulo, children }: { desenho: React.ReactNode; titulo: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[112px_minmax(0,1fr)] gap-5 items-center px-4 py-3.5" style={cartaoBento}>
      <div aria-hidden="true" className="h-16">{desenho}</div>
      <div>
        <h3 className="m-0 font-dm-sans text-md font-semibold tracking-[-0.01em] text-texto-900">{titulo}</h3>
        <p className="m-0 mt-0.5 text-sm leading-snug text-texto-700 text-pretty">{children}</p>
      </div>
    </li>
  );
}

function Guia() {
  return (
    <>
      <ul className="m-0 mt-5 p-0 list-none flex flex-col gap-2">
        <Cartao desenho={<DesenhoColunas />} titulo="As colunas são as etapas">
          A experiência importa antes, durante e depois da visita.{" "}
          {/* o × existe só acima de 760 px; no celular a troca é pelas setas (T13, 04/12/2026) */}
          <span className="max-[760px]:hidden">Feche a etapa no × para ver todas lado a lado.</span>
          <span className="hidden max-[760px]:inline">Passe de uma etapa a outra pelas setas.</span>
        </Cartao>
        <Cartao desenho={<DesenhoProfessor />} titulo="Ações e desafios do professor">
          Entenda os pontos de desafio do professor. Passe o mouse ou toque no ícone para saber o que preocupa ele.
        </Cartao>
        <Cartao desenho={<DesenhoContato />} titulo="Pontos de contato">
          Os canais por onde a escola fala com o museu naquela etapa.
        </Cartao>
        <Cartao desenho={<DesenhoPraticas />} titulo="Práticas">
          O que o museu pode fazer: o rosto feliz marca o que ajuda; o triste, o que atrapalha.
        </Cartao>
      </ul>
      {/* imprimir: o bloco à parte, com o botão (voltou em 03/12/2026) */}
      {/* imprimir: o bloco à parte, maior, com a prévia da folha A4 em cima (esmaece para o fundo do bloco), o título do bento
          Imprimir da página inicial e a frase curta (03/12/2026) */}
      <section className="mt-4 overflow-hidden rounded-sm bg-neutro-100">
        <div className="h-36 px-4 pt-4" style={esmaece("linear-gradient(to bottom, black 55%, transparent)")}>
          <img src="/arquivos/impressos/a4-1.webp" alt="" width="1400" height="1980" loading="lazy" decoding="async"
            className="block w-full h-auto rounded-xs shadow-sm" />
        </div>
        <div className="px-4 pb-4">
          <h3 className="m-0 font-dm-sans text-md font-semibold tracking-[-0.01em] text-texto-900">Imprima o <span translate="no">musà</span> e leve para a sala de reunião</h3>
          <p className="m-0 mt-1 mb-3 leading-snug text-texto-700 text-pretty">O mapa em A2 ou A4, com espaço para a equipe escrever.</p>
          <a className={`${botao} px-3.5 no-underline`} href="/baixar">Baixar mapa</a>
        </div>
      </section>
    </>
  );
}
