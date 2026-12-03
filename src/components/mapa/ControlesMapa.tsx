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
import { Book, Check, Filter, SidebarCollapse, SidebarExpand, Xmark } from "iconoir-react";

interface Funcao { id: string; nome: string }
interface EtapaInfo { id: string; nome: string; fase: string }
interface Props {
  funcoes: Funcao[]; etapas: EtapaInfo[]; totalEtapas: number;
  // só para a página de estados (/dev/estados-menu-filtro): seleção inicial do filtro e menu já aberto. O mapa não passa.
  filtroInicial?: { etapas?: string[]; funcoes?: string[] };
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
  return (
    <span aria-hidden="true" className="grid grid-cols-[0fr] transition-[grid-template-columns] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover/abre:grid-cols-[1fr] group-focus-visible/abre:grid-cols-[1fr] group-data-popup-open/abre:grid-cols-[1fr] motion-reduce:transition-none">
      <span className="overflow-hidden whitespace-nowrap"><span className="block pl-2 pr-1">{texto}</span></span>
    </span>
  );
}
// sem o gap do botão: com o rótulo fechado ele sobraria à direita do ícone; o espaço vem do pl-2 do próprio rótulo
const botaoQueAbre = `${botao.replace("gap-2 ", "")} group/abre px-2`; // 8 + 18 + 8 + 2 de borda = 36, quadrado como os outros

// Ícones: Iconoir (traço de 1,5 px), só onde o controle não tem texto. Tamanho fixo em px, cor herdada.
const ic = { width: 18, height: 18, strokeWidth: 2, "aria-hidden": true } as const;
const icPequeno = { ...ic, width: 14, height: 14 } as const;

