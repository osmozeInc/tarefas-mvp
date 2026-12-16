# CoLabTask: especificação da marca

## Nome

- Grafia única: **CoLabTask** (C, L e T maiúsculos). Não usar "ColabTask" nem "Colab Task".
- Assinatura: **Espaços e tarefas em equipe**.

## Símbolo

Um "C" aberto com um check dentro.

| Arquivo | Uso |
|---|---|
| `colabtask-mark.svg` | Símbolo em duas cores, sobre fundo claro (login, documentos) |
| `colabtask-mark-mono.svg` | Uma cor só (`currentColor`): badge de push, fundo escuro |
| `colabtask-icon.svg` | Ícone do app com cantos arredondados |
| `colabtask-icon-full.svg` | Ícone com fundo até a borda: maskable (Android) e iOS, que aplicam o próprio recorte |
| `colabtask-favicon.svg` | Tamanhos até 32 px: símbolo maior e check afastado do C |
| `empty-all-caught-up.svg` | Ilustração "Tudo em dia" |

- Até 32 px, use sempre a variante do favicon: nas outras, o check encosta no C.
- Não recolorir o símbolo conforme o tema do usuário.

## Cores

| Papel | Valor | No código |
|---|---|---|
| Índigo da marca | `#4F46E5` | `indigo-600` no tema índigo |
| Índigo escuro (degradê do ícone) | `#3730A3` | `indigo-800` no tema índigo |
| Verde do check | `#059669` | `emerald-600` |

**Marca e tema são coisas diferentes.** As classes `indigo-*` do app são a cor de destaque e mudam conforme o tema escolhido (`data-theme`, em `frontend/src/index.css`). O índigo é o padrão de contas novas; as contas existentes mantêm a cor salva. Onde a cor da marca precisa ser fixa, use o SVG.

### Estados das tarefas

Usam a paleta padrão do Tailwind, sem tokens próprios.

| Estado | Fundo | Texto |
|---|---|---|
| Concluída | `emerald-50` | `emerald-700` |
| Em Foco | `amber-50` | `amber-700` |
| Em atraso | `red-50` | `red-700` |
| Futura | `slate-100` | `slate-600` |

`emerald-600` não serve para texto pequeno: sobre `emerald-50` o contraste é 3,58:1, e o mínimo (WCAG AA) é 4,5:1.

## Tipografia

Fonte do sistema (`system-ui`). Sem Google Fonts nem outra fonte externa. O usuário escolhe o tamanho (Compacta, Padrão ou Ampliada): use as classes de texto do Tailwind, `text-2xs` e `text-3xs`, nunca tamanho fixo em px.

## Vocabulário da interface

| Use | Não use |
|---|---|
| Espaço | Casa, Residência |
| Participante | Morador |
| Dono / Participante / Visitante | owner / resident / guest |
| Tarefa, Lista, Nota | Item, Registro (como nome do tipo) |
| Em Foco, Concluir, Reabrir | Em progresso, Finalizar |

## PWA

- `start_url` e `id` são `/`. O `id` identifica o app instalado: não alterar.
- `theme_color` e `background_color` são brancos, porque a interface é clara e a cor de destaque varia por usuário.
- O manifest é `frontend/public/manifest.json`.

## Exportar os ativos

Depois de alterar um SVG, rode `docs/brand-kit/export.sh` (ImageMagick 7 com librsvg). Ele gera os arquivos em `frontend/public/` e `frontend/src/assets/`; não edite as cópias.

| Gerado | Origem |
|---|---|
| `icon-192.png`, `icon-512.png` | `colabtask-icon.svg` |
| `icon-512-maskable.png`, `apple-touch-icon.png` | `colabtask-icon-full.svg` |
| `favicon.svg`, `favicon-32.png` | `colabtask-favicon.svg` |
| `badge-96.png` | `colabtask-mark-mono.svg` |
| `src/assets/colabtask-mark.svg`, `src/assets/empty-all-caught-up.svg` | SVG de mesmo nome |

## Pendente

- Contraste nos cards atuais: "Em atraso" usa `red-500` e a tarefa futura usa `slate-400`, ambos em 11 px e abaixo de 4,5:1. A tabela de estados acima é o alvo.
- Imagem de compartilhamento (Open Graph): depende do domínio definitivo, porque `og:image` exige URL absoluta.

## Checklist para uma tela nova

- [ ] Nome escrito como "CoLabTask".
- [ ] Cor de destaque por classes `indigo-*`, testada em pelo menos dois temas.
- [ ] Texto pequeno com contraste de 4,5:1 ou mais.
- [ ] Termos do vocabulário acima.
- [ ] Sem estilo inline e sem fonte externa.
