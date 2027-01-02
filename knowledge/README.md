# MyT knowledge base

The rules of *Magos y Tabernas* (the base game, and its expansion in its own folder) as Markdown, for people and for LLM tools
(a future MCP, a help page, other projects). **This folder is self-contained**: nothing
here may depend on the rest of the repo, so it can be moved elsewhere as is.

## Layout

| Folder | Content | Status |
|---|---|---|
| `fuentes/` | Original PDFs: `manual.pdf` (images only) and `faq.pdf` | done |
| `cartas/` | One file per card kind | done |
| `reglas/` | Manual sections (`regla`) and general principles (`principio`) | done |
| `faq/` | The 41 FAQ rulings, one per file, tagged with the cards they involve | done |
| `expansion/` | What changes with the expansion (*School of Mages*): deck, new cards and rings | done |

## Which source wins

**FAQ > card > manual.** The game's author confirmed the FAQ. Conflicts are written down
in a `## Conflictos` section, never fixed silently. One exception to the order: an explicit
exception on a card beats a general FAQ statement (Bomba's explosion can't be annulled).

## Card format

```yaml
id: fuego              # same as the file name
type: carta
name: Fuego
class: objeto          # hechizo | instantaneo | objeto
copies: 4              # copies in the 40-card deck
costs:                 # action points; objects have bajar + consumir (Bomba only bajar), the rest have jugar
  bajar: 1
  consumir: 1
consumeAnytime: false  # objects only: the card says "Consumir en cualquier momento" (cost 0).
                       # false doesn't mean "only on your turn": see reglas/puntos_fuera_de_turno.md
lifeGem: false         # objects only: has a gema de vida
expansion: false
```

Sections, in this order (leave out the ones that don't apply):

- `## Texto de la carta`: **literal** text of the card.
- `## Explicación del manual`: **literal** text of the manual.
- `## Aclaraciones`: our words. Each line ends with its source. If no source says it
  directly, it ends with `(deducido)`, or `(confirmado)` once the owner of this repo, who
  plays the game, has confirmed it.
- `## Conflictos`: where sources disagree, and which one wins.

FAQ rulings are not repeated in the cards: they live in `faq/` and point to the cards.

## Rule format

```yaml
id: anular_no_es_proteger   # same as the file name
type: principio             # regla | principio
name: Anular no es lo mismo que proteger
cards: [anulador, fuego]    # cards the text is about; may be empty
sources:                    # every page cited in the text
  - { doc: faq, page: 5 }
expansion: false
```

- **`regla`**: a manual section. `## Texto del manual` (**literal**, typos included), then
  `## Aclaraciones` and `## Conflictos` as in the cards.
- **`principio`**: an idea that settles many cases, including ones no source covers. The
  statement is in our words, `## Fuentes` quotes where it comes from, and
  `## Consecuencias` lists rulings that follow from it.

## FAQ format

```yaml
id: fuego_dos_gemas_un_circulo    # same as the file name
type: faq
cards: [fuego, circulo_proteccion]  # cards named in the question or answer
rules: [anular_no_es_proteger]    # files in reglas/ that explain the ruling; may be empty
settled: true                     # false: the FAQ leaves it to the players
sources:
  - { doc: faq, page: 1 }
expansion: false                  # true: only applies with the ring expansion
```

The title is the question and `## Respuesta` the answer, both **literal** (typos included).
Leave out `expansion: true` entries when answering about the base game.

## Expansion

It has the same rules and FAQ, so `expansion/` has only what changes.

- **For the base game, ignore the folder**, and the `expansion: true` entries of `faq/`.
- **For the expansion, read everything, and the folder wins.** `expansion/cartas/hielo.md` replaces `cartas/hielo.md`.
- `mazo_y_armado.md`: the deck (`copies`), how the rings are dealt, and the shared cards with another text but the same effect.
- `cartas/`: as in the base game, plus `nameEn`. Objects have `lifeGems`, how many, instead of `lifeGem`, and no `consumeAnytime`.
- `anillos/`: `ringPower` says if the ring has one. `energia`, `fuego` and `intuicion` are also ids of cards: `type` tells them apart.
- The cards and rings are in English. `## Texto de la carta` (or `del anillo`) is **literal**; `name` and `## Traducción` are ours.
- `## Preguntas abiertas`: what no source answers yet, if there is any. Say so instead of guessing.

## Conventions

- Content in Spanish; field names and this README in English.
- Icons become words in brackets: `[orbe]`, `[gema]` (white), `[gema de vida]` (red),
  and `[hechizo]`, `[instantáneo]`, `[objeto]` for the small card icons.
- The cards use "consumir", "romper" and "ruptura" for the same thing.
- Page numbers are the ones printed on the page (in `manual.pdf`, PDF page = printed + 1).