export default function ControlesMapa({ funcoes, etapas, totalEtapas, filtroInicial, menuFiltroAberto }: Props) {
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
    if (eIds.length || fs?.length) aplicar(eIds, fs ?? [], { gravar: false, anunciar: false });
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
        <Drawer.Root open={guia} onOpenChange={setGuia} modal={false} disablePointerDismissal swipeDirection="left">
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
              <Drawer.Popup className="pointer-events-auto h-full w-[480px] max-w-full box-border overflow-y-auto overscroll-contain bg-neutro-50 border-r border-neutro-300 shadow-lg font-inter text-sm text-texto-900 outline-none [transform:translateX(var(--drawer-swipe-movement-x))] transition-[translate] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] data-starting-style:-translate-x-full data-ending-style:-translate-x-full data-swiping:select-none motion-reduce:transition-none max-[760px]:w-full max-[760px]:border-r-0">
                <Drawer.Content className="relative px-6 pt-4 pb-5">
                  {/* 03/12/2026: sem o rótulo "Introdução" em cima; a frase de abertura vem antes do título, e o título tem o peso
                      do título de um cartão do bento (DM Sans lg 600, texto-900), não mais o carmim grande */}
                  {/* × no canto, por cima (sem linha própria): a introdução inteira cabe numa tela, sem rolar (03/12/2026) */}
                  <Drawer.Close className={`${botao} absolute right-5 top-4 w-9 px-0`} aria-label="Fechar a introdução"><Xmark {...ic} /></Drawer.Close>
                  <Drawer.Description className="m-0 pr-12 text-sm leading-normal text-texto-700 text-pretty">
                    A visita escolar do ponto de vista da escola, do primeiro contato até depois da volta para a sala de aula.
                  </Drawer.Description>
                  <Drawer.Title className="m-0 mt-4 font-dm-sans text-lg font-semibold leading-tight tracking-[-0.01em] text-texto-900 text-balance">Como ler o mapa</Drawer.Title>
                  <Guia totalEtapas={totalEtapas} />
                  {/* "Entendi": fecha e guarda no navegador; daí em diante a introdução não abre mais sozinha */}
                  {/* embaixo, lado a lado: o atalho para imprimir e o "Entendi" (o botão principal do site, coral) */}
                  <div className="mt-4 flex gap-2">
                    <a className={`${botao.replace("h-9 ", "")} shrink-0 px-3.5 no-underline`} href="/baixar">Baixar mapa</a> {/* sem h-9: estica até a altura do "Entendi" */}
                    <button type="button" className="botao flex-1"
                      onClick={() => { guardar("guia-entendido", "sim"); setGuia(false); }}>Entendi</button>
                  </div>
                </Drawer.Content>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>

        <div className="ml-auto flex items-center gap-2">
          {/* filtros: um menu com duas seções, Etapas e Funções, cada uma com "todas" e a lista */}
          {/* na bancada (menuFiltroAberto) o menu fica sempre aberto e não modal: a lista de estados e o painel de ajuste ao lado recebem clique */}
          <Menu.Root open={menuFiltroAberto ? true : undefined} modal={!menuFiltroAberto}>
            {/* com filtro ligado o botão fica colorido (coral, a cor principal), no lugar de um ponto */}
            <Menu.Trigger aria-label={semFiltro ? "Filtrar mapa" : "Filtrar mapa (há filtros ligados)"}
              className={semFiltro ? `${botaoQueAbre} touch-manipulation data-popup-open:bg-neutro-200` : `${filtroLigado(botaoQueAbre)} touch-manipulation`}>
              <Filter {...ic} />
              {/* rótulo sempre à vista (03/12/2026): o ícone sozinho não dizia o que o botão faz */}
              <Rotulo sempre texto="Filtrar mapa" />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner sideOffset={14} align="end" className="z-30 outline-none">
                <Menu.Popup className="filtro-popup w-64 max-h-(--available-height) overflow-y-auto overscroll-contain rounded-sm border border-neutro-300 bg-neutro-50 py-1 shadow-lg outline-none origin-(--transform-origin) transition-[scale,opacity] duration-150 ease-out data-starting-style:opacity-0 data-starting-style:scale-95 data-ending-style:opacity-0 data-ending-style:scale-95 motion-reduce:transition-none">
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
                    onPointerEnter={() => setSobreLimpar(true)} onPointerLeave={() => setSobreLimpar(false)}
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
// práticas). À esquerda um desenho simplificado da parte do mapa de que o cartão fala (mesmas cores e formas, sem texto), à
// direita a explicação. Tudo numa tela, sem rolar (o atalho para imprimir fica embaixo, ao lado do "Entendi").
const rosto = (arquivo: string, tamanho = 12) => (
  <img src={`/brand/${arquivo}.svg`} alt="" width={tamanho} height={tamanho} className="block shrink-0" />
);
const barra = (largura: string, cor = "bg-neutro-300") => <span className={`block h-1 rounded-full ${cor}`} style={{ width: largura }} />;

// desenhos: 96 × 64, num fundo neutro claro
function DesenhoColunas() {
  return (
    <div className="flex h-full flex-col gap-1">
      <div className="flex gap-0.5"><span className="h-1.5 flex-[2] rounded-[1px] bg-coral-100" /><span className="h-1.5 flex-[2] rounded-[1px] bg-neutro-200" /></div>
      <div className="flex flex-1 gap-0.5">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`flex-1 rounded-[2px] ${i === 1 ? "bg-coral-50 outline outline-1 outline-coral-300" : "bg-neutro-50 outline outline-1 outline-neutro-200"} flex flex-col gap-1 p-1`}>
            {barra("80%", i === 1 ? "bg-coral-300" : "bg-neutro-300")}{barra("55%", "bg-neutro-200")}{barra("70%", "bg-neutro-200")}
          </span>
        ))}
      </div>
    </div>
  );
}
function DesenhoProfessor() {
  return (
    <div className="relative flex h-full flex-col justify-between">
      <div className="flex flex-col gap-1">{barra("88%")}{barra("64%")}</div>
      {/* a linha do desafio com os rostos; um balão em cima do rosto do meio (o pensamento, ao passar o mouse) */}
      <svg viewBox="0 0 96 28" className="block w-full overflow-visible" aria-hidden="true">
        <path d="M8 22 C30 22 34 14 48 14 C62 14 70 6 88 6" fill="none" stroke="var(--carmim-600)" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <span className="absolute left-[2px] bottom-[1px]">{rosto("musa-avatar-happy", 11)}</span>
      <span className="absolute left-[43px] bottom-[9px]">{rosto("musa-mark-avatar", 11)}</span>
      <span className="absolute right-[2px] bottom-[17px]">{rosto("musa-avatar-sad", 11)}</span>
      <span className="absolute left-[30px] bottom-[23px] rounded-[3px] border border-neutro-300 bg-neutro-50 px-1 py-[3px] shadow-xs">{barra("26px", "bg-neutro-400")}</span>
    </div>
  );
}
function DesenhoContato() {
  const pill = (l: string) => <span className="flex items-center gap-1 rounded-full border border-coral-200 bg-neutro-50 px-1.5 py-1"><span className="size-1.5 rounded-full bg-coral-400" />{barra(l, "bg-neutro-300")}</span>;
  return <div className="flex h-full flex-wrap content-center gap-1">{pill("22px")}{pill("14px")}{pill("30px")}</div>;
}
function DesenhoPraticas() {
  // rostos como no mapa: máscara pintada (coral-300 o feliz, neutro-300 o triste)
  const face = (a: string, cor: string) => <span className={`block size-2.5 shrink-0 ${cor}`} style={{ mask: `url(/brand/${a}.svg) center / contain no-repeat` }} />;
  const linha = (a: string, fundo: string, l1: string, l2: string) => (
    <div className={`flex items-start gap-1.5 px-1.5 py-1.5 ${fundo}`}>{face(a, a.endsWith("happy") ? "bg-coral-300" : "bg-neutro-300")}<div className="flex flex-1 flex-col gap-1 pt-0.5">{barra(l1, "bg-neutro-400")}{barra(l2, "bg-neutro-300")}</div></div>
  );
  return <div className="flex h-full flex-col justify-center">{linha("musa-avatar-happy", "bg-coral-50", "85%", "60%")}{linha("musa-avatar-sad", "", "70%", "50%")}</div>;
}

function Cartao({ desenho, titulo, children }: { desenho: React.ReactNode; titulo: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[112px_minmax(0,1fr)] gap-4 items-center rounded-sm border border-neutro-200 bg-neutro-50 p-2.5">
      <div aria-hidden="true" className="h-16 rounded-xs bg-neutro-100 p-2 box-border">{desenho}</div>
      <div>
        <h3 className="m-0 font-inter text-sm font-medium text-texto-950">{titulo}</h3>
        <p className="m-0 mt-0.5 text-sm leading-snug text-texto-700 text-pretty">{children}</p>
      </div>
    </li>
  );
}

function Guia({ totalEtapas }: { totalEtapas: number }) {
  return (
    <>
      <ul className="m-0 mt-3 p-0 list-none flex flex-col gap-2">
        <Cartao desenho={<DesenhoColunas />} titulo="Colunas: as etapas">
          Cada coluna é uma das {totalEtapas} etapas da visita, agrupadas em antes, durante e depois.
        </Cartao>
        <Cartao desenho={<DesenhoProfessor />} titulo="Ações e desafio do professor">
          O que o professor faz em cada etapa e o quanto ela o desafia. Passe o mouse num rosto para ler o que ele pensa.
        </Cartao>
        <Cartao desenho={<DesenhoContato />} titulo="Pontos de contato">
          Os canais por onde a escola fala com o museu naquela etapa.
        </Cartao>
        <Cartao desenho={<DesenhoPraticas />} titulo="Práticas">
          O que o museu pode fazer: o rosto feliz marca o que ajuda; o triste, o que atrapalha.
        </Cartao>
      </ul>
    </>
  );
}
